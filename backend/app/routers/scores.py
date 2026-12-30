import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Chart, Score
from app.schemas import ScoreIn, ScoreOut

router = APIRouter(prefix="/scores", tags=["scores"])


@router.post("", response_model=ScoreOut)
def submit_score(payload: ScoreIn, db: Session = Depends(get_db)):
    chart = db.get(Chart, payload.chart_id)
    if not chart:
        raise HTTPException(404, "Chart not found")
    score = Score(**payload.model_dump())
    db.add(score)
    db.commit()
    db.refresh(score)
    return score


@router.get("/by-chart/{chart_id}", response_model=list[ScoreOut])
def scores_for_chart(chart_id: uuid.UUID, db: Session = Depends(get_db)):
    return (
        db.query(Score)
        .filter(Score.chart_id == chart_id)
        .order_by(Score.score.desc())
        .limit(50)
        .all()
    )
