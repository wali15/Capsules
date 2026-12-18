let activePageContext = {
  platform: "Other",
  pageTitle: "",
  turns: [],
  limitDetected: false,
};

function setStatus(id, msg, isError = false) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.className = isError ? "status error" : "status";
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${name}`);
  });
  if (name === "resume") {
    loadCapsules();
  }
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

async function queryActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_CONTEXT" }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) {
      document.getElementById("platform-pill").textContent = "Not on AI page";
      return;
    }
    activePageContext = res;
    document.getElementById("platform-pill").textContent = res.platform;
    document.getElementById("turn-count").textContent = String(res.turnCount || 0);
    const cleanTitle = (res.pageTitle || `${res.platform} Session`)
      .replace(/\s*[-|/]\s*(ChatGPT|Claude|Gemini|Grok|X).*$/i, "")
      .trim();
    const projInput = document.getElementById("project-name");
    if (!projInput.value) {
      projInput.value = res.linkedProject?.projectName || cleanTitle || `${res.platform} Project`;
    }

    if (res.limitDetected) {
      document.getElementById("limit-alert").classList.remove("hidden");
    }
  });
}

function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById("save-cloud-btn").addEventListener("click", () => {
  if (!activePageContext.turns || activePageContext.turns.length === 0) {
    setStatus("capture-status", "No conversation turns detected on this page.", true);
    return;
  }

  const projectName = document.getElementById("project-name").value.trim() || "Captured Session";
  const version = document.getElementById("version-input").value.trim() || "0.1.0";
  setStatus("capture-status", "Extracting and saving capsule...");

  chrome.runtime.sendMessage(
    {
      type: "SYNC_CAPSULE",
      payload: {
        projectId: activePageContext.linkedProject?.projectId,
        projectName,
        version,
        sourceAi: activePageContext.platform,
        turns: activePageContext.turns,
        baseCapsuleId: activePageContext.linkedProject?.capsuleId,
        expectedAuthoritativeId: activePageContext.linkedProject?.capsuleId,
        mergeWithLatest: Boolean(activePageContext.linkedProject?.projectId),
        captureMethod: activePageContext.limitDetected
          ? "extension_limit_detected"
          : "extension_sync",
      },
    },
    (res) => {
      if (!res?.ok) {
        setStatus("capture-status", res?.error || "Failed to save to library.", true);
        return;
      }
      setStatus(
        "capture-status",
        `Saved ${res.capsuleCode} (Health ${res.health?.score ?? "--"}%).`
      );
    }
  );
});

document.getElementById("download-local-btn").addEventListener("click", () => {
  const projectName = document.getElementById("project-name").value.trim() || "Captured Session";
  const date = new Date().toISOString().slice(0, 10);
  const turns = activePageContext.turns || [];
  if (turns.length === 0) {
    setStatus("capture-status", "No conversation turns detected to download.", true);
    return;
  }

  const lines = [
    "---",
    `capsule_id: local-${Date.now().toString(36)}`,
    `project: ${projectName}`,
    `version: ${document.getElementById("version-input").value.trim() || "0.1.0"}`,
    `created_at: ${date}`,
    `source_ai: ${activePageContext.platform}`,
    "status: in_progress",
    "capsule_version: 1.0",
    "---",
    "",
    "# AI CONTEXT CAPSULE",
    "",
    "## 1. SYSTEM INSTRUCTIONS",
    "",
    "Continue this project from the captured context below without repeating completed work.",
    "",
    "## CAPTURED TRANSCRIPT",
    "",
    ...turns.map((t) => `### ${t.role.toUpperCase()}\n\n${t.content}\n`),
  ].join("\n");

  const slug = projectName.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 28) || "CAPSULE";
  downloadTextFile(`${slug}-${date}-CAPSULE.md`, lines);
  setStatus("capture-status", "Downloaded local Markdown capsule.");
});

function loadCapsules(query = "") {
  const listEl = document.getElementById("capsule-list");
  listEl.replaceChildren();
  const loadingDiv = document.createElement("div");
  loadingDiv.className = "muted";
  loadingDiv.textContent = "Loading capsules...";
  listEl.appendChild(loadingDiv);

  chrome.runtime.sendMessage({ type: "FETCH_CAPSULES", query }, (res) => {
    if (!res?.ok) {
      listEl.replaceChildren();
      const errDiv = document.createElement("div");
      errDiv.className = "muted";
      errDiv.textContent = res?.error || "Could not load capsules.";
      listEl.appendChild(errDiv);
      return;
    }
    const items = res.capsules || [];
    if (items.length === 0) {
      listEl.replaceChildren();
      const emptyDiv = document.createElement("div");
      emptyDiv.className = "muted";
      emptyDiv.textContent = "No capsules found.";
      listEl.appendChild(emptyDiv);
      return;
    }

    listEl.replaceChildren();
    items.slice(0, 20).forEach((item) => {
      const card = document.createElement("div");
      card.className = "capsule-card";

      const top = document.createElement("div");
      top.className = "capsule-card-top";
      const titleSpan = document.createElement("span");
      titleSpan.className = "capsule-card-title";
      titleSpan.textContent = String(item.projectName || "");
      const codeSpan = document.createElement("span");
      codeSpan.className = "capsule-card-meta";
      codeSpan.textContent = `${String(item.capsuleCode || "")} · v${String(item.version || "")}`;
      top.append(titleSpan, codeSpan);

      const meta = document.createElement("div");
      meta.className = "capsule-card-meta";
      meta.textContent = `${String(item.sourceAi || "")} · Health ${Number(item.healthScore || 0)}% ${item.isAuthoritative ? "· Authoritative" : ""}`;

      const actions = document.createElement("div");
      actions.className = "capsule-card-actions";
      const injectBtn = document.createElement("button");
      injectBtn.className = "btn-mini accent";
      injectBtn.dataset.action = "inject";
      injectBtn.textContent = "Insert into Chat";
      const copyBtn = document.createElement("button");
      copyBtn.className = "btn-mini";
      copyBtn.dataset.action = "copy";
      copyBtn.textContent = "Copy Prompt";
      actions.append(injectBtn, copyBtn);

      card.append(top, meta, actions);

      card.querySelector('[data-action="inject"]').addEventListener("click", () => {
        chrome.runtime.sendMessage(
          {
            type: "FETCH_RESUME_PROMPT",
            id: item.id,
            targetAi: activePageContext.platform,
          },
          async (pRes) => {
            if (!pRes?.ok) {
              setStatus("resume-status", pRes?.error || "Failed to fetch prompt", true);
              return;
            }
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab?.id) return;
            chrome.tabs.sendMessage(
              tab.id,
              { type: "INJECT_CAPSULE", promptText: pRes.prompt },
              (injRes) => {
                if (chrome.runtime.lastError || !injRes?.ok) {
                  navigator.clipboard.writeText(pRes.prompt);
                  setStatus(
                    "resume-status",
                    "Chat box not found — copied prompt to clipboard instead."
                  );
                } else {
                  setStatus("resume-status", `Inserted ${item.capsuleCode} into composer.`);
                }
              }
            );
          }
        );
      });

      card.querySelector('[data-action="copy"]').addEventListener("click", () => {
        chrome.runtime.sendMessage(
          {
            type: "FETCH_RESUME_PROMPT",
            id: item.id,
            targetAi: activePageContext.platform,
          },
          async (pRes) => {
            if (!pRes?.ok) {
              setStatus("resume-status", pRes?.error || "Failed to fetch prompt", true);
              return;
            }
            await navigator.clipboard.writeText(pRes.prompt);
            setStatus("resume-status", `Copied ${item.capsuleCode} continuation prompt.`);
          }
        );
      });

      listEl.appendChild(card);
    });
  });
}

let searchTimer = null;
document.getElementById("search-input").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadCapsules(e.target.value), 250);
});

// Settings
chrome.storage.local.get(["serverUrl", "apiToken", "autoLimitBanner"], (data) => {
  document.getElementById("server-url").value = data.serverUrl || "http://localhost:3000";
  document.getElementById("api-token").value = data.apiToken || "";
  document.getElementById("auto-limit-toggle").checked = data.autoLimitBanner !== false;
});

document.getElementById("save-settings-btn").addEventListener("click", () => {
  const serverUrl = (
    document.getElementById("server-url").value.trim() || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const apiToken = document.getElementById("api-token").value.trim();
  const autoLimitBanner = document.getElementById("auto-limit-toggle").checked;

  chrome.storage.local.set({ serverUrl, apiToken, autoLimitBanner }, () => {
    setStatus("settings-status", "Settings saved.");
  });
});

document.getElementById("test-conn-btn").addEventListener("click", async () => {
  const serverUrl = (
    document.getElementById("server-url").value.trim() || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const apiToken = document.getElementById("api-token").value.trim();
  try {
    const res = await fetch(`${serverUrl}/api/auth/me`, {
      headers: apiToken ? { Authorization: `Bearer ${apiToken}` } : {},
    });
    const data = await res.json();
    if (data.user) {
      setStatus("settings-status", `Connected as ${data.user.email} (${data.database.provider}).`);
    } else {
      setStatus("settings-status", "Server reachable, but API token is missing or invalid.", true);
    }
  } catch {
    setStatus("settings-status", "Cannot reach Capsule server URL.", true);
  }
});

queryActiveTab();
