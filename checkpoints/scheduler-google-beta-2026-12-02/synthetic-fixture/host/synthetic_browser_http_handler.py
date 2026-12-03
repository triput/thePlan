"""Same-origin HTTP facade for an owned synthetic browser run."""
from dataclasses import dataclass
import json
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit

_BODY_LIMIT = 16 * 1024
_FRAME_LIMIT = 40 * 1024
_STATIC_LIMIT = 8 * 1024 * 1024


@dataclass(frozen=True)
class Reply:
    status: int
    media_type: str
    body: bytes
    location: str | None = None


def dispatch(*, method, target, host, origin, body, fixture_origin, static_root, pipe, seconds):
    """Forward bounded same-origin requests; runner validates dynamic fixture IDs."""
    if host != urlsplit(fixture_origin).netloc or (origin is not None and origin != fixture_origin):
        raise ValueError("fixture origin refused")
    if type(target) is not str or len(target) > 2048 or not target.isascii():
        raise ValueError("fixture target refused")
    if (not target.startswith("/") or target.startswith("//") or chr(92) in target
            or "#" in target or any(ord(ch) < 33 or ord(ch) == 127 for ch in target)):
        raise ValueError("fixture target refused")
    path = urlsplit(target).path
    if "%" in path or any(segment in (".", "..") for segment in path.split("/")):
        raise ValueError("fixture path refused")
    if type(body) is not bytes or len(body) > _BODY_LIMIT:
        raise ValueError("fixture body refused")
    if path.startswith("/api/"):
        if method not in ("GET", "POST", "PUT") or (method == "GET" and body):
            raise ValueError("fixture API method refused")
        if method != "GET" and origin != fixture_origin:
            raise ValueError("fixture write origin required")
        frame = (json.dumps({"method": method, "target": target, "body": body.decode("utf-8")},
                            separators=(",", ":")) + "\n").encode("ascii")
        if len(frame) > _FRAME_LIMIT:
            raise ValueError("fixture frame bound")
        status, content, location = pipe.exchange(frame, path=path, seconds=seconds)
        return Reply(status, "application/json", content, location)
    if method != "GET" or body:
        raise ValueError("fixture static method refused")
    root = Path(static_root).resolve()
    name = "index.html" if path == "/" else path.removeprefix("/")
    asset = (root / name).resolve()
    if not asset.is_relative_to(root) or not asset.is_file() or asset.stat().st_size > _STATIC_LIMIT:
        return Reply(404, "text/plain", b"Fixture asset not found")
    media = mimetypes.guess_type(asset.name)[0] or "application/octet-stream"
    with asset.open("rb") as handle:
        data = handle.read(_STATIC_LIMIT + 1)
    if len(data) > _STATIC_LIMIT:
        raise ValueError("fixture static asset bound")
    return Reply(200, media, data)