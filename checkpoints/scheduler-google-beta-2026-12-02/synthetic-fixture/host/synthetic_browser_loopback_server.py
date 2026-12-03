"""Loopback-only facade. Importing this module never binds a socket."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from time import monotonic

from synthetic_browser_http_handler import Reply, dispatch

_BODY_CAP = 16 * 1024
_POLICY = (
    "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
    "form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
)


def read_body(headers, stream, method):
    lengths = headers.get_all("Content-Length", [])
    if headers.get_all("Transfer-Encoding", []) or len(lengths) > 1:
        raise ValueError("fixture request framing refused")
    if not lengths:
        if method in ("POST", "PUT"):
            raise ValueError("fixture write length required")
        return b""
    value = lengths[0]
    if not value.isascii() or not value.isdecimal() or len(value) > 5:
        raise ValueError("fixture content length refused")
    length = int(value)
    if length > _BODY_CAP or (method == "GET" and length):
        raise ValueError("fixture request body bound")
    body = stream.read(length)
    if len(body) != length:
        raise ValueError("fixture request body truncated")
    return body


class FixtureHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *_):
        # Do not write request targets, state or session information to logs.
        return

    def do_GET(self):
        self._serve()

    do_POST = do_GET
    do_PUT = do_GET

    def _serve(self):
        remaining = self.server.fixture_deadline - monotonic()
        if remaining <= 0:
            self.server.fixture_stopped = True
            self._reply(Reply(503, "application/json", b'{"code":"FIXTURE_DEADLINE"}'))
            return
        try:
            hosts = self.headers.get_all("Host", [])
            origins = self.headers.get_all("Origin", [])
            if len(hosts) != 1 or len(origins) > 1:
                raise ValueError("fixture header inventory refused")
            body = read_body(self.headers, self.rfile, self.command)
            reply = dispatch(
                method=self.command, target=self.path, host=hosts[0],
                origin=origins[0] if origins else None, body=body,
                fixture_origin=self.server.fixture_origin, static_root=self.server.fixture_static_root,
                pipe=self.server.fixture_pipe, seconds=min(remaining, self.server.fixture_exchange_seconds),
            )
        except (ValueError, TimeoutError, OSError, RuntimeError):
            self.server.fixture_stopped = True
            reply = Reply(503, "application/json", b'{"code":"FIXTURE_BRIDGE_STOPPED"}')
        if self.command == "POST" and self.path == "/api/v1/calendar/covering-refresh":
            self.server.fixture_last_refresh = monotonic()
        self._reply(reply)

    def _reply(self, reply):
        self.send_response(reply.status)
        self.send_header("Content-Type", reply.media_type)
        self.send_header("Content-Length", str(len(reply.body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", _POLICY)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        if reply.location is not None:
            self.send_header("Location", reply.location)
        self.end_headers()
        self.wfile.write(reply.body)


class FixtureHTTPServer(HTTPServer):
    allow_reuse_address = False

    def get_request(self):
        conn, address = super().get_request()
        conn.settimeout(5)
        return conn, address


def create_server(*, port, static_root, pipe, deadline, exchange_seconds):
    """Bind only the exact fixture loopback address when the operator launches."""
    if type(port) is not int or not 1024 <= port <= 65535 or exchange_seconds <= 0 or deadline <= monotonic():
        raise ValueError("fixture server parameters refused")
    server = FixtureHTTPServer(("127.0.0.1", port), FixtureHandler)
    server.timeout = 0.5
    server.fixture_origin = f"http://127.0.0.1:{port}"
    server.fixture_static_root = static_root
    server.fixture_pipe = pipe
    server.fixture_deadline = deadline
    server.fixture_exchange_seconds = exchange_seconds
    server.fixture_stopped = False
    server.fixture_last_refresh = None
    return server