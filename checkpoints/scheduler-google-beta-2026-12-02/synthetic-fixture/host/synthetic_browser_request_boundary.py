"""Finite browser requests for a synthetic ASGI bridge. No listener or transport."""
from dataclasses import dataclass
import json
import re
from urllib.parse import parse_qsl, urlsplit
from uuid import UUID


BODY_LIMIT = 16 * 1024
TARGET_LIMIT = 2048
_ACCOUNT = re.compile(r"/api/v1/calendar/accounts/([0-9a-f-]{36})/subscriptions")
_SIMPLE_READS = {
    "/api/v1/auth/me",
    "/api/v1/settings",
    "/api/v1/calendar/accounts",
    "/api/v1/calendar/calendars",
    "/api/v1/calendar/oauth/google/start",
    "/api/v1/calendar/oauth/google/callback",
}
_REFRESH = "/api/v1/calendar/covering-refresh"


@dataclass(frozen=True)
class Request:
    method: str
    path: str
    query: str
    body: bytes


def admit(method, target, body, *, account_id, subscription_ids, calendar_ids):
    """Accept only the named synthetic account, case subscriptions and methods."""
    if type(target) is not str or len(target) > TARGET_LIMIT or not target.isascii():
        raise ValueError("request target refused")
    if any(ord(ch) < 33 or ord(ch) == 127 for ch in target) or chr(92) in target:
        raise ValueError("request target refused")
    if not target.startswith("/") or target.startswith("//") or "#" in target:
        raise ValueError("same-origin relative target required")
    if type(body) is not bytes or len(body) > BODY_LIMIT:
        raise ValueError("request body refused")
    parts = urlsplit(target)
    if parts.scheme or parts.netloc or "%" in parts.path:
        raise ValueError("request path refused")
    path = parts.path
    pairs = parse_qsl(parts.query, keep_blank_values=True, strict_parsing=True, max_num_fields=4)
    query = dict(pairs)
    if len(query) != len(pairs):
        raise ValueError("duplicate query fields")
    if path == "/api/v1/calendar/calendars":
        if query != {"account_id": str(account_id)}:
            raise ValueError("unexpected picker account")
    elif path == "/api/v1/calendar/oauth/google/callback":
        if set(query) != {"code", "state"} or query["code"] != "synthetic-code" or not query["state"]:
            raise ValueError("unexpected OAuth fixture callback")
    elif query:
        raise ValueError("unexpected query fields")

    match = _ACCOUNT.fullmatch(path)
    if match and match[1] != str(account_id):
        raise ValueError("unexpected subscription account")
    if method == "GET" and (path in _SIMPLE_READS or match):
        if body:
            raise ValueError("unexpected GET body")
    elif method == "PUT" and match:
        value = json.loads(body)
        if type(value) is not dict or set(value) != {"items"} or type(value["items"]) is not list:
            raise ValueError("invalid subscription save envelope")
        allowed_calendars = set(calendar_ids)
        selected = []
        for item in value["items"]:
            if type(item) is not dict or not set(item) <= {"external_calendar_id", "summary", "role", "is_enabled"}:
                raise ValueError("invalid subscription save item")
            calendar = item.get("external_calendar_id")
            if type(calendar) is not str or calendar not in allowed_calendars:
                raise ValueError("unexpected saved calendar")
            selected.append(calendar)
        if len(set(selected)) != len(selected):
            raise ValueError("duplicate saved calendar")
    elif method == "POST" and path == _REFRESH:
        value = json.loads(body)
        ids = value.get("subscription_ids") if type(value) is dict else None
        allowed = {str(UUID(str(identifier))) for identifier in subscription_ids}
        if type(ids) is not list or not ids or any(type(i) is not str for i in ids):
            raise ValueError("invalid refresh subscription inventory")
        if len(set(ids)) != len(ids) or not set(ids) <= allowed:
            raise ValueError("unexpected refresh subscriptions")
    else:
        raise ValueError("route or method refused")
    return Request(method, path, parts.query, body)
