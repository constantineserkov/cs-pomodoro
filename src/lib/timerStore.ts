import { derived, get, writable } from "svelte/store";
import { playAlarm, setTicking } from "./audio";
import { defaultSettings, loadSessions, loadSettings, saveSessions, saveSettings } from "./storage";
import type { AppSettings, SessionRecord, TimerPhase, TimerSnapshot } from "./types";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

export const settings = writable<AppSettings>(loadSettings());
export const sessions = writable<SessionRecord[]>(loadSessions());

settings.subscribe((value) => {
  saveSettings(value);
  setTicking(value.audio.ticking, value.audio.volume);
});

sessions.subscribe(saveSessions);

interface InternalTimer {
  phase: TimerPhase;
  status: "idle" | "running" | "paused";
  remainingMs: number;
  endsAt: number | null;
  completedFocusCount: number;
  currentStartedAt: number | null;
  plannedDuration: number;
  burstKey: number;
}

const initialDuration = defaultSettings.timer.focusMinutes * MINUTE;

const internal = writable<InternalTimer>({
  phase: "focus",
  status: "idle",
  remainingMs: initialDuration,
  endsAt: null,
  completedFocusCount: 0,
  currentStartedAt: null,
  plannedDuration: initialDuration,
  burstKey: 0
});

let tickHandle: number | null = null;

export const timer = derived([internal, settings], ([$timer, $settings]): TimerSnapshot => {
  const totalMs = durationForPhase($timer.phase, $settings);
  const planned = $timer.plannedDuration || totalMs;
  const remainingMs = Math.min($timer.remainingMs, planned);
  const progress = planned <= 0 ? 0 : 1 - remainingMs / planned;
  return {
    phase: $timer.phase,
    status: $timer.status,
    remainingMs,
    totalMs: planned,
    progress: clamp(progress, 0, 1),
    completedFocusCount: $timer.completedFocusCount,
    currentStartedAt: $timer.currentStartedAt,
    burstKey: $timer.burstKey
  };
});

export const stats = derived(sessions, ($sessions) => {
  const now = new Date();
  const todayKey = dateKey(now);
  const monthKey = todayKey.slice(0, 7);
  const weekStart = startOfWeek(now).getTime();
  const completedFocus = $sessions.filter((session) => session.sessionType === "focus" && session.status === "completed");
  const todayFocus = completedFocus.filter((session) => dateKey(new Date(session.endTime)) === todayKey);
  const weekFocus = completedFocus.filter((session) => new Date(session.endTime).getTime() >= weekStart);
  const monthFocus = completedFocus.filter((session) => dateKey(new Date(session.endTime)).startsWith(monthKey));
  const skipped = $sessions.filter((session) => session.status === "skipped").length;
  const interrupted = $sessions.filter((session) => session.status === "interrupted").length;
  const bestFocusDay = bestDay(completedFocus);

  return {
    completedPomodoros: completedFocus.length,
    todayFocusMs: sumActual(todayFocus),
    weekFocusMs: sumActual(weekFocus),
    monthFocusMs: sumActual(monthFocus),
    skipped,
    interrupted,
    currentStreak: currentStreak(completedFocus),
    bestFocusDay
  };
});

export const timerActions = {
  start() {
    const current = get(internal);
    if (current.status === "running") return;
    const plannedDuration = current.status === "paused" ? current.plannedDuration : durationForPhase(current.phase, get(settings));
    const remainingMs = current.status === "paused" ? current.remainingMs : plannedDuration;
    internal.set({
      ...current,
      status: "running",
      remainingMs,
      plannedDuration,
      endsAt: Date.now() + remainingMs,
      currentStartedAt: current.currentStartedAt ?? Date.now()
    });
    ensureTicking();
  },
  pause() {
    const current = get(internal);
    if (current.status !== "running" || !current.endsAt) return;
    internal.set({
      ...current,
      status: "paused",
      remainingMs: Math.max(0, current.endsAt - Date.now()),
      endsAt: null
    });
  },
  reset() {
    const current = get(internal);
    const duration = durationForPhase(current.phase, get(settings));
    internal.set({
      ...current,
      status: "idle",
      remainingMs: duration,
      plannedDuration: duration,
      endsAt: null,
      currentStartedAt: null
    });
  },
  stop() {
    const current = get(internal);
    if (current.currentStartedAt) recordSession("interrupted", current);
    const duration = durationForPhase(current.phase, get(settings));
    internal.set({
      ...current,
      status: "idle",
      remainingMs: duration,
      plannedDuration: duration,
      endsAt: null,
      currentStartedAt: null
    });
  },
  skip() {
    const current = get(internal);
    if (current.currentStartedAt) recordSession("skipped", current);
    transitionToNext(current, false);
  },
  setPhase(phase: TimerPhase) {
    const duration = durationForPhase(phase, get(settings));
    internal.update((current) => ({
      ...current,
      phase,
      status: "idle",
      remainingMs: duration,
      plannedDuration: duration,
      endsAt: null,
      currentStartedAt: null
    }));
  },
  applySettings(next: AppSettings) {
    settings.set(next);
    const current = get(internal);
    if (current.status === "idle") {
      const duration = durationForPhase(current.phase, next);
      internal.set({ ...current, remainingMs: duration, plannedDuration: duration });
    }
  },
  clearHistory() {
    sessions.set([]);
  }
};

