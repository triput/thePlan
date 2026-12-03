"""Test-only CoveringReleasePlan for a browser runner in the isolated fixture.

This module never starts an app, listener, peer, or database. The operator
packet must supply the verified disposable runtime before calling it.
"""
import os
from pathlib import Path


def install_synthetic_browser_binding(app):
    """Install the approved Google-only route inventory on a fresh I01 fixture app."""
    if os.name != "posix" or os.getuid() == 0:
        raise RuntimeError("nonroot isolated fixture runner required")
    if set(os.listdir("/sys/class/net")) != {"lo"}:
        raise RuntimeError("loopback-only fixture network required")
    if any(key.upper().startswith("PG") for key in os.environ):
        raise RuntimeError("ambient database configuration refused")
    if app.title != "I01/I02 covering fixture ASGI" or app.state.covering_release_binding is not None:
        raise RuntimeError("fresh synthetic ASGI fixture required")
    from app.services.covering_release_plan import CoveringReleasePlan
    from np_auth_seed import fixture_settings
    from np_provider_routes import google_api_route, google_token_route
    from np_runner_entry import _fixture_database_profile, _google_provider_routes, _runtime_pins_from_config

    database = _fixture_database_profile()
    if (database.address, database.port, database.database, database.username, database.ca_file) != (
        "127.0.0.1", 5432, "dex_fixture", "dex_fixture", "/public-ca/ca.crt"
    ):
        raise RuntimeError("unexpected disposable database profile")
    routes = _google_provider_routes(api_route=google_api_route(), token_route=google_token_route())
    inventory = tuple((peer.hostname, path, purpose) for peer, path, purpose in routes)
    if inventory != (
        ("oauth2.googleapis.com", "/token", "oauth"),
        ("www.googleapis.com", "/calendar/v3/users/me/calendarList", "identity"),
        ("www.googleapis.com", "/calendar/v3/calendars/", "event"),
    ):
        raise RuntimeError("unexpected synthetic Google route inventory")
    for peer, _, _ in routes:
        if (peer.address, peer.port, peer.ca_file) != ("127.0.0.1", 443, "/tmp/np-provider-tls/ca.crt"):
            raise RuntimeError("unexpected synthetic peer dial or CA")
    for certificate in (database.ca_file, routes[0][0].ca_file):
        if not Path(certificate).is_file():
            raise RuntimeError("fixture CA missing")
    plan = CoveringReleasePlan(
        database_profile=database,
        password_supplier=lambda: "",
        runtime_pins=_runtime_pins_from_config(),
        provider_routes=routes,
        settings=fixture_settings(),
    )
    app.state.covering_release_binding = plan
    return plan