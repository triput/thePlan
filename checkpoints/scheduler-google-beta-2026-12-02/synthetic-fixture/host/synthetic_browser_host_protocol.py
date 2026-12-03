"""Host-side codec for the serial synthetic browser bridge. No I/O on import."""
import base64
import binascii
import json
import re
from urllib.parse import parse_qsl, urlsplit

from synthetic_browser_request_boundary import admit

_REQUEST_FRAME = 40 * 1024
_RESPONSE_BODY = 256 * 1024
_RESPONSE_FRAME = 4 * ((_RESPONSE_BODY + 2) // 3) + 4096
_CALLBACK = "/api/v1/calendar/oauth/google/callback"
_STATE = re.compile(r"[A-Za-z0-9_-]{16,128}")


def _unique_fields(pairs):
    fields = {}
    for key, value in pairs:
        if key in fields:
            raise ValueError("duplicate bridge reply field")
        fields[key] = value
    return fields


def encode_request(method, target, body, **fixture):
    request = admit(method, target, body, **fixture)
    frame = (json.dumps({"method": request.method, "target": target,
                         "body": request.body.decode("utf-8")}, separators=(",", ":")) + "\n").encode("ascii")
    if len(frame) > _REQUEST_FRAME:
        raise ValueError("encoded request exceeds frame limit")
    return frame


def read_response(stream, *, request_path):
    frame = stream.readline(_RESPONSE_FRAME + 1)
    if not frame or len(frame) > _RESPONSE_FRAME or not frame.endswith(b"\n"):
        raise ValueError("incomplete or oversized bridge reply")
    value = json.loads(frame, object_pairs_hook=_unique_fields)
    if value == {"stop": "SYNTHETIC_BRIDGE_REFUSED"}:
        raise RuntimeError("synthetic runner stopped")
    if type(value) is not dict or set(value) != {"status", "body_b64", "location"}:
        raise ValueError("unexpected bridge reply schema")
    status, payload, location = value["status"], value["body_b64"], value["location"]
    if type(status) is not int or not 200 <= status <= 599 or type(payload) is not str:
        raise ValueError("unexpected bridge response types")
    try:
        body = base64.b64decode(payload, validate=True)
    except (ValueError, binascii.Error):
        raise ValueError("invalid bridge response body") from None
    if len(body) > _RESPONSE_BODY:
        raise ValueError("oversized bridge response body")
    if location is None:
        if 300 <= status < 400:
            raise ValueError("missing fixture redirect")
    else:
        if (status != 302 or body or type(location) is not str or not location.isascii()
                or any(ord(ch) < 33 or ord(ch) == 127 for ch in location) or chr(92) in location):
            raise ValueError("invalid fixture redirect")
        if request_path == _CALLBACK and location == "/?gcal=connected":
            return status, body, location
        parts = urlsplit(location)
        if request_path != "/api/v1/calendar/oauth/google/start" or (
            parts.scheme or parts.netloc or parts.fragment or parts.path != _CALLBACK
        ):
            raise ValueError("external or unexpected fixture redirect")
        pairs = parse_qsl(parts.query, strict_parsing=True, max_num_fields=2)
        query = dict(pairs)
        if (len(pairs) != 2 or set(query) != {"code", "state"} or query["code"] != "synthetic-code"
                or _STATE.fullmatch(query["state"]) is None):
            raise ValueError("fixture callback fields refused")
    return status, body, location