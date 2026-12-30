import json
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import Chart, Song
from app.schemas import ChartOut
from app.services.note_generator import generate_chart, write_chart_json

router = APIRouter(prefix="/charts", tags=["charts"])


@router.post("/generate", response_model=ChartOut)
def generate_for_song(
    song_id: uuid.UUID,
    difficulty: str = "normal",
    style: str = "hybrid",
    lanes: int = 4,
    db: Session = Depends(get_db),
):
    song = db.get(Song, song_id)
    if not song:
        raise HTTPException(404, "Song not found")
    if difficulty not in {"easy", "normal", "hard"}:
        raise HTTPException(400, "difficulty must be one of easy|normal|hard")
    if style not in {"hybrid", "taps_only"}:
        raise HTTPException(400, "style must be hybrid or taps_only")
    if lanes not in {4, 5, 6}:
        raise HTTPException(400, "lanes must be 4, 5, or 6")

    audio_path = Path(settings.storage_dir) / "audio" / song.filename
    if not audio_path.exists():
        raise HTTPException(404, "Audio file missing on disk")

    chart_data = generate_chart(audio_path, difficulty=difficulty, style=style, lanes=lanes)

    chart_id = uuid.uuid4()
    chart_filename = f"{chart_id}.json"
    chart_path = Path(settings.storage_dir) / "charts" / chart_filename
    write_chart_json(chart_data, chart_path)

    chart = Chart(
        id=chart_id,
        song_id=song_id,
        difficulty=difficulty,
        style=style,
        lanes=chart_data["lanes"],
        note_count=chart_data["noteCount"],
        filename=chart_filename,
    )
    db.add(chart)
    db.commit()
    db.refresh(chart)
    return chart


@router.get("/by-song/{song_id}", response_model=list[ChartOut])
def list_charts_for_song(song_id: uuid.UUID, db: Session = Depends(get_db)):
    return (
        db.query(Chart)
        .filter(Chart.song_id == song_id)
        .order_by(Chart.created_at.desc())
        .all()
    )


@router.get("/{chart_id}/data")
def get_chart_data(chart_id: uuid.UUID, db: Session = Depends(get_db)):
    chart = db.get(Chart, chart_id)
    if not chart:
        raise HTTPException(404, "Chart not found")
    chart_path = Path(settings.storage_dir) / "charts" / chart.filename
    if not chart_path.exists():
        raise HTTPException(404, "Chart file missing")
    with open(chart_path) as f:
        return JSONResponse(json.load(f))


@router.get("/{chart_id}/audio")
def get_chart_audio(chart_id: uuid.UUID, db: Session = Depends(get_db)):
    chart = db.get(Chart, chart_id)
    if not chart:
        raise HTTPException(404, "Chart not found")
    song = db.get(Song, chart.song_id)
    if not song:
        raise HTTPException(404, "Song not found")
    audio_path = Path(settings.storage_dir) / "audio" / song.filename
    if not audio_path.exists():
        raise HTTPException(404, "Audio missing")
    return FileResponse(audio_path)
