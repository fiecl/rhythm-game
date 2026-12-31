from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.models import Chart, Score, Song, User
from app.schemas import BestScore, UserOut, UserProfile

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me/profile", response_model=UserProfile)
def my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    songs_count = db.query(Song).filter(Song.owner_id == current_user.id).count()

    # Aggregate totals across all of this user's scores.
    agg = (
        db.query(
            func.count(Score.id),
            func.coalesce(func.sum(Score.score), 0),
            func.coalesce(func.sum(Score.perfect), 0),
            func.coalesce(func.sum(Score.good), 0),
            func.coalesce(func.sum(Score.miss), 0),
        )
        .filter(Score.user_id == current_user.id)
        .one()
    )
    total_plays, total_score, perfect_count, good_count, miss_count = (
        int(agg[0] or 0),
        int(agg[1] or 0),
        int(agg[2] or 0),
        int(agg[3] or 0),
        int(agg[4] or 0),
    )

    # Best score per chart for this user.
    best_rows = (
        db.query(
            Score.chart_id,
            func.max(Score.score).label("best_score"),
            func.count(Score.id).label("play_count"),
            func.max(Score.created_at).label("last_played"),
        )
        .filter(Score.user_id == current_user.id)
        .group_by(Score.chart_id)
        .all()
    )

    best_scores: list[BestScore] = []
    for row in best_rows:
        best = (
            db.query(Score)
            .filter(
                Score.user_id == current_user.id,
                Score.chart_id == row.chart_id,
                Score.score == row.best_score,
            )
            .order_by(Score.created_at.desc())
            .first()
        )
        chart = db.get(Chart, row.chart_id)
        if not best or not chart:
            continue
        song = db.get(Song, chart.song_id)
        if not song:
            continue
        best_scores.append(
            BestScore(
                chart_id=row.chart_id,
                song_id=song.id,
                song_title=song.title,
                difficulty=chart.difficulty,
                style=chart.style,
                lanes=chart.lanes,
                best_score=int(row.best_score),
                max_combo=best.max_combo,
                perfect=best.perfect,
                good=best.good,
                miss=best.miss,
                play_count=int(row.play_count),
                last_played=row.last_played,
            )
        )
    best_scores.sort(key=lambda b: b.best_score, reverse=True)

    return UserProfile(
        user=UserOut.model_validate(current_user),
        songs_count=songs_count,
        total_plays=total_plays,
        total_score=total_score,
        perfect_count=perfect_count,
        good_count=good_count,
        miss_count=miss_count,
        best_scores=best_scores,
    )
