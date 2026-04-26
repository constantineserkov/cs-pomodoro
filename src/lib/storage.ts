import type { AppSettings, SessionRecord } from "./types";

const SETTINGS_KEY = "focus-cockpit.settings.v1";
const SESSIONS_KEY = "focus-cockpit.sessions.v1";

export const defaultSettings: AppSettings = {
  timer: {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    autoStartNext: false
  },
  visual: {
    theme: "cosmic",
    visualMode: "animated",
    animationIntensity: "medium",
    particleIntensity: "medium"
  },
  audio: {
    enabled: true,
    volume: 0.55,
    ticking: false
  }
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return structuredClone(defaultSettings);
    return mergeSettings(defaultSettings, JSON.parse(raw));
  } catch {
    return structuredClone(defaultSettings);
  }
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: SessionRecord[]) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(-1500)));
}

function mergeSettings(base: AppSettings, incoming: Partial<AppSettings>): AppSettings {
  return {
    timer: { ...base.timer, ...incoming.timer },
    visual: { ...base.visual, ...incoming.visual },
    audio: { ...base.audio, ...incoming.audio }
  };
}
