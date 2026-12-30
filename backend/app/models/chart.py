import uuid
from datetime import datetime
from sqlalchemy import String, DateTime, Integer, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Chart(Base):
    __tablename__ = "charts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    song_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"))
    difficulty: Mapped[str] = mapped_column(String(32), default="normal")  # easy, normal, hard
    style: Mapped[str] = mapped_column(String(32), default="hybrid")  # hybrid, taps_only
    lanes: Mapped[int] = mapped_column(Integer, default=4)
    note_count: Mapped[int] = mapped_column(Integer, default=0)
    filename: Mapped[str] = mapped_column(String(255))  # file in storage/charts
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
