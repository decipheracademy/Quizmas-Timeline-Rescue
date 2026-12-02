// Timeline Rescue settings. Change these without touching the game code.
window.TR_CONFIG = {
  // The same Google Apps Script link used by the other Quizmas games.
  SHEETS_URL: "https://script.google.com/macros/s/AKfycbzxAbynK-IJnqTZnjvMTBGATtzqUDDBsUL1kxRjUNJGn_zTyS02vBRsnm8DaHUpS7DC/exec",
  GAME_ID: "timeline-rescue",
  GAME_NAME: "Timeline Rescue: Fix the Edit",
  // Stage times and difficulty for each class are set in js/bands.js.
  LOADER_MIN_MS: 2400,
};
// Shared modules (score saving, dashboard) read the settings from this name.
window.DR_CONFIG = window.TR_CONFIG;
