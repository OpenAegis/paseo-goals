import type { GoalSettings } from "../shared/settings";

/**
 * Module-level snapshot of the plugin settings for non-hook consumers (the
 * slash-command `onSubmit` and the timeline transformer, both synchronous).
 * Every component using `useSettings` calls `syncSettingsCache` during render;
 * footer/pill items are mounted for visible agents before any `/goal` submit
 * can happen, and saves notify connected clients, so the snapshot is fresh in
 * practice. Defaults match the schema when nothing has rendered yet.
 */
let current: GoalSettings = {
  instructionsDisplay: "chip",
  statusPosition: "pill",
  hideGoalPrefix: true,
  sentIndicatorStyle: "caption",
  language: "auto",
  counterStyle: "fraction",
  showStatusText: true,
  objectiveLength: "short",
  buttonLabels: false,
  defaultMaxNudges: 0,
};

export function syncSettingsCache(values: GoalSettings): void {
  current = values;
}

export function settingsSnapshot(): GoalSettings {
  return current;
}
