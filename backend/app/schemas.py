import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


# ---- Users / auth ----

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    username: str
    created_at: datetime


class UserCredentials(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    password: str = Field(min_length=6, max_length=128)


class TokenResponse(BaseModel):
    token: str
    user: UserOut


# ---- Songs ----

class SongOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    title: str
    artist: str | None
    filename: str
    duration_s: float | None
    bpm: float | None
    created_at: datetime


# ---- Charts ----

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


# ---- Scores ----

class ScoreIn(BaseModel):
    chart_id: uuid.UUID
    score: int
    max_combo: int
    perfect: int
    good: int
    miss: int


class ScoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    chart_id: uuid.UUID
    player: str
    score: int
    max_combo: int
    perfect: int
    good: int
    miss: int
    created_at: datetime


# ---- Profile ----

class BestScore(BaseModel):
    chart_id: uuid.UUID
    song_id: uuid.UUID
    song_title: str
    difficulty: str
    style: str
    lanes: int
    best_score: int
    max_combo: int
    perfect: int
    good: int
    miss: int
    play_count: int
    last_played: datetime


class UserProfile(BaseModel):
    user: UserOut
    songs_count: int
    total_plays: int
    total_score: int
    perfect_count: int
    good_count: int
    miss_count: int
    best_scores: list[BestScore]
