"""Exact disposable browser settings. Configure before importing app modules."""
import os
import sys
from urllib.parse import urlencode


def install_fixture_environment(origin):
    if origin != "http://127.0.0.1:5174":
        raise RuntimeError("unexpected host browser fixture origin")
    if "app.config" in sys.modules or "app.db" in sys.modules:
        raise RuntimeError("fixture environment must precede app import")
    if any(k.upper().startswith("PG") for k in os.environ):
        raise RuntimeError("ambient libpq settings refused")
    from np_auth_seed import (
        FIXTURE_GOOGLE_CLIENT_ID, FIXTURE_GOOGLE_CLIENT_SECRET,
        FIXTURE_SESSION_SECRET, FIXTURE_TOKEN_ENCRYPTION_KEY,
    )

    query = urlencode({
        "hostaddr": "127.0.0.1",
        "sslmode": "verify-full",
        "sslrootcert": "/public-ca/ca.crt",
        "sslcert": "/tmp/np-absent-client.crt",
        "sslkey": "/tmp/np-absent-client.key",
        "passfile": "/tmp/np-absent-pgpass",
        "connect_timeout": "5",
        "options": "-c timezone=UTC -c statement_timeout=5000 -c lock_timeout=1000",
    })
    os.environ.update({
        "DATABASE_URL": "postgresql+psycopg://dex_fixture@native-fixture.invalid:5432/dex_fixture?" + query,
        "TOKEN_ENCRYPTION_KEY": FIXTURE_TOKEN_ENCRYPTION_KEY,
        "SESSION_SECRET": FIXTURE_SESSION_SECRET,
        "GOOGLE_CLIENT_ID": FIXTURE_GOOGLE_CLIENT_ID,
        "GOOGLE_CLIENT_SECRET": FIXTURE_GOOGLE_CLIENT_SECRET,
        "GOOGLE_CLIENT_SECRETS_FILE": "",
        "GOOGLE_REDIRECT_URI": origin + "/api/v1/calendar/oauth/google/callback",
        "FRONTEND_ORIGIN": origin,
        "SEED_DEMO_USER": "false",
        "SESSION_HTTPS_ONLY": "false",
        "ASSIST_ENABLED": "false",
    })
    return FIXTURE_GOOGLE_CLIENT_ID


def verify_fixture_timezone(factory):
    """Demand UTC on a connection using the native fixture profile."""
    from sqlalchemy import text

    db = factory.open_setup_session()
    try:
        if db.execute(text("SHOW TimeZone")).scalar_one() != "UTC":
            raise RuntimeError("fixture database session timezone is not UTC")
    finally:
        factory.close(db)