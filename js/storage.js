import { DEFAULT_CONFIG, TAB_ORDER } from "./config.js";

const SESSIONS_KEY = "junior_ai_sessions_v1";
const SETTINGS_KEY = "junior_ai_settings_v1";
const THEME_KEY = "junior_ai_theme_v1";

/**
 * Persistence service supporting browser localStorage out-of-the-box
 * with an optional non-blocking Firestore REST sync adapter.
 */
export class StorageService {
  constructor() {
    this.settings = this.loadSettings();
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  saveSettings(nextSettings) {
    this.settings = { ...DEFAULT_CONFIG, ...nextSettings };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    return this.settings;
  }

  resetSettings() {
    this.settings = { ...DEFAULT_CONFIG };
    localStorage.removeItem(SETTINGS_KEY);
    return this.settings;
  }

  loadTheme() {
    return localStorage.getItem(THEME_KEY) || "dark";
  }

  saveTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
  }

  createEmptySession(title = "New Workspace") {
    const tabs = {};
    for (const tabId of TAB_ORDER) {
      tabs[tabId] = [];
    }
    return {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      updatedAt: new Date().toISOString(),
      tabs,
    };
  }

  loadSessions() {
    try {
      const raw = localStorage.getItem(SESSIONS_KEY);
      if (!raw) {
        const initial = [this.createEmptySession("Welcome Session")];
        this.saveSessions(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0
        ? parsed
        : [this.createEmptySession("Welcome Session")];
    } catch {
      return [this.createEmptySession("Welcome Session")];
    }
  }

  saveSessions(sessions) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch (err) {
      console.warn("localStorage quota warning:", err);
    }

    // Optional async Firestore sync if user explicitly configured an endpoint
    if (this.settings.firestoreEndpoint) {
      this.syncToFirestore(sessions[0]).catch((err) =>
        console.warn("Optional Firestore sync skipped:", err.message)
      );
    }
  }

  async syncToFirestore(session) {
    if (!session || !this.settings.firestoreEndpoint) return;
    await fetch(this.settings.firestoreEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          sessionId: { stringValue: session.id },
          title: { stringValue: session.title },
          updatedAt: { stringValue: session.updatedAt },
          payload: { stringValue: JSON.stringify(session.tabs) },
        },
      }),
    });
  }
}