function ensureTicking() {
  if (tickHandle) return;
  tickHandle = window.setInterval(() => {
    const current = get(internal);
    if (current.status !== "running" || !current.endsAt) return;
    const remainingMs = Math.max(0, current.endsAt - Date.now());
    if (remainingMs <= 0) {
      completeSession(current);
      return;
    }
    internal.update((value) => ({ ...value, remainingMs }));
  }, 250);
}

function completeSession(current: InternalTimer) {
  recordSession("completed", current);
  const appSettings = get(settings);
  if (appSettings.audio.enabled) playAlarm(current.phase, appSettings.audio.volume);
  transitionToNext({ ...current, burstKey: current.burstKey + 1 }, appSettings.timer.autoStartNext);
}

function transitionToNext(current: InternalTimer, autoStart: boolean) {
  const nextPhase = nextPhaseAfter(current);
  const duration = durationForPhase(nextPhase, get(settings));
  const nextFocusCount = current.phase === "focus" && current.remainingMs <= SECOND ? current.completedFocusCount + 1 : current.completedFocusCount;
  const next: InternalTimer = {
    phase: nextPhase,
    status: autoStart ? "running" : "idle",
    remainingMs: duration,
    plannedDuration: duration,
    endsAt: autoStart ? Date.now() + duration : null,
    completedFocusCount: nextFocusCount,
    currentStartedAt: autoStart ? Date.now() : null,
    burstKey: current.burstKey + 1
  };
  internal.set(next);
}

function nextPhaseAfter(current: InternalTimer): TimerPhase {
  if (current.phase !== "focus") return "focus";
  const interval = Math.max(1, get(settings).timer.longBreakInterval);
  return (current.completedFocusCount + 1) % interval === 0 ? "long_break" : "short_break";
}

function recordSession(status: "completed" | "skipped" | "interrupted", current: InternalTimer) {
  const start = current.currentStartedAt ?? Date.now();
  const end = Date.now();
  const actualDuration = Math.max(0, current.plannedDuration - Math.max(0, current.endsAt ? current.endsAt - end : current.remainingMs));
  const record: SessionRecord = {
    id: crypto.randomUUID(),
    projectId: null,
    startTime: new Date(start).toISOString(),
    endTime: new Date(end).toISOString(),
    plannedDuration: current.plannedDuration,
    actualDuration,
    sessionType: current.phase,
    status
  };
  sessions.update((value) => [...value, record]);
}

export function durationForPhase(phase: TimerPhase, appSettings: AppSettings) {
  const minutes =
    phase === "focus"
      ? appSettings.timer.focusMinutes
      : phase === "short_break"
        ? appSettings.timer.shortBreakMinutes
        : appSettings.timer.longBreakMinutes;
  return Math.max(1, minutes) * MINUTE;
}

function sumActual(records: SessionRecord[]) {
  return records.reduce((total, record) => total + record.actualDuration, 0);
}

function bestDay(records: SessionRecord[]) {
  const dayTotals = new Map<string, number>();
  records.forEach((record) => {
    const key = dateKey(new Date(record.endTime));
    dayTotals.set(key, (dayTotals.get(key) ?? 0) + record.actualDuration);
  });
  return [...dayTotals.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
}

function currentStreak(records: SessionRecord[]) {
  const activeDays = new Set(records.map((record) => dateKey(new Date(record.endTime))));
  let streak = 0;
  const cursor = new Date();
  while (activeDays.has(dateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function startOfWeek(date: Date) {
  const copy = new Date(date);
  const day = copy.getDay() || 7;
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - day + 1);
  return copy;
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
