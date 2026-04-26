export type TimerPhase = "focus" | "short_break" | "long_break";
export type TimerStatus = "idle" | "running" | "paused";
export type SessionStatus = "completed" | "skipped" | "interrupted";
export type Intensity = "low" | "medium" | "high";
export type ThemeName = "cosmic" | "light_gold";
export type VisualMode = "optimized" | "animated";

export interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartNext: boolean;
}

export interface VisualSettings {
  theme: ThemeName;
  visualMode: VisualMode;
  animationIntensity: Intensity;
  particleIntensity: Intensity;
}

export interface AudioSettings {
  enabled: boolean;
  volume: number;
  ticking: boolean;
}

export interface AppSettings {
  timer: TimerSettings;
  visual: VisualSettings;
  audio: AudioSettings;
}

export interface SessionRecord {
  id: string;
  projectId: string | null;
  startTime: string;
  endTime: string;
  plannedDuration: number;
  actualDuration: number;
  sessionType: TimerPhase;
  status: SessionStatus;
}

export interface TimerSnapshot {
  phase: TimerPhase;
  status: TimerStatus;
  remainingMs: number;
  totalMs: number;
  progress: number;
  completedFocusCount: number;
  currentStartedAt: number | null;
  burstKey: number;
}
