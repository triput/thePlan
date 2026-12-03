"""Browser-only Google stubs scoped to an isolated fixture app."""
from contextlib import contextmanager
import os

_EMAIL = "browser-fixture@example.test"
_ACCESS = "browser-fixture-access"
_REFRESH = "browser-fixture-refresh"


@contextmanager
def synthetic_google_front_door(app, *, owner_id, calendar_id):
    """Keep OAuth connect, picker and save identity reads synthetic.

    The covering token and events client retains its native transport. Install
    only while the fixture is exclusively owned by the serial browser runner.
    """
    if os.name != "posix" or os.getuid() == 0 or set(os.listdir("/sys/class/net")) != {"lo"}:
        raise RuntimeError("isolated synthetic runner required")
    if app.title != "I01/I02 covering fixture ASGI" or app.state.covering_release_binding is None:
        raise RuntimeError("bound synthetic fixture app required")
    if not owner_id or type(calendar_id) is not str or not calendar_id.startswith("np-browser-"):
        raise RuntimeError("synthetic owner and calendar required")

    from app.api.routes import calendar
    from app.services import google_calendar

    def exchange(config, code):
        if code != "synthetic-code":
            raise RuntimeError("unexpected synthetic OAuth callback")
        return {"access_token": _ACCESS, "refresh_token": _REFRESH, "expires_in": 3600}

    def email(access):
        if access != _ACCESS:
            raise RuntimeError("unexpected synthetic userinfo access")
        return _EMAIL

    def access_token(db, *, settings, account):
        if account.owner_id != owner_id or account.account_email != _EMAIL:
            raise RuntimeError("unexpected synthetic account")
        return _ACCESS

    def calendars(access):
        if access != _ACCESS:
            raise RuntimeError("unexpected synthetic picker access")
        return [{"id": calendar_id, "summary": "Synthetic Google calendar", "primary": True, "timeZone": "UTC"}]

    def refuse_legacy_import(*args, **kwargs):
        raise RuntimeError("implicit or legacy Google import refused in browser fixture")

    patches = (
        (calendar, "exchange_google_code_for_tokens", exchange),
        (calendar, "fetch_google_email", email),
        (calendar, "get_google_access_token", access_token),
        (calendar, "list_google_calendars", calendars),
        (calendar, "sync_google_account_events", refuse_legacy_import),
        (google_calendar, "get_valid_access_token", access_token),
        (google_calendar, "list_google_calendars", calendars),
    )
    originals = [(module, field, getattr(module, field)) for module, field, _ in patches]
    try:
        for module, field, value in patches:
            setattr(module, field, value)
        yield
    finally:
        for module, field, value in reversed(originals):
            setattr(module, field, value)