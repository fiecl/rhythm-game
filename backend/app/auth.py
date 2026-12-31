"""
JWT-based authentication helpers.

bcrypt for password hashing; PyJWT for signed access tokens.
Tokens are long-lived (14 days default) since this is a personal app with
no refresh-token flow. Change `jwt_expire_minutes` in config for a shorter
window.
"""
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import User, Song

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: uuid.UUID) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    cred_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token, settings.jwt_secret, algorithms=[settings.jwt_algorithm]
        )
        user_id = payload.get("sub")
        if not user_id:
            raise cred_exc
    except jwt.InvalidTokenError:
        raise cred_exc
    user = db.get(User, uuid.UUID(user_id))
    if not user:
        raise cred_exc
    return user


def require_song_owner(song_id: uuid.UUID, db: Session, current_user: User) -> Song:
    """Load a song and ensure the current user owns it. Raises 404 otherwise."""
    song = db.get(Song, song_id)
    if not song or song.owner_id != current_user.id:
        raise HTTPException(404, "Song not found")
    return song
