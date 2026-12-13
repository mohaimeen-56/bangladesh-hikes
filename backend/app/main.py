"""FastAPI application factory for Bangladesh Hikes."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import emailer
from .config import get_settings
from .db import Base, SessionLocal, engine
from .routers import account, admin, auth, bookings, catalog, misc
from .seed import seed

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

CLIENT_HEADER = "x-bh-client"
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    emailer.retry_failed()
    yield


def create_app(*, run_lifespan: bool = True) -> FastAPI:
    settings = get_settings()
    dev = settings.environment == "development"
    app = FastAPI(
        title="Bangladesh Hikes API",
        version="1.0.0",
        lifespan=lifespan if run_lifespan else None,
        docs_url="/api/docs" if dev else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if dev else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_url],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["content-type", CLIENT_HEADER],
    )

    @app.middleware("http")
    async def csrf_and_headers(request: Request, call_next):
        # Cookie sessions + a custom header: browsers won't send this header
        # cross-site without a CORS preflight, which only our frontend passes.
        if (request.method in UNSAFE_METHODS and request.url.path.startswith("/api/")
                and request.headers.get(CLIENT_HEADER) != "web"):
            return JSONResponse({"detail": "Missing client header."}, status_code=403)
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    for module in (auth, account, catalog, bookings, admin, misc):
        app.include_router(module.router)
    return app


app = create_app()
