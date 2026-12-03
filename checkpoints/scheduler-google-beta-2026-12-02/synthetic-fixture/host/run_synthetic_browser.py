"""One operator-held synthetic browser scenario. No automatic retries."""
import argparse
from concurrent.futures import Future
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
from time import monotonic

from synthetic_browser_loopback_server import create_server
from synthetic_browser_owned_pipe import OwnedPipe

ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "S1": [("callback", 302), ("save", 200)],
    "S2": [("refresh", 200)],
    "S3": [("save", 200), ("refresh", 200)],
    "S4": [("refresh", 200)],
    "S5": [("refresh", 503)],
    "S6": [("refresh", 200), ("callback", 302)],
}
MARKERS = {"S2": "known_refresh", "S3": "known_refresh", "S4": "missing_source_zone",
           "S5": "CALENDAR_REFRESH_OUTCOME_UNKNOWN", "S6": "CALENDAR_ACCOUNT_DISCONNECTED"}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest().upper()


def verify_tree(root, manifest, expected, *, self_in_tree=False):
    if digest(manifest) != expected:
        raise RuntimeError("input manifest mismatch")
    seen = set()
    for line in manifest.read_text(encoding="utf-8-sig").splitlines():
        pin, relative = line.split("  ", 1)
        path = (root / relative).resolve()
        if (not path.is_relative_to(root) or path.relative_to(root).as_posix() != relative
                or relative in seen or digest(path) != pin):
            raise RuntimeError("input inventory mismatch")
        seen.add(relative)
    actual = {p.relative_to(root).as_posix() for p in root.rglob("*")
              if p.is_file() and (not self_in_tree or p != manifest)}
    if actual != seen:
        raise RuntimeError("input inventory mismatch")


def read_ready(child, seconds):
    result = Future()

    def read():
        try:
            result.set_result(child.stdout.readline(33))
        except Exception as exc:
            result.set_exception(exc)

    worker = threading.Thread(target=read, daemon=True)
    worker.start()
    try:
        if result.result(timeout=seconds) not in (b'{"ready":true}\n', b'{"ready":true}\r\n'):
            raise RuntimeError("fixture runner readiness refused")
    finally:
        if worker.is_alive():
            worker.join(timeout=1)
    if worker.is_alive():
        raise RuntimeError("fixture readiness worker did not retire")


def validate_receipt(receipt, case):
    if (type(receipt) is not dict or set(receipt) != {"complete", "scenario", "refresh", "actions"}
            or receipt["complete"] is not True or receipt["scenario"] != case
            or receipt["actions"] != [list(item) for item in CASES[case]]):
        raise RuntimeError("scenario completion evidence mismatch")
    refresh = receipt["refresh"]
    if case == "S1":
        if refresh is not None:
            raise RuntimeError("unexpected first-connect refresh")
        return
    expected_status = 503 if case == "S5" else 200
    expected_exchanges = 1 if case in ("S5", "S6") else 3
    if refresh != {"refresh_count": 1, "http_status": expected_status, "marker": MARKERS[case],
                   "peer_exchanges": expected_exchanges, "peer_joined": True}:
        raise RuntimeError("scenario refresh evidence mismatch")


def cleanup_exact(ops, ids, deadline, record):
    runner, database = ids["runner"], ids["database"]
    if ops.check_identity(runner, "runner", deadline=deadline) != {"status": "exited", "exit_code": 0}:
        raise RuntimeError("runner did not exit successfully")
    if ops.remove_exact(runner, deadline=deadline) != runner or not ops.verify_absent(runner, deadline=deadline):
        raise RuntimeError("runner removal unresolved")
    record("removed", {"role": "runner", "id": runner})
    if ops.check_identity(database, "database", deadline=deadline)["status"] != "running":
        raise RuntimeError("database identity or state unresolved")
    if ops.sigint_exact(database, deadline=deadline) != database or ops.wait_exact(database, deadline=deadline) != 0:
        raise RuntimeError("database shutdown unresolved")
    if ops.check_identity(database, "database", deadline=deadline) != {"status": "exited", "exit_code": 0}:
        raise RuntimeError("database post-stop identity or state unresolved")
    if ops.remove_exact(database, deadline=deadline) != database or not ops.verify_absent(database, deadline=deadline):
        raise RuntimeError("database removal unresolved")
    record("removed", {"role": "database", "id": database})


