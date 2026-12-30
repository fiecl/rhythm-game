export type NoteType = 'tap' | 'hold';

export interface Note {
  t: number;              // ms from song start when the note must be hit
  lane: number;           // 0 .. lanes-1
  type: NoteType;
  durationMs?: number;    // only for holds
}

export interface Chart {
  version: number;
  bpm: number;
  offsetMs: number;
  lanes: number;
  difficulty: string;
  style: string;
  durationMs: number;
  noteCount: number;
  notes: Note[];
}

export interface Song {
  id: string;
  title: string;
  artist: string | null;
  filename: string;
  duration_s: number | null;
  bpm: number | null;
  created_at: string;
}

export interface ChartMeta {
  id: string;
  song_id: string;
  difficulty: string;
  style: string;
  lanes: number;
  note_count: number;
  filename: string;
  created_at: string;
}
