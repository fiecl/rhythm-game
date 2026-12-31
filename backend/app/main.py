from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import Base, engine
from app.routers import auth, charts, scores, songs, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Dev convenience. In prod, use Alembic migrations instead.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Rhythm Game API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(songs.router)
app.include_router(charts.router)
app.include_router(scores.router)


@app.get("/health")
def health():
    return {"status": "ok"}