def run(case, *, config_hash, manifest_hash, static_hash):
    if case not in CASES or not (sys.flags.isolated and sys.flags.no_site and sys.dont_write_bytecode):
        raise RuntimeError("isolated operator flags and named scenario required")
    case_root = ROOT / case
    payload = case_root / "payload"
    manifest = payload / "SHA256SUMS.txt"
    cfg_path = case_root / "docker-ops-config.json"
    if digest(cfg_path) != config_hash:
        raise RuntimeError("Docker configuration pin mismatch")
    cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
    verify_tree(payload, manifest, manifest_hash, self_in_tree=True)
    verify_tree(ROOT / "static", ROOT / "Browser-Calendar-Only-Manifest.sha256", static_hash)
    if digest(Path(cfg["docker"])) != cfg["docker_sha256"]:
        raise RuntimeError("Docker executable changed")
    if ("docker_transport" in sys.modules or Path(cfg["source_directory"]) != payload
            or Path(cfg["manifest"]) != manifest or cfg["endpoint"] != "npipe:////./pipe/dockerDesktopLinuxEngine"):
        raise RuntimeError("fixture Docker source refused")
    sys.path.insert(0, str(payload / "fixture"))
    from docker_transport import DockerOps

    evidence = case_root / "evidence"
    if Path(cfg["public_ca_directory"]) != evidence / "public-ca":
        raise RuntimeError("public CA destination refused")
    evidence.mkdir()
    (evidence / "public-ca").mkdir()
    ids = {}
    child = pipe = server = None
    stderr_thread = None
    stderr_overflow = threading.Event()
    deadline = monotonic() + 900
    with (evidence / "browser-host-receipt.jsonl").open("x", encoding="utf-8") as handle:
        def record(event, data):
            handle.write(json.dumps({"event": event, "data": data}, separators=(",", ":")) + "\n")
            handle.flush()
            os.fsync(handle.fileno())

        try:
            ops = DockerOps(cfg, record)
            record("attempt", {"scenario": case, "manifest": manifest_hash, "configuration": config_hash})
            if not ops.verify_inputs(manifest_hash, deadline=deadline) or not ops.verify_runtime_pins(deadline=deadline):
                raise RuntimeError("fixture input or runtime pin mismatch")
            ids["database"] = ops.create("database", ids, deadline=deadline)
            record("created", {"role": "database", "id": ids["database"]})
            if ops.check_identity(ids["database"], "database", deadline=deadline)["status"] != "created":
                raise RuntimeError("new database state mismatch")
            if ops.start_database(ids["database"], deadline=deadline) != ids["database"]:
                raise RuntimeError("database start unresolved")
            if not ops.verify_fixture_ready(ids["database"], deadline=deadline):
                raise RuntimeError("database readiness unresolved")
            ids["runner"] = ops.create("runner", ids, deadline=deadline)
            record("created", {"role": "runner", "id": ids["runner"]})
            if ops.check_identity(ids["runner"], "runner", deadline=deadline)["status"] != "created":
                raise RuntimeError("new runner state mismatch")
            if digest(Path(cfg["docker"])) != cfg["docker_sha256"]:
                raise RuntimeError("Docker executable changed")
            if ops.calls >= cfg["command_count_cap"]:
                raise RuntimeError("Docker command limit")
            ops.calls += 1
            attach = ["start", "--attach", "--interactive", ids["runner"]]
            record("docker_command", attach)
            child = subprocess.Popen(
                [cfg["docker"], "--config", cfg["docker_config"], "--host", cfg["endpoint"], *attach],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
            stderr_hash = hashlib.sha256()
            stderr_count = 0

            def capture_stderr():
                nonlocal stderr_count
                try:
                    while chunk := child.stderr.read1(4096):
                        stderr_count += len(chunk)
                        stderr_hash.update(chunk)
                        if stderr_count > 65536:
                            stderr_overflow.set()
                            return
                except OSError:
                    stderr_overflow.set()

            stderr_thread = threading.Thread(target=capture_stderr, daemon=True)
            stderr_thread.start()
            read_ready(child, min(60, deadline - monotonic()))
            pipe = OwnedPipe(child, shutdown_seconds=10, expect_receipt=True)
            server = create_server(port=5174, static_root=ROOT / "static", pipe=pipe,
                                   deadline=min(deadline, monotonic() + 540), exchange_seconds=255)
            print("READY http://127.0.0.1:5174", flush=True)
            finish = evidence / "Finish-Synthetic-Scenario.txt"
            while not finish.exists():
                if (monotonic() >= server.fixture_deadline or server.fixture_stopped
                        or stderr_overflow.is_set() or child.poll() is not None):
                    raise RuntimeError("browser scenario stopped")
                server.handle_request()
            if finish.read_bytes() != b"FINISH\n":
                raise RuntimeError("unexpected finish marker")
            if case == "S5" and (server.fixture_last_refresh is None
                                 or monotonic() - server.fixture_last_refresh < 60):
                raise RuntimeError("no-replay observation window incomplete")
            server.server_close()
            server = None
            pipe.close()
            stderr_thread.join(timeout=5)
            if stderr_thread.is_alive() or stderr_overflow.is_set() or stderr_count != 0:
                raise RuntimeError("runner stderr disposition unresolved")
            record("runner_stderr", {"bytes": stderr_count, "sha256": stderr_hash.hexdigest().upper()})
            validate_receipt(pipe.receipt, case)
            record("scenario_pass", pipe.receipt)
            if not ops.verify_inputs(manifest_hash, deadline=deadline):
                raise RuntimeError("fixture inputs changed")
            cleanup_exact(ops, ids, deadline, record)
            record("complete", {"scenario": case, "success": True})
        except BaseException:
            if server is not None:
                server.server_close()
            if child is not None and child.poll() is None:
                child.kill()
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    record("local_cli_retirement", {"status": "UNKNOWN"})
            if stderr_thread is not None:
                stderr_thread.join(timeout=5)
            record("stopped", {"known_ids": ids, "automatic_failure_cleanup": False})
            raise


def main():
    parse = argparse.ArgumentParser()
    parse.add_argument("scenario", choices=CASES)
    parse.add_argument("--config-sha", required=True)
    parse.add_argument("--manifest-sha", required=True)
    parse.add_argument("--static-sha", required=True)
    args = parse.parse_args()
    run(args.scenario, config_hash=args.config_sha, manifest_hash=args.manifest_sha, static_hash=args.static_sha)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.stderr.write("STOP: synthetic browser scenario; preserve evidence; no automatic retry or failure cleanup\n")
        raise SystemExit(125) from None