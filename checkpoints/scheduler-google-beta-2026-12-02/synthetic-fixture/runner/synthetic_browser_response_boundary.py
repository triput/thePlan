"""Synthetic browser redirect and body admission. No network or listener."""
from dataclasses import dataclass
import re
from urllib.parse import parse_qsl, urlencode, urlsplit

_START = "/api/v1/calendar/oauth/google/start"
_CALLBACK = "/api/v1/calendar/oauth/google/callback"
_STATE = re.compile(r"[A-Za-z0-9_-]{16,128}")
_RESPONSE_BYTES = 256 * 1024


@dataclass(frozen=True)
class BrowserResponse:
    status: int
    body: bytes
    location: str | None = None


def admit_response(path, status, body, locations, *, fixture_client_id, fixture_callback, fixture_origin):
    """Validate one runner response and rewrite only expected fixture redirects.

    Cookie custody belongs to the bridge; runner headers must never be forwarded
    wholesale to the browser. A caller emits its own JSON/content-length headers.
    """
    if type(status) is not int or not 200 <= status <= 599:
        raise ValueError("response status refused")
    if type(body) is not bytes or len(body) > _RESPONSE_BYTES:
        raise ValueError("response body refused")
    if type(locations) is not tuple or len(locations) > 1:
        raise ValueError("location inventory refused")
    if not locations:
        if 300 <= status < 400:
            raise ValueError("unapproved redirect")
        return BrowserResponse(status, body)
    location = locations[0]
    if status != 302 or type(location) is not str or len(location) > 2048:
        raise ValueError("unapproved redirect")
    if not location.isascii() or any(ord(ch) < 33 or ord(ch) == 127 for ch in location) or chr(92) in location:
        raise ValueError("unsafe redirect")
    parts = urlsplit(location)
    if parts.fragment:
        raise ValueError("unexpected redirect fragment")
    if path == _START:
        if (parts.scheme, parts.netloc, parts.path) != ("https", "accounts.google.com", "/o/oauth2/v2/auth"):
            raise ValueError("unexpected OAuth authorization location")
        pairs = parse_qsl(parts.query, strict_parsing=True, max_num_fields=12)
        fields = dict(pairs)
        if (len(pairs) != len(fields) or fields.get("client_id") != fixture_client_id
                or fields.get("redirect_uri") != fixture_callback or fields.get("response_type") != "code"
                or _STATE.fullmatch(fields.get("state", "")) is None):
            raise ValueError("unexpected OAuth authorization fields")
        query = urlencode({"code": "synthetic-code", "state": fields["state"]})
        return BrowserResponse(302, b"", _CALLBACK + "?" + query)
    if path == _CALLBACK and location == fixture_origin + "/?gcal=connected":
        return BrowserResponse(302, b"", "/?gcal=connected")
    raise ValueError("redirect outside fixture")