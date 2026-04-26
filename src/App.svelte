<script lang="ts">
  import TimerScene from "./lib/TimerScene.svelte";
  import { previewAlarm } from "./lib/audio";
  import { formatClock, formatHours, phaseLabel } from "./lib/format";
  import { settings, stats, timer, timerActions } from "./lib/timerStore";
  import type { AppSettings, TimerPhase } from "./lib/types";

  let activeScreen: "timer" | "projects" | "stats" | "settings" = "timer";

  $: canStart = $timer.status === "idle" || $timer.status === "paused";

  function updateSettings(mutator: (next: AppSettings) => void) {
    const next = structuredClone($settings);
    mutator(next);
    timerActions.applySettings(next);
  }

  function setPhase(phase: TimerPhase) {
    timerActions.setPhase(phase);
  }
</script>

<main class="app-shell theme-cosmic">
  <TimerScene
    progress={$timer.progress}
    phase={$timer.phase}
    status={$timer.status}
    animationIntensity={$settings.visual.animationIntensity}
    particleIntensity={$settings.visual.particleIntensity}
    reduceMotion={$settings.visual.reduceMotion}
    burstKey={$timer.burstKey}
  />

  <div class="aurora"></div>

  <section class="cockpit">
    <header class="topbar">
      <div>
        <p class="eyebrow">CS Pomodoro</p>
        <h1>Pomodoro Core</h1>
      </div>
      <nav aria-label="Screens">
        <button class:active={activeScreen === "timer"} on:click={() => (activeScreen = "timer")}>Timer</button>
        <button class:active={activeScreen === "projects"} on:click={() => (activeScreen = "projects")}>Projects</button>
        <button class:active={activeScreen === "stats"} on:click={() => (activeScreen = "stats")}>Stats</button>
        <button class:active={activeScreen === "settings"} on:click={() => (activeScreen = "settings")}>Settings</button>
      </nav>
    </header>

    {#if activeScreen === "timer"}
      <section class="timer-layout" aria-label="Main timer">
        <aside class="side-panel left-panel">
          <div class="panel-section">
            <span class="panel-label">Phase</span>
            <div class="phase-grid">
              <button class:active={$timer.phase === "focus"} on:click={() => setPhase("focus")}>Focus</button>
              <button class:active={$timer.phase === "short_break"} on:click={() => setPhase("short_break")}>Short</button>
              <button class:active={$timer.phase === "long_break"} on:click={() => setPhase("long_break")}>Long</button>
            </div>
          </div>

          <div class="panel-section">
            <span class="panel-label">Preset</span>
            <div class="metric-row">
              <span>Focus</span>
              <strong>{$settings.timer.focusMinutes}m</strong>
            </div>
            <div class="metric-row">
              <span>Short Break</span>
              <strong>{$settings.timer.shortBreakMinutes}m</strong>
            </div>
            <div class="metric-row">
              <span>Long Break</span>
              <strong>{$settings.timer.longBreakMinutes}m</strong>
            </div>
          </div>
        </aside>

        <div class="timer-core">
          <div class="phase-pill">{$timer.status === "paused" ? "Paused" : phaseLabel($timer.phase)}</div>
          <div class="timer-readout" aria-live="polite">{formatClock($timer.remainingMs)}</div>
          <div class="progress-track" aria-label="Timer progress">
            <span style={`width: ${Math.round($timer.progress * 100)}%`}></span>
          </div>
          <div class="control-row">
            {#if canStart}
              <button class="primary-control" on:click={timerActions.start}>{$timer.status === "paused" ? "Resume" : "Start"}</button>
            {:else}
              <button class="primary-control" on:click={timerActions.pause}>Pause</button>
            {/if}
            <button on:click={timerActions.reset}>Reset</button>
            <button on:click={timerActions.stop}>Stop</button>
            <button on:click={timerActions.skip}>Skip</button>
          </div>
        </div>

        <aside class="side-panel right-panel">
          <div class="panel-section">
            <span class="panel-label">Project</span>
            <button class="project-select" disabled>Inbox Focus</button>
            <p class="microcopy">Project assignment lands in Stage 2. Sessions are already stored with project-ready records.</p>
          </div>

          <div class="panel-section">
            <span class="panel-label">Today</span>
            <div class="metric-row">
              <span>Focus Time</span>
              <strong>{formatHours($stats.todayFocusMs)}</strong>
            </div>
            <div class="metric-row">
              <span>Completed</span>
              <strong>{$stats.completedPomodoros}</strong>
            </div>
            <div class="metric-row">
              <span>Streak</span>
              <strong>{$stats.currentStreak}d</strong>
            </div>
          </div>
        </aside>
      </section>
    {:else if activeScreen === "projects"}
      <section class="screen-panel">
        <div>
          <p class="eyebrow">Stage 2</p>
          <h2>Projects</h2>
          <p>Create/edit/delete projects, colors, time totals, and completed Pomodoros will use the session records already stored in Stage 1.</p>
        </div>
      </section>
    {:else if activeScreen === "stats"}
      <section class="screen-panel stats-grid">
        <div class="stat-tile">
          <span>Today</span>
          <strong>{formatHours($stats.todayFocusMs)}</strong>
        </div>
        <div class="stat-tile">
          <span>This Week</span>
          <strong>{formatHours($stats.weekFocusMs)}</strong>
        </div>
        <div class="stat-tile">
          <span>This Month</span>
          <strong>{formatHours($stats.monthFocusMs)}</strong>
        </div>
        <div class="stat-tile">
          <span>Skipped</span>
          <strong>{$stats.skipped}</strong>
        </div>
        <div class="stat-tile">
          <span>Interrupted</span>
          <strong>{$stats.interrupted}</strong>
        </div>
        <div class="stat-tile">
          <span>Best Day</span>
          <strong>{$stats.bestFocusDay ? formatHours($stats.bestFocusDay[1]) : "0m"}</strong>
        </div>
      </section>
    {:else}
      <section class="settings-panel">
        <div class="settings-group">
          <h2>Timer</h2>
          <label>
            <span>Focus minutes</span>
            <input type="number" min="1" max="180" value={$settings.timer.focusMinutes} on:input={(event) => updateSettings((next) => (next.timer.focusMinutes = Number(event.currentTarget.value)))} />
          </label>
          <label>
            <span>Short break</span>
            <input type="number" min="1" max="60" value={$settings.timer.shortBreakMinutes} on:input={(event) => updateSettings((next) => (next.timer.shortBreakMinutes = Number(event.currentTarget.value)))} />
          </label>
          <label>
            <span>Long break</span>
            <input type="number" min="1" max="120" value={$settings.timer.longBreakMinutes} on:input={(event) => updateSettings((next) => (next.timer.longBreakMinutes = Number(event.currentTarget.value)))} />
          </label>
          <label>
            <span>Pomodoros before long break</span>
            <input type="number" min="1" max="12" value={$settings.timer.longBreakInterval} on:input={(event) => updateSettings((next) => (next.timer.longBreakInterval = Number(event.currentTarget.value)))} />
          </label>
          <label class="toggle-row">
            <span>Auto-start next phase</span>
            <input type="checkbox" checked={$settings.timer.autoStartNext} on:change={(event) => updateSettings((next) => (next.timer.autoStartNext = event.currentTarget.checked))} />
          </label>
        </div>

        <div class="settings-group">
          <h2>Visuals</h2>
          <label>
            <span>Theme</span>
            <select value={$settings.visual.theme} on:change={(event) => updateSettings((next) => (next.visual.theme = event.currentTarget.value as AppSettings["visual"]["theme"]))}>
              <option value="cosmic">Cosmic</option>
              <option value="light_gold" disabled>Light Gold - Stage 2</option>
            </select>
          </label>
          <label>
            <span>Animation intensity</span>
            <select value={$settings.visual.animationIntensity} on:change={(event) => updateSettings((next) => (next.visual.animationIntensity = event.currentTarget.value as AppSettings["visual"]["animationIntensity"]))}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            <span>Particle intensity</span>
            <select value={$settings.visual.particleIntensity} on:change={(event) => updateSettings((next) => (next.visual.particleIntensity = event.currentTarget.value as AppSettings["visual"]["particleIntensity"]))}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label class="toggle-row">
            <span>Reduce motion</span>
            <input type="checkbox" checked={$settings.visual.reduceMotion} on:change={(event) => updateSettings((next) => (next.visual.reduceMotion = event.currentTarget.checked))} />
          </label>
        </div>

        <div class="settings-group">
          <h2>Audio</h2>
          <label class="toggle-row">
            <span>Alarm enabled</span>
            <input type="checkbox" checked={$settings.audio.enabled} on:change={(event) => updateSettings((next) => (next.audio.enabled = event.currentTarget.checked))} />
          </label>
          <label>
            <span>Volume</span>
            <input type="range" min="0" max="1" step="0.01" value={$settings.audio.volume} on:input={(event) => updateSettings((next) => (next.audio.volume = Number(event.currentTarget.value)))} />
          </label>
          <label class="toggle-row">
            <span>Ticking</span>
            <input type="checkbox" checked={$settings.audio.ticking} on:change={(event) => updateSettings((next) => (next.audio.ticking = event.currentTarget.checked))} />
          </label>
          <div class="control-row compact">
            <button on:click={() => previewAlarm($settings.audio.volume)}>Preview</button>
            <button on:click={timerActions.clearHistory}>Clear History</button>
          </div>
        </div>
      </section>
    {/if}
  </section>
</main>
