"""
Note generation from audio.

Pipeline:
  1. Load audio at a fixed sample rate.
  2. Estimate global tempo and beat frames.
  3. Detect onsets (musically salient moments).
  4. Quantize each onset to the nearest 1/8-beat subdivision.
  5. For each onset, decide its lane by which frequency band carries the
     most energy at that instant (bass -> lane 0, low-mid -> 1, high-mid -> 2,
     treble -> 3).
  6. Promote sustained onsets to hold notes when band energy stays high
     for longer than the min-hold threshold.

The result is written as the v1 chart JSON the Angular engine reads.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Literal

import librosa
import numpy as np

SR = 22050
DEFAULT_LANES = 4
HOP_LENGTH = 512
MIN_HOLD_MS = 180            # anything shorter stays a tap
MAX_HOLD_MS = 2000           # absolute cap so holds don't eat whole songs
MERGE_WINDOW_MS = 60         # collapse very close onsets in the same lane
SUBDIVISIONS_PER_BEAT = 2    # 1/8 note quantize


@dataclass
class Note:
    t: int                              # time in ms from song start
    lane: int                           # 0 .. LANES-1
    type: Literal["tap", "hold"] = "tap"
    durationMs: int = 0                 # only meaningful for holds




def _band_edges(sr: int, n_lanes: int) -> np.ndarray:
    """
    Geometrically spaced frequency band edges from ~60 Hz to Nyquist.
    Produces (n_lanes + 1) edges -> n_lanes bands.
    The lowest edge is forced to 0 so sub-60Hz energy still lands in lane 0.
    """
    edges = np.geomspace(60.0, sr / 2.0, n_lanes + 1)
    edges[0] = 0.0
    return edges

def _band_energies(y: np.ndarray, sr: int, times: np.ndarray, n_lanes: int) -> np.ndarray:
    """
    Return an (n_lanes, n_frames) energy matrix at the given onset frame times,
    using geometrically spaced frequency bands.
    """
    S = np.abs(librosa.stft(y, hop_length=HOP_LENGTH))
    freqs = librosa.fft_frequencies(sr=sr)

    edges = _band_edges(sr, n_lanes)
    bands = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (freqs >= lo) & (freqs < hi)
        bands.append(S[mask].sum(axis=0))
    band_matrix = np.stack(bands)  # (n_lanes, n_frames)

    onset_frames = librosa.time_to_frames(times, sr=sr, hop_length=HOP_LENGTH)
    onset_frames = np.clip(onset_frames, 0, band_matrix.shape[1] - 1)
    return band_matrix[:, onset_frames]


def _quantize_to_grid(onset_times: np.ndarray, beats: np.ndarray) -> np.ndarray:
    """Quantize each onset to the nearest 1/8 beat subdivision."""
    if len(beats) < 2:
        return onset_times
    subdivisions = []
    for a, b in zip(beats[:-1], beats[1:]):
        step = (b - a) / SUBDIVISIONS_PER_BEAT
        for k in range(SUBDIVISIONS_PER_BEAT):
            subdivisions.append(a + k * step)
    subdivisions.append(beats[-1])
    grid = np.array(subdivisions)

    quantized = []
    for t in onset_times:
        idx = int(np.argmin(np.abs(grid - t)))
        quantized.append(grid[idx])
    return np.array(quantized)




MIN_SAME_LANE_GAP_MS = 80  # one-finger tap limit on the same lane


def _assign_lanes_by_centroid(
    y: np.ndarray,
    sr: int,
    onset_times: np.ndarray,
    n_lanes: int,
) -> np.ndarray:
    """
    Pick a lane for each onset by WHERE its spectral centroid sits in the
    song's own centroid distribution (quantile bucketing). This guarantees
    roughly equal notes per lane whatever the song's overall timbre, while
    still being musically meaningful: bass-weighted hits go to lower lanes,
    treble-weighted hits to higher lanes.

    After bucketing, two post-passes fix lane-stuck patterns:
      (1) break any run of 3+ consecutive same-lane notes, and
      (2) move same-lane notes that are too close in time (< 80 ms apart).
    """
    if len(onset_times) == 0:
        return np.array([], dtype=int)

    # Spectral centroid per STFT frame, then the centroid at each onset
    centroid = librosa.feature.spectral_centroid(
        y=y, sr=sr, hop_length=HOP_LENGTH
    )[0]
    onset_frames = librosa.time_to_frames(onset_times, sr=sr, hop_length=HOP_LENGTH)
    onset_frames = np.clip(onset_frames, 0, len(centroid) - 1)
    onset_centroids = centroid[onset_frames]

    # Quantile thresholds -> n_lanes equal-size buckets
    if n_lanes > 1:
        qs = np.linspace(0, 1, n_lanes + 1)[1:-1]
        thresholds = np.quantile(onset_centroids, qs)
    else:
        thresholds = np.array([])

    assignments = np.searchsorted(thresholds, onset_centroids, side="right")
    assignments = np.clip(assignments, 0, n_lanes - 1).astype(int)

    # Post-pass: break 3-in-a-row and rapid-fire same-lane
    for i in range(1, len(assignments)):
        current = int(assignments[i])
        prev = int(assignments[i - 1])

        needs_move = False
        if current == prev:
            gap_ms = (onset_times[i] - onset_times[i - 1]) * 1000
            if gap_ms < MIN_SAME_LANE_GAP_MS:
                needs_move = True
        if i >= 2 and current == prev == int(assignments[i - 2]):
            needs_move = True

        if needs_move:
            # Prefer adjacent lane, fall back to 2 away, avoiding `prev`
            for candidate in (current + 1, current - 1, current + 2, current - 2):
                if 0 <= candidate < n_lanes and candidate != prev:
                    assignments[i] = candidate
                    break

    return assignments

def _detect_holds(
    onset_times: np.ndarray,
    lanes: np.ndarray,
    y: np.ndarray,
    sr: int,
    n_lanes: int,
) -> list[Note]:
    """
    For each onset, look ahead in the same frequency band and promote the
    note to a hold if the band's envelope stays above half its onset value
    for at least MIN_HOLD_MS.
    """
    S = np.abs(librosa.stft(y, hop_length=HOP_LENGTH))
    freqs = librosa.fft_frequencies(sr=sr)
    edges = _band_edges(sr, n_lanes)

    envelopes = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (freqs >= lo) & (freqs < hi)
        envelopes.append(S[mask].sum(axis=0))

    frame_times = librosa.frames_to_time(
        np.arange(envelopes[0].shape[0]), sr=sr, hop_length=HOP_LENGTH
    )

    notes: list[Note] = []
    for t, lane in zip(onset_times, lanes):
        env = envelopes[lane]
        start_idx = int(np.searchsorted(frame_times, t))
        if start_idx >= len(env):
            notes.append(Note(t=int(round(t * 1000)), lane=int(lane)))
            continue

        start_energy = env[start_idx]
        threshold = start_energy * 0.5
        end_idx = start_idx
        while end_idx < len(env) and env[end_idx] >= threshold:
            end_idx += 1

        duration_s = frame_times[min(end_idx, len(frame_times) - 1)] - t
        duration_ms = int(round(duration_s * 1000))
        duration_ms = min(duration_ms, MAX_HOLD_MS)  # hard cap

        if duration_ms >= MIN_HOLD_MS:
            notes.append(
                Note(
                    t=int(round(t * 1000)),
                    lane=int(lane),
                    type="hold",
                    durationMs=duration_ms,
                )
            )
        else:
            notes.append(Note(t=int(round(t * 1000)), lane=int(lane)))
    return notes




def _trim_holds_to_next_onset(notes: list[Note]) -> list[Note]:
    """
    Trim every hold so that it ends at least MIN_HOLD_GAP_MS before the next
    note (tap or hold) on the SAME lane. If trimming leaves a hold too short
    (< MIN_HOLD_MS), demote it to a tap. This replaces the older
    "suppress-under-holds" step: instead of silently deleting valid notes
    that fell inside an overgrown hold, we shrink the hold and keep both.
    """
    MIN_HOLD_GAP_MS = 60
    notes.sort(key=lambda n: n.t)
    for i, n in enumerate(notes):
        if n.type != "hold":
            continue
        for j in range(i + 1, len(notes)):
            if notes[j].lane == n.lane:
                max_dur = notes[j].t - n.t - MIN_HOLD_GAP_MS
                if (n.durationMs or 0) > max_dur:
                    n.durationMs = max(0, int(max_dur))
                break
        if (n.durationMs or 0) < MIN_HOLD_MS:
            n.type = "tap"
            n.durationMs = 0
    return notes

def _merge_close_notes(notes: list[Note]) -> list[Note]:
    """Drop notes too close to a previous same-lane note."""
    notes.sort(key=lambda n: n.t)
    kept: list[Note] = []
    last_in_lane: dict[int, Note] = {}
    for n in notes:
        prev = last_in_lane.get(n.lane)
        if prev is None or (n.t - prev.t) >= MERGE_WINDOW_MS:
            kept.append(n)
            last_in_lane[n.lane] = n
    return kept


def generate_chart(audio_path: str | Path, difficulty: str = "normal", style: str = "hybrid", lanes: int = DEFAULT_LANES) -> dict:
    """
    Analyze an audio file and return a chart dict ready to be written as JSON.

    Difficulty currently affects onset sensitivity:
      easy   -> delta=0.15 (fewer notes)
      normal -> delta=0.07
      hard   -> delta=0.03 (more notes)
    """
    if lanes < 2 or lanes > 8:
        raise ValueError("lanes must be between 2 and 8")

    delta_by_difficulty = {
        "easy": 0.15,
        "normal": 0.07,
        "hard": 0.03,
        "expert": 0.015,
        "master": 0.007,
    }
    delta = delta_by_difficulty.get(difficulty, 0.07)

    y, sr = librosa.load(str(audio_path), sr=SR, mono=True)

    tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr, hop_length=HOP_LENGTH)
    beats = librosa.frames_to_time(beat_frames, sr=sr, hop_length=HOP_LENGTH)

    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP_LENGTH)
    onset_frames = librosa.onset.onset_detect(
        onset_envelope=onset_env,
        sr=sr,
        hop_length=HOP_LENGTH,
        delta=delta,
        backtrack=True,
    )
    onset_times = librosa.frames_to_time(onset_frames, sr=sr, hop_length=HOP_LENGTH)

    if len(beats) >= 2:
        onset_times = _quantize_to_grid(onset_times, beats)

    # Assign lanes by spectral-centroid quantile (equal distribution + variety)
    assignments = _assign_lanes_by_centroid(y, sr, onset_times, lanes)

    notes = _detect_holds(onset_times, assignments, y, sr, lanes)
    if style == "taps_only":
        for n in notes:
            n.type = "tap"
            n.durationMs = 0
    notes = _trim_holds_to_next_onset(notes)
    notes = _merge_close_notes(notes)

    duration_s = float(len(y) / sr)
    tempo_val = float(tempo) if np.isscalar(tempo) else float(tempo[0])

    return {
        "version": 1,
        "bpm": round(tempo_val, 2),
        "offsetMs": 0,
        "lanes": lanes,
        "difficulty": difficulty,
        "style": style,
        "durationMs": int(round(duration_s * 1000)),
        "noteCount": len(notes),
        "notes": [asdict(n) for n in notes],
    }


def write_chart_json(chart: dict, out_path: str | Path) -> None:
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w") as f:
        json.dump(chart, f)
