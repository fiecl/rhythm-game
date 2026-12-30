# Rhythm Game

A web-based rhythm game inspired by Project Sekai, with tap and long-hold notes.
Users upload MP3 files and the backend auto-generates playable note charts
from the audio.

## Stack
- **Frontend:** Angular 19, Canvas + Web Audio API game engine
- **Backend:** Python 3.12 + FastAPI, librosa for audio analysis
- **Database:** PostgreSQL 16
- **Orchestration:** Docker Compose

## Quick start
```bash
cp .env.example .env
docker compose up --build
```
- Frontend: http://localhost:4200
- Backend API: http://localhost:8000
- Postgres: localhost:5432

## Note generation pipeline
1. Decode audio with librosa
2. Detect tempo & beat grid (`librosa.beat.beat_track`)
3. Detect onsets (`librosa.onset.onset_detect`)
4. Quantize onset times to the nearest 1/8 beat
5. Split energy into low/mid/high bands and assign each onset to a lane
   based on dominant band
6. Merge consecutive onsets in the same lane into long (hold) notes when
   sustained energy stays high
7. Emit a chart JSON that the game engine consumes

## Chart format (v1)
```json
{
  "songId": "uuid",
  "bpm": 174.0,
  "offsetMs": 12,
  "lanes": 4,
  "notes": [
    { "t": 1234, "lane": 0, "type": "tap" },
    { "t": 1500, "lane": 2, "type": "hold", "durationMs": 480 }
  ]
}
```

## Project layout
```
rhythm-game/
├── frontend/     Angular app (game engine, UI)
├── backend/      FastAPI app (upload, analysis, API)
├── database/     init.sql for Postgres
├── storage/      uploaded audio + generated charts (git-ignored)
└── docker-compose.yml
```
