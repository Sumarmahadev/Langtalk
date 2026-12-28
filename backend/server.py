"""One-service entry point (for Render's free plan).

  /api/...   the Langtalk API and WebSocket  (main.py)
  /...       the built React website         (the "static" folder)

Run it with:  uvicorn server:root --host 0.0.0.0 --port $PORT
"""
import os

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from main import app as api


class SPAFiles(StaticFiles):
    """Serves the website. Any unknown page (/friends, /history...) gets index.html,
    so React Router can show it."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code == 404:
                return await super().get_response("index.html", scope)
            raise


# reuse the API's start-up work (closing calls that were left open)
root = FastAPI(
    lifespan=api.router.lifespan_context,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
root.mount("/api", api)

STATIC_DIR = os.getenv("STATIC_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "static"))
if os.path.isdir(STATIC_DIR):
    root.mount("/", SPAFiles(directory=STATIC_DIR, html=True), name="site")