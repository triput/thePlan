"""Operator-held runner for one isolated synthetic browser scenario."""
from contextlib import redirect_stderr, redirect_stdout
import json
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "http://127.0.0.1:5174"
CALLBACK = ORIGIN + "/api/v1/calendar/oauth/google/callback"
SCENARIOS = {
    "S1": ("first-connect", None),
    "S2": ("preconnected", "ready"),
    "S3": ("preconnected", "ready"),
    "S4": ("preconnected", "missing-zone"),
    "S5": ("preconnected", "unknown-ack"),
    "S6": ("preconnected", "disconnected"),
}


def run_fixture(scenario_id, incoming, outgoing, *, client_id):
    from i01_asgi_app import asgi_client
    from np_auth_seed import fixture_settings
    from np_provider_peer import PeerMaterial, SyntheticProviderPeer
    from np_provider_routes import google_api_route
    from np_runner_entry import _open_native_setup_factory
    from synthetic_browser_app import build_synthetic_browser_app
    from synthetic_browser_asgi_bridge import serve
    from synthetic_browser_google_front_door import synthetic_google_front_door
    from synthetic_browser_google_scenarios import google_browser_scenario
    from synthetic_browser_refresh_client import BrowserRefreshClient
    from synthetic_browser_seed import (
        CALENDAR_ID, read_authorized_inventory, seed_first_connect_browser, seed_preconnected_browser,
    )
    from synthetic_browser_settings import verify_fixture_timezone

    seed_kind, case = SCENARIOS[scenario_id]
    factory = _open_native_setup_factory(settings=fixture_settings())
    verify_fixture_timezone(factory)
    seed = seed_first_connect_browser() if seed_kind == "first-connect" else seed_preconnected_browser()
    app = build_synthetic_browser_app()

    def inventory():
        return read_authorized_inventory(factory, seed.owner_id)

    def scenario(body):
        if case is None:
            raise RuntimeError("first-connect scenario must not refresh")
        _, ids = inventory()
        if len(ids) != 1:
            raise RuntimeError("exact refresh subscription required")
        return google_browser_scenario(case, body, calendar_id=CALENDAR_ID,
                                      expected_subscription_id=ids[0], token_expired=True)

    def peer(scripts):
        return SyntheticProviderPeer(peer_id="peer-browser-" + scenario_id,
                                     route=google_api_route(), connection_scripts=scripts, material=PeerMaterial())

    observations = []

    def observe(method, path, status):
        if method == "PUT" and path.endswith("/subscriptions"):
            observations.append(("save", status))
        elif method == "POST" and path == "/api/v1/calendar/covering-refresh":
            observations.append(("refresh", status))
        elif method == "GET" and path == "/api/v1/calendar/oauth/google/callback":
            observations.append(("callback", status))

    with synthetic_google_front_door(app, owner_id=seed.owner_id, calendar_id=CALENDAR_ID):
        with asgi_client(app) as asgi:
            asgi.cookies.set("session", seed.cookie)
            client = BrowserRefreshClient(asgi, make_scenario=scenario, make_peer=peer)
            outgoing.write(b'{"ready":true}\n')
            outgoing.flush()
            completed = serve(client, incoming, outgoing, account_id=None, subscription_ids=(),
                              calendar_ids=(CALENDAR_ID,), fixture_client_id=client_id,
                              fixture_callback=CALLBACK, fixture_origin=ORIGIN,
                              inventory_reader=inventory, observe=observe)
            if not completed:
                raise RuntimeError("synthetic bridge stopped")
            if case is None:
                account, ids = inventory()
                if account is None or len(ids) != 1 or client.refresh_count:
                    raise RuntimeError("first-connect scenario outcome missing")
            elif client.evidence is None or client.refresh_count != 1:
                raise RuntimeError("single accepted browser refresh required")
    expected = {
        "S1": [("callback", 302), ("save", 200)],
        "S2": [("refresh", 200)],
        "S3": [("save", 200), ("refresh", 200)],
        "S4": [("refresh", 200)],
        "S5": [("refresh", 503)],
        "S6": [("refresh", 200), ("callback", 302)],
    }
    if observations != expected[scenario_id]:
        raise RuntimeError("browser action order or outcome mismatch")
    receipt = {"complete": True, "scenario": scenario_id, "refresh": client.evidence,
               "actions": observations}
    outgoing.write(json.dumps(receipt, separators=(",", ":")).encode("ascii") + b"\n")
    outgoing.flush()


def main():
    if not (sys.flags.isolated and sys.flags.no_site and sys.dont_write_bytecode):
        raise RuntimeError("isolated runner flags required")
    sys.path.insert(0, str(ROOT / "fixture"))
    from np_runner_entry import (
        BoundedOutput, admit_isolated_import_bootstrap, admit_provider_pki_generated_once,
        admit_runner_identity, bind_runtime_public_ca_hash, load_runner_config,
    )

    admit_runner_identity()
    config = load_runner_config(ROOT / "runner-config.json")
    scenario_id = config.get("synthetic_browser_scenario")
    if scenario_id not in SCENARIOS:
        raise RuntimeError("unapproved synthetic browser scenario")
    admit_isolated_import_bootstrap(site_directories=config.get("site_directories"))
    from synthetic_browser_settings import install_fixture_environment

    outgoing = sys.stdout.buffer
    incoming = sys.stdin.buffer
    sink = BoundedOutput()
    with redirect_stdout(sink), redirect_stderr(sink):
        client_id = install_fixture_environment(ORIGIN)
        bind_runtime_public_ca_hash(config)
        pki = admit_provider_pki_generated_once(launch_ready=True)
        if pki.get("status") != "GENERATED":
            raise RuntimeError("fixture PKI not generated")
        run_fixture(scenario_id, incoming, outgoing, client_id=client_id)
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except Exception:
        sys.stderr.write('{"stop":"SYNTHETIC_BROWSER_RUNNER_STOP"}\n')
        code = 125
    raise SystemExit(code)