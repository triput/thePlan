"""Build the isolated browser fixture ASGI app without a production lifespan."""
from time import monotonic

from synthetic_browser_binding import install_synthetic_browser_binding


def _mount_read(app, router, path):
    from fastapi import APIRouter

    routes = [
        route for route in router.routes
        if route.path == path and getattr(route, "methods", None) == {"GET"}
    ]
    if len(routes) != 1:
        raise RuntimeError("unexpected fixture read route inventory")
    selected = APIRouter()
    selected.routes.extend(routes)
    app.include_router(selected, prefix="/api/v1")


def build_synthetic_browser_app():
    """Retain production calendar routes and add only browser startup reads."""
    from app.api.routes import auth, settings
    from i01_asgi_app import build_i01_asgi_app
    from np_auth_seed import FIXTURE_SESSION_SECRET

    app = build_i01_asgi_app(clock=monotonic, session_secret=FIXTURE_SESSION_SECRET)
    _mount_read(app, auth.router, "/auth/me")
    _mount_read(app, settings.router, "/settings")
    install_synthetic_browser_binding(app)
    return app