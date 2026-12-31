import { MODEL_TABS, TAB_ORDER } from "./config.js";
import { StorageService } from "./storage.js";
import { ApiClient } from "./api.js";

const storage = new StorageService();
const api = new ApiClient(() => storage.settings);

// Application State
let sessions = storage.loadSessions();
let activeSessionId = sessions[0].id;
let activeTabId = "junior";
let isGenerating = false;

// DOM References
const els = {
  sidebar: document.getElementById("sidebar"),
  openSidebarBtn: document.getElementById("openSidebarBtn"),
  closeSidebarBtn: document.getElementById("closeSidebarBtn"),
  newChatBtn: document.getElementById("newChatBtn"),
  sessionList: document.getElementById("sessionList"),
  chainPromptBtn: document.getElementById("chainPromptBtn"),
  storageBadge: document.getElementById("storageBadge"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  exportChatBtn: document.getElementById("exportChatBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  tabButtons: Array.from(document.querySelectorAll(".tab-btn")),
  activeModelPill: document.getElementById("activeModelPill"),
  clearTabBtn: document.getElementById("clearTabBtn"),
  chatViewport: document.getElementById("chatViewport"),
  chatMessages: document.getElementById("chatMessages"),
  composerForm: document.getElementById("composerForm"),
  promptInput: document.getElementById("promptInput"),
  sendBtn: document.getElementById("sendBtn"),
  statusMessage: document.getElementById("statusMessage"),
  settingsModal: document.getElementById("settingsModal"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  workerUrlInput: document.getElementById("workerUrlInput"),
  firestoreUrlInput: document.getElementById("firestoreUrlInput"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  resetSettingsBtn: document.getElementById("resetSettingsBtn"),
};

function getActiveSession() {
  return sessions.find((s) => s.id === activeSessionId) || sessions[0];
}

function getActiveMessages() {
  const session = getActiveSession();
  if (!session.tabs[activeTabId]) {
    session.tabs[activeTabId] = [];
  }
  return session.tabs[activeTabId];
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  els.themeToggleBtn.textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
  storage.saveTheme(theme);
}

function applyAccent(tabId) {
  const tab = MODEL_TABS[tabId];
  document.documentElement.style.setProperty("--active-accent", tab.accentVar);
  document.documentElement.style.setProperty("--active-accent-soft", tab.accentSoftVar);
  els.activeModelPill.textContent = tab.model;
  els.promptInput.placeholder = `Ask ${tab.label} anything... (Enter to generate, Shift+Enter for new line)`;
}

function updateStorageBadge() {
  els.storageBadge.textContent = storage.settings.firestoreEndpoint
    ? "Storage: Local + Firestore"
    : "Storage: localStorage";
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMessageHtml(raw) {
  const escaped = escapeHtml(raw);
  // Render fenced code blocks safely
  const withBlocks = escaped.replace(/```(?:\w+)?\n([\s\S]*?)```/g, (_, code) => {
    return `<pre><code>${code.trim()}</code></pre>`;
  });
  // Render inline code and bold text
  return withBlocks
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function renderSessions() {
  els.sessionList.innerHTML = "";
  sessions.forEach((session) => {
    const li = document.createElement("li");
    li.className = `session-item${session.id === activeSessionId ? " active" : ""}`;

    const titleSpan = document.createElement("span");
    titleSpan.className = "session-title";
    titleSpan.textContent = session.title;
    li.appendChild(titleSpan);

    if (sessions.length > 1) {
      const delBtn = document.createElement("button");
      delBtn.className = "session-delete";
      delBtn.title = "Delete session";
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteSession(session.id);
      });
      li.appendChild(delBtn);
    }

    li.addEventListener("click", () => {
      activeSessionId = session.id;
      renderAll();
      els.sidebar.classList.remove("open");
    });

    els.sessionList.appendChild(li);
  });
}

function renderMessages() {
  const messages = getActiveMessages();
  const tab = MODEL_TABS[activeTabId];
  els.chatMessages.innerHTML = "";

  if (messages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = `
      <h2>${escapeHtml(tab.label)}</h2>
      <p>Start a conversation below or switch models anytime with <kbd>Ctrl</kbd> + <kbd>&larr;</kbd> / <kbd>&rarr;</kbd>.</p>
    `;
    els.chatMessages.appendChild(empty);
    return;
  }

  messages.forEach((msg) => {
    const card = document.createElement("article");
    card.className = `message-card role-${msg.role}`;

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent =
      msg.role === "user" ? "You" : msg.role === "error" ? "System Error" : tab.label;

    const rightMeta = document.createElement("div");
    const timeLabel = document.createElement("span");
    timeLabel.textContent = msg.time || "";
    rightMeta.appendChild(timeLabel);

    if (msg.role === "assistant") {
      const copyBtn = document.createElement("button");
      copyBtn.className = "copy-btn";
      copyBtn.textContent = "Copy";
      copyBtn.style.marginLeft = "8px";
      copyBtn.addEventListener("click", async () => {
        await navigator.clipboard.writeText(msg.content);
        copyBtn.textContent = "Copied";
        setTimeout(() => (copyBtn.textContent = "Copy"), 1400);
      });
      rightMeta.appendChild(copyBtn);
    }

    meta.append(author, rightMeta);

    const body = document.createElement("div");
    body.className = "message-body";
    body.innerHTML = formatMessageHtml(msg.content);

    card.append(meta, body);
    els.chatMessages.appendChild(card);
  });

  if (isGenerating) {
    const loadingCard = document.createElement("article");
    loadingCard.className = "message-card role-assistant";
    loadingCard.innerHTML = `
      <div class="message-meta"><span class="message-author">${escapeHtml(tab.label)}</span></div>
      <div class="loading-dots" aria-label="Generating response"><span></span><span></span><span></span></div>
    `;
    els.chatMessages.appendChild(loadingCard);
  }

  els.chatViewport.scrollTop = els.chatViewport.scrollHeight;
}

function renderTabs() {
  els.tabButtons.forEach((btn) => {
    const isActive = btn.dataset.tab === activeTabId;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  applyAccent(activeTabId);
}

function renderAll() {
  renderTabs();
  renderSessions();
  renderMessages();
  updateStorageBadge();
}

function switchTab(nextTabId) {
  if (!MODEL_TABS[nextTabId]) return;
  activeTabId = nextTabId;
  renderTabs();
  renderMessages();
  els.promptInput.focus();
}

function cycleTab(direction) {
  const idx = TAB_ORDER.indexOf(activeTabId);
  const nextIdx = (idx + direction + TAB_ORDER.length) % TAB_ORDER.length;
  switchTab(TAB_ORDER[nextIdx]);
}

function deleteSession(sessionId) {
  sessions = sessions.filter((s) => s.id !== sessionId);
  if (sessions.length === 0) {
    sessions = [storage.createEmptySession("New Workspace")];
  }
  if (activeSessionId === sessionId) {
    activeSessionId = sessions[0].id;
  }
  storage.saveSessions(sessions);
  renderAll();
}

async function handleSendPrompt(promptText) {
  const cleanPrompt = promptText.trim();
  if (!cleanPrompt || isGenerating) return;

  const session = getActiveSession();
  const messages = getActiveMessages();
  const tab = MODEL_TABS[activeTabId];

  // Auto-name session from first message
  if (session.title === "Welcome Session" || session.title === "New Workspace") {
    session.title = cleanPrompt.slice(0, 32) + (cleanPrompt.length > 32 ? "..." : "");
  }

  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  messages.push({ role: "user", content: cleanPrompt, time: now });
  session.updatedAt = new Date().toISOString();
  storage.saveSessions(sessions);

  els.promptInput.value = "";
  isGenerating = true;
  els.sendBtn.disabled = true;
  els.statusMessage.textContent = `Calling ${tab.label} via Cloudflare Worker...`;
  renderAll();

  try {
    const validHistory = messages.filter((m) => m.role === "user" || m.role === "assistant");
    const reply = await api.generateReply({
      model: tab.model,
      systemPrompt: tab.systemPrompt,
      history: validHistory,
    });

    messages.push({
      role: "assistant",
      content: reply,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    els.statusMessage.textContent = "Ready";
  } catch (err) {
    messages.push({
      role: "error",
      content: `${err.message}\n\nTip: Verify your Cloudflare Worker URL and CORS headers in Config.`,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    els.statusMessage.textContent = "Request failed";
  } finally {
    isGenerating = false;
    els.sendBtn.disabled = false;
    session.updatedAt = new Date().toISOString();
    storage.saveSessions(sessions);
    renderAll();
    els.promptInput.focus();
  }
}

function handleChainPrompt() {
  const messages = getActiveMessages();
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  if (!lastAssistant) {
    els.statusMessage.textContent = "Generate a reply first to chain into the next tab.";
    return;
  }

  const sourceLabel = MODEL_TABS[activeTabId].label;
  cycleTab(1);
  els.promptInput.value = `Review and improve this response from ${sourceLabel}:\n\n${lastAssistant.content}`;
  els.promptInput.focus();
  els.statusMessage.textContent = `Chained output from ${sourceLabel} into ${MODEL_TABS[activeTabId].label}.`;
}

function handleExportMarkdown() {
  const session = getActiveSession();
  const messages = getActiveMessages();
  const tab = MODEL_TABS[activeTabId];

  const lines = [
    `# ${session.title} — ${tab.label}`,
    `Model: \`${tab.model}\``,
    "",
    ...messages.map((m) => `### ${m.role.toUpperCase()} (${m.time || ""})\n${m.content}\n`),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `junior-${activeTabId}-chat.md`;
  a.click();
  URL.revokeObjectURL(url);
}

// Event Bindings
els.tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

els.composerForm.addEventListener("submit", (e) => {
  e.preventDefault();
  handleSendPrompt(els.promptInput.value);
});

els.promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSendPrompt(els.promptInput.value);
  }
});

// Keyboard shortcuts: Ctrl + ArrowRight / Ctrl + ArrowLeft to switch model tabs
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.key === "ArrowRight") {
    e.preventDefault();
    cycleTab(1);
  } else if (e.ctrlKey && e.key === "ArrowLeft") {
    e.preventDefault();
    cycleTab(-1);
  }
});

els.newChatBtn.addEventListener("click", () => {
  const next = storage.createEmptySession("New Workspace");
  sessions.unshift(next);
  activeSessionId = next.id;
  storage.saveSessions(sessions);
  renderAll();
  els.sidebar.classList.remove("open");
});

els.clearTabBtn.addEventListener("click", () => {
  const session = getActiveSession();
  session.tabs[activeTabId] = [];
  storage.saveSessions(sessions);
  renderMessages();
});

els.chainPromptBtn.addEventListener("click", handleChainPrompt);
els.exportChatBtn.addEventListener("click", handleExportMarkdown);

els.themeToggleBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(current === "dark" ? "light" : "dark");
});

els.openSidebarBtn.addEventListener("click", () => els.sidebar.classList.add("open"));
els.closeSidebarBtn.addEventListener("click", () => els.sidebar.classList.remove("open"));

els.settingsBtn.addEventListener("click", () => {
  els.workerUrlInput.value = storage.settings.workerUrl || "";
  els.firestoreUrlInput.value = storage.settings.firestoreEndpoint || "";
  els.settingsModal.classList.remove("hidden");
});

els.closeSettingsBtn.addEventListener("click", () => els.settingsModal.classList.add("hidden"));

els.saveSettingsBtn.addEventListener("click", () => {
  storage.saveSettings({
    workerUrl: els.workerUrlInput.value.trim(),
    firestoreEndpoint: els.firestoreUrlInput.value.trim(),
  });
  updateStorageBadge();
  els.settingsModal.classList.add("hidden");
  els.statusMessage.textContent = "Configuration saved.";
});

els.resetSettingsBtn.addEventListener("click", () => {
  const defaults = storage.resetSettings();
  els.workerUrlInput.value = defaults.workerUrl;
  els.firestoreUrlInput.value = defaults.firestoreEndpoint;
  updateStorageBadge();
  els.statusMessage.textContent = "Defaults restored.";
});

// Initialize Application
applyTheme(storage.loadTheme());
renderAll();
