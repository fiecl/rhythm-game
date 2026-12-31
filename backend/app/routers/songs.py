import uuid
from pathlib import Path

import librosa
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_song_owner
from app.config import settings
from app.db import get_db
from app.models import Song, User
from app.schemas import SongOut

router = APIRouter(prefix="/songs", tags=["songs"])


@router.get("", response_model=list[SongOut])
def list_songs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Song)
        .filter(Song.owner_id == current_user.id)
        .order_by(Song.created_at.desc())
        .all()
    )


@router.post("", response_model=SongOut)
async def upload_song(
    title: str = Form(...),
    artist: str | None = Form(None),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith((".mp3", ".wav", ".ogg", ".flac")):
        raise HTTPException(400, "Unsupported audio format")

    song_id = uuid.uuid4()
    ext = Path(file.filename).suffix.lower()
    stored_name = f"{song_id}{ext}"
    audio_path = Path(settings.storage_dir) / "audio" / stored_name
    audio_path.parent.mkdir(parents=True, exist_ok=True)

    with open(audio_path, "wb") as f:
        f.write(await file.read())

    duration = None
    bpm = None
    try:
        y, sr = librosa.load(str(audio_path), sr=22050, mono=True)
        duration = float(len(y) / sr)
        tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
        bpm = float(tempo) if hasattr(tempo, "__float__") else float(tempo[0])
    except Exception:
        pass

    song = Song(
        id=song_id,
        title=title,
        artist=artist,
        filename=stored_name,
        duration_s=duration,
        bpm=bpm,
        owner_id=current_user.id,
    )
    db.add(song)
    db.commit()
    db.refresh(song)
    return song


@router.get("/{song_id}", response_model=SongOut)
def get_song(
    song_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return require_song_owner(song_id, db, current_user)
