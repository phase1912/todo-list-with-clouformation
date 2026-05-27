from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.config import settings
from src.database import connect, disconnect, pool
from src.routes import router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await connect()
    yield
    await disconnect()


app = FastAPI(title="Todo API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.cors_origin],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/health")
async def health():
    db_status = "connected"
    try:
        await pool.fetchval("SELECT 1")
    except Exception:
        db_status = "disconnected"
    return {"status": "ok", "database": db_status}
