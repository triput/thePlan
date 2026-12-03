"""Bounded exchange with an operator-owned fixture child."""
from concurrent.futures import Future
from subprocess import TimeoutExpired
import json
import queue
import threading

from synthetic_browser_host_protocol import read_response


class OwnedPipe:
    """One serialized exchange at a time. A failure permanently retires the pipe."""

    def __init__(self, process, *, shutdown_seconds=5, expect_receipt=False):
        self._process = process
        self._shutdown_seconds = shutdown_seconds
        self._requests = queue.Queue(maxsize=2)
        self._lock = threading.Lock()
        self._closed = False
        self._expect_receipt = expect_receipt
        self.receipt = None
        self._worker = threading.Thread(target=self._run, name="synthetic-browser-pipe", daemon=True)
        self._worker.start()

    def _run(self):
        while True:
            item = self._requests.get()
            if item is None:
                return
            frame, path, result = item
            try:
                self._process.stdin.write(frame)
                self._process.stdin.flush()
                reply = read_response(self._process.stdout, request_path=path)
            except Exception as exc:
                result.set_exception(exc)
                return
            result.set_result(reply)

    def exchange(self, frame, *, path, seconds):
        if seconds <= 0:
            raise ValueError("positive exchange timeout required")
        with self._lock:
            if self._closed or not self._worker.is_alive() or self._process.poll() is not None:
                raise RuntimeError("fixture pipe unavailable")
            result = Future()
            self._requests.put_nowait((frame, path, result))
            try:
                return result.result(timeout=seconds)
            except Exception:
                self._stop(force=True)
                raise

    def _stop(self, *, force):
        if self._closed:
            return
        self._closed = True
        if self._worker.is_alive():
            self._requests.put_nowait(None)
        if force and self._process.poll() is None:
            self._process.kill()
        self._worker.join(timeout=self._shutdown_seconds)
        if self._worker.is_alive():
            if self._process.poll() is None:
                self._process.kill()
            self._worker.join(timeout=self._shutdown_seconds)
            if self._worker.is_alive():
                raise RuntimeError("fixture pipe worker did not retire")
        self._process.stdin.close()
        try:
            exit_code = self._process.wait(timeout=self._shutdown_seconds)
            if not force and exit_code != 0:
                raise RuntimeError("fixture process exit was unsuccessful")
            if not force and self._expect_receipt:
                line = self._process.stdout.readline(4097)
                if not line.endswith(bytes((10,))) or len(line) > 4096 or self._process.stdout.read(1):
                    raise RuntimeError("fixture terminal receipt framing refused")
                self.receipt = json.loads(line)
        except TimeoutExpired:
            self._process.kill()
            self._process.wait(timeout=self._shutdown_seconds)
            raise RuntimeError("fixture process did not exit cleanly") from None
        finally:
            self._process.stdout.close()

    def close(self):
        with self._lock:
            self._stop(force=False)