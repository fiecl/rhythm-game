import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict


class SongOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    title: str
    artist: str | None
    filename: str
    duration_s: float | None
    bpm: float | None
    created_at: datetime


class ChartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    song_id: uuid.UUID
    difficulty: str
    style: str
    lanes: int
    note_count: int
    filename: str
    created_at: datetime


class ScoreIn(BaseModel):
    chart_id: uuid.UUID
    player: str = "guest"
    score: int
    max_combo: int
    perfect: int
    good: int
    miss: int


class ScoreOut(ScoreIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    created_at: datetime
