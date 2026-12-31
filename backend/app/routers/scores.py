import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.models import Chart, Score, Song, User
from app.schemas import ScoreIn, ScoreOut

router = APIRouter(prefix="/scores", tags=["scores"])


@router.post("", response_model=ScoreOut)
def submit_score(
    payload: ScoreIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    chart = db.get(Chart, payload.chart_id)
    if not chart:
        raise HTTPException(404, "Chart not found")
    song = db.get(Song, chart.song_id)
    if not song or song.owner_id != current_user.id:
        raise HTTPException(404, "Chart not found")

    score = Score(
        chart_id=payload.chart_id,
        user_id=current_user.id,
        player=current_user.username,
        score=payload.score,
        max_combo=payload.max_combo,
        perfect=payload.perfect,
        good=payload.good,
        miss=payload.miss,
    )
    db.add(score)
    db.commit()
    db.refresh(score)
    return score


@router.get("/by-chart/{chart_id}", response_model=list[ScoreOut])
def scores_for_chart(
    chart_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    chart = db.get(Chart, chart_id)
    if not chart:
        raise HTTPException(404, "Chart not found")
    song = db.get(Song, chart.song_id)
    if not song or song.owner_id != current_user.id:
        raise HTTPException(404, "Chart not found")

    return (
        db.query(Score)
        .filter(Score.chart_id == chart_id, Score.user_id == current_user.id)
        .order_by(Score.score.desc())
        .limit(50)
        .all()
    )
