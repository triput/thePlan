"""Seed a preconnected synthetic account for the isolated browser fixture."""
from dataclasses import dataclass, field
import os

CALENDAR_ID = "np-browser-primary"
ACCOUNT_EMAIL = "browser-fixture@example.test"


@dataclass(frozen=True)
class BrowserSession:
    owner_id: object
    account_id: object
    subscription_ids: tuple
    calendar_ids: tuple[str, ...]
    cookie: str = field(repr=False)


def _fresh_fixture():
    if os.name != "posix" or os.getuid() == 0 or set(os.listdir("/sys/class/net")) != {"lo"}:
        raise RuntimeError("isolated browser fixture runner required")
    if any(key.upper().startswith("PG") for key in os.environ):
        raise RuntimeError("ambient database configuration refused")
    from np_auth_seed import fixture_settings
    from np_runner_entry import _open_native_setup_factory, provision_disposable_schema

    settings = fixture_settings()
    factory = _open_native_setup_factory(settings=settings)
    provision_disposable_schema(factory)
    return settings, factory


def seed_preconnected_browser():
    """Provision a fresh disposable schema and seed the preconnected scenario."""
    settings, factory = _fresh_fixture()
    from app.models import CalendarAccount, CalendarSubscription
    from np_auth_seed import seed_browser_owner_with_subscriptions

    db = factory.open_setup_session()
    try:
        seed = seed_browser_owner_with_subscriptions(
            db, settings=settings, username_prefix="np-browser",
            subscription_count=1, provider="google", expired=True,
            mark_covering_fresh_at_seed=False,
        )
        if len(seed.account_ids) != 1 or len(seed.subscription_ids) != 1 or not seed.cookie:
            raise RuntimeError("unexpected synthetic browser seed")
        account = db.get(CalendarAccount, seed.account_ids[0])
        subscription = db.get(CalendarSubscription, seed.subscription_ids[0])
        if (account is None or subscription is None or account.owner_id != seed.owner_id
                or subscription.owner_id != seed.owner_id or subscription.calendar_account_id != account.id):
            raise RuntimeError("synthetic account ownership mismatch")
        account.account_email = ACCOUNT_EMAIL
        subscription.external_calendar_id = CALENDAR_ID
        db.commit()
        return BrowserSession(seed.owner_id, account.id, tuple(seed.subscription_ids), (CALENDAR_ID,), seed.cookie)
    finally:
        factory.close(db)

@dataclass(frozen=True)
class FirstConnectSession:
    owner_id: object
    cookie: str = field(repr=False)


def seed_first_connect_browser():
    """Seed only a signed-in owner in a fresh disposable schema."""
    _, factory = _fresh_fixture()
    from app.models import CalendarAccount
    from np_auth_seed import mint_signed_session_cookie
    from tests.support.assessment_sql_fixture import seed_owner

    db = factory.open_setup_session()
    try:
        bundle = seed_owner(db, username_prefix="np-browser-first-connect")
        if db.query(CalendarAccount).filter(CalendarAccount.owner_id == bundle.owner_id).count() != 0:
            raise RuntimeError("first-connect owner already has a calendar account")
        result = FirstConnectSession(
            bundle.owner_id,
            mint_signed_session_cookie(user_id=bundle.user.id, session_epoch=int(bundle.user.session_epoch)),
        )
        if not result.cookie:
            raise RuntimeError("synthetic session missing")
        db.commit()
        return result
    finally:
        factory.close(db)

def read_authorized_inventory(factory, owner_id):
    """Read only the fixture owner's expected account and calendar."""
    from app.models import CalendarAccount, CalendarSubscription
    from app.models.enums import CalendarProvider

    db = factory.open_setup_session()
    try:
        accounts = db.query(CalendarAccount).filter(CalendarAccount.owner_id == owner_id).all()
        if not accounts:
            return None, ()
        if len(accounts) != 1:
            raise RuntimeError("unexpected fixture account inventory")
        account = accounts[0]
        if account.provider != CalendarProvider.google or account.account_email != ACCOUNT_EMAIL:
            raise RuntimeError("unexpected fixture account identity")
        rows = db.query(CalendarSubscription).filter(CalendarSubscription.calendar_account_id == account.id).all()
        if len(rows) != 1 or rows[0].owner_id != owner_id or rows[0].external_calendar_id != CALENDAR_ID:
            raise RuntimeError("unexpected fixture subscription inventory")
        return account.id, (rows[0].id,)
    finally:
        factory.close(db)