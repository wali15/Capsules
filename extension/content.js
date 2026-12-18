(() => {
  const host = window.location.hostname;
  const path = window.location.pathname;

  const adapter = globalThis.CapsuleAdapterRegistry?.detectProviderAdapter(host, path) || null;
  const PLATFORM = adapter ? adapter.name : null;
  if (!PLATFORM || !adapter) return;

  let drawerOpen = false;
  let limitDetected = false;
  let limitBannerDismissed = false;
  let availableCapsules = [];
  let activeHandoff = null;
  let matchedProjectId = null;
  let linkedProject = null; // { projectId, projectName, capsuleId, capsuleCode, version }
  let previewMarkdown = "";
  let previewTitle = "";
  let statusMessage = "";
  let statusIsError = false;
  let lastAvailabilityRefresh = 0;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function extractVisibleTurns() {
    return adapter.extractTurns(document).slice(-50);
  }

  function detectQuotaLimitText() {
    return adapter.detectQuotaLimit(document);
  }

  function injectPromptIntoComposer(promptText) {
    return adapter.injectPrompt(promptText, document);
  }

  function buildLocalFallbackMarkdown(projectName, turns) {
    const date = new Date().toISOString().slice(0, 10);
    return [
      "---",
      `capsule_id: local-${Date.now().toString(36)}`,
      `project: ${projectName}`,
      "version: 0.1.0",
      `created_at: ${date}`,
      `source_ai: ${PLATFORM}`,
      "status: in_progress",
      "capsule_version: 1.0",
      "---",
      "",
      "# AI CONTEXT CAPSULE",
      "",
      "## 1. SYSTEM INSTRUCTIONS",
      "",
      "Continue this project without restarting or repeating verified work.",
      "",
      "## CAPTURED CONVERSATION TURNS",
      "",
      ...turns.map((t) => `### ${t.role.toUpperCase()}\n\n${t.content}\n`),
    ].join("\n");
  }

  // Shadow DOM host so host AI UI styles never collide with our Capsule drawer
  let shadowRoot = null;

  function ensureShadowHost() {
    if (shadowRoot) return shadowRoot;
    let hostEl = document.getElementById("capsule-ext-host");
    if (!hostEl) {
      hostEl = document.createElement("div");
      hostEl.id = "capsule-ext-host";
      hostEl.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483644;";
      document.body.appendChild(hostEl);
    }
    shadowRoot = hostEl.attachShadow({ mode: "open" });
    return shadowRoot;
  }

  function guessProjectTitle() {
    if (linkedProject?.projectName) return linkedProject.projectName;
    const cleaned = (document.title || "")
      .replace(/\s*[-|/]\s*(ChatGPT|Claude|Gemini|Grok|X).*$/i, "")
      .trim();
    if (cleaned && !/^(new chat|chatgpt|claude|gemini|grok)$/i.test(cleaned)) {
      return cleaned;
    }
    return activeHandoff?.projectName || `${PLATFORM} Project`;
  }

  function getRecommendedCapsule() {
    if (availableCapsules.length === 0) return null;
    if (matchedProjectId) {
      const m = availableCapsules.find((c) => c.projectId === matchedProjectId);
      if (m) return m;
    }
    if (activeHandoff?.projectId) {
      const h = availableCapsules.find((c) => c.projectId === activeHandoff.projectId);
      if (h) return h;
    }
    return availableCapsules[0];
  }

  function refreshAvailableCapsules(force = false) {
    if (!force && Date.now() - lastAvailabilityRefresh < 12000) return;
    lastAvailabilityRefresh = Date.now();
    chrome.runtime.sendMessage(
      { type: "GET_AVAILABLE_CAPSULES", title: document.title || "" },
      (res) => {
        if (chrome.runtime.lastError || !res) return;
        availableCapsules = res.latest || [];
        activeHandoff = res.activeHandoff || null;
        matchedProjectId = res.matchedProjectId || null;
        renderWidget();
      }
    );
  }

  function syncCurrentConversation(captureMethod) {
    const turns = extractVisibleTurns();
    if (turns.length === 0) {
      statusMessage = "No visible conversation turns found on this page yet.";
      statusIsError = true;
      renderWidget();
      return;
    }

    const selectEl = shadowRoot?.getElementById("cap-target-project");
    const nameEl = shadowRoot?.getElementById("cap-project-name");
    const selectedProjId = selectEl ? selectEl.value : linkedProject?.projectId || "";
    const selectedCap = availableCapsules.find((c) => c.projectId === selectedProjId);
    const projectName =
      (nameEl?.value || "").trim() ||
      selectedCap?.projectName ||
      guessProjectTitle();

    statusMessage = "Analyzing conversation and syncing capsule...";
    statusIsError = false;
    renderWidget();

    chrome.runtime.sendMessage(
      {
        type: "SYNC_CAPSULE",
        payload: {
          projectId: selectedProjId || undefined,
          projectName,
          sourceAi: PLATFORM,
          turns,
          captureMethod,
          baseCapsuleId: linkedProject?.capsuleId || selectedCap?.capsuleId,
          expectedAuthoritativeId: selectedCap?.capsuleId,
          mergeWithLatest: Boolean(selectedProjId),
        },
      },
      (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          statusMessage = res?.error || "Sync failed — check API token in extension popup.";
          statusIsError = true;
          renderWidget();
          return;
        }
        const totalChars = turns.reduce((acc, t) => acc + (t.content || "").length, 0);
        chrome.runtime.sendMessage({
          type: "REPORT_USAGE",
          payload: {
            platform: PLATFORM,
            messageCount: turns.length,
            estimatedTokens: Math.ceil(totalChars / 4),
            measurementType: "estimated",
            limitReached: Boolean(limitDetected),
          },
        });
        linkedProject = {
          projectId: res.projectId,
          projectName: res.handoff?.projectName || projectName,
          capsuleId: res.id,
          capsuleCode: res.capsuleCode,
          version: res.version,
        };
        activeHandoff = res.handoff;
        limitBannerDismissed = true;
        statusMessage = res.mergedWithCapsuleId
          ? `Merged & saved ${res.capsuleCode} (v${res.version}) to your account.`
          : `Saved ${res.capsuleCode} (v${res.version}) to your account.`;
        statusIsError = false;
        refreshAvailableCapsules(true);
        renderWidget();
      }
    );
  }

  function renderWidget() {
    const root = ensureShadowHost();
    const turns = extractVisibleTurns();
    const recommended = getRecommendedCapsule();
    const isLimitAlert = limitDetected && !limitBannerDismissed;
    const hasCrossAiAvailable = Boolean(recommended && turns.length <= 2 && recommended.sourceAi !== PLATFORM);

    const badgeText = isLimitAlert
      ? `Limit detected · Save Capsule`
      : hasCrossAiAvailable
        ? `Capsule ready: ${recommended.projectName}`
        : linkedProject
          ? `${linkedProject.capsuleCode} · v${linkedProject.version}`
          : availableCapsules.length > 0
            ? `Capsule (${availableCapsules.length})`
            : "Capsule";

    const selectedProjDefault =
      linkedProject?.projectId ||
      (turns.length > 2 ? activeHandoff?.projectId || "" : "") ||
      "";

    root.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
        .wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
        .pill {
          display: inline-flex; align-items: center; gap: 7px;
          background: ${isLimitAlert ? "#92400e" : hasCrossAiAvailable ? "#0f766e" : "#0f172a"};
          color: #fff; border: 1px solid ${isLimitAlert ? "#f59e0b" : "#334155"};
          border-radius: 999px; padding: 7px 13px; font-size: 12px; font-weight: 600;
          cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,0.2);
        }
        .notice {
          width: 320px; background: #fff; color: #0f172a; border: 1px solid #cbd5e1;
          border-radius: 10px; padding: 11px 12px; font-size: 12px;
          box-shadow: 0 8px 24px rgba(15,23,42,0.16);
        }
        .notice.limit { background: #fffbeb; border-color: #f59e0b; color: #78350f; }
        .notice.handoff { background: #f0fdfa; border-color: #0f766e; }
        .drawer {
          width: 370px; max-height: 78vh; overflow-y: auto; background: #f8f9fa;
          color: #0f172a; border: 1px solid #cbd5e1; border-radius: 10px;
          box-shadow: 0 12px 32px rgba(15,23,42,0.22); font-size: 12px;
        }
        .d-head {
          display: flex; align-items: center; justify-content: space-between;
          padding: 10px 12px; background: #fff; border-bottom: 1px solid #e2e8f0;
          position: sticky; top: 0;
        }
        .d-body { padding: 12px; display: flex; flex-direction: column; gap: 12px; }
        .card {
          background: #fff; border: 1px solid #e2e8f0; border-radius: 8px;
          padding: 10px; display: flex; flex-direction: column; gap: 8px;
        }
        .label { font-size: 11px; font-weight: 600; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; }
        input, select {
          width: 100%; border: 1px solid #cbd5e1; border-radius: 5px;
          padding: 6px 8px; font-size: 12px; background: #fff; color: #0f172a;
        }
        .row { display: flex; gap: 6px; }
        .btn {
          border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
          border-radius: 6px; padding: 6px 10px; font-size: 11px; font-weight: 600; cursor: pointer;
        }
        .btn.primary { background: #0f766e; border-color: #0f766e; color: #fff; }
        .btn.dark { background: #0f172a; border-color: #0f172a; color: #fff; }
        .cap-item {
          border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px;
          display: flex; flex-direction: column; gap: 5px; background: #fff;
        }
        .cap-item.highlight { border-color: #0f766e; background: #f0fdfa; }
        .mono { font-family: ui-monospace, monospace; font-size: 11px; color: #475569; }
        .status { font-size: 11px; padding: 6px 8px; border-radius: 5px; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
        .status.err { background: #fff1f2; color: #9f1239; border-color: #fecdd3; }
        pre.md-preview {
          margin: 0; max-height: 180px; overflow: auto; background: #0f172a; color: #e2e8f0;
          padding: 8px; border-radius: 6px; font-family: ui-monospace, monospace; font-size: 10px; white-space: pre-wrap;
        }
      </style>

      <div class="wrap">
        ${
          !drawerOpen && isLimitAlert
            ? `<div class="notice limit">
                <div style="font-weight:700;margin-bottom:4px;">Usage limit detected on ${PLATFORM}</div>
                <div style="margin-bottom:8px;">Capture this conversation and sync your capsule before switching AIs.</div>
                <div class="row" style="justify-content:flex-end;">
                  <button class="btn" id="cap-dismiss-limit">Dismiss</button>
                  <button class="btn primary" id="cap-quick-limit-save">Capture &amp; Save</button>
                </div>
              </div>`
            : !drawerOpen && hasCrossAiAvailable
              ? `<div class="notice handoff">
                  <div style="font-weight:700;margin-bottom:3px;">Capsule available from ${recommended.sourceAi}</div>
                  <div style="margin-bottom:8px;color:#334155;">
                    <strong>${recommended.projectName}</strong> (${recommended.capsuleCode} · v${recommended.version})
                  </div>
                  <div class="row">
                    <button class="btn primary" id="cap-quick-paste">Paste into ${PLATFORM}</button>
                    <button class="btn" id="cap-open-drawer">View</button>
                  </div>
                </div>`
              : ""
        }

        ${
          drawerOpen
            ? `<div class="drawer">
                <div class="d-head">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span style="display:inline-block;width:9px;height:9px;border-radius:999px;background:#0f766e;"></span>
                    <strong>CAPSULE</strong>
                    <span class="mono">${PLATFORM} · ${turns.length} turns</span>
                  </div>
                  <button class="btn" id="cap-close-drawer">Close</button>
                </div>

                <div class="d-body">
                  ${statusMessage ? `<div class="status ${statusIsError ? "err" : ""}">${statusMessage}</div>` : ""}

                  <div class="card">
                    <div class="label">1. Capture &amp; Sync Current Chat</div>
                    <select id="cap-target-project">
                      <option value="">+ Create / Match by Project Name</option>
                      ${availableCapsules
                        .map(
                          (c) =>
                            `<option value="${c.projectId}" ${
                              selectedProjDefault === c.projectId ? "selected" : ""
                            }>Update: ${c.projectName} (${c.capsuleCode} · v${c.version})</option>`
                        )
                        .join("")}
                    </select>
                    <input id="cap-project-name" type="text" value="${guessProjectTitle().replace(/"/g, "&quot;")}" placeholder="Project name" />
                    <div class="row">
                      <button class="btn primary" style="flex:1;" id="cap-sync-now">Capture &amp; Sync</button>
                      <button class="btn" id="cap-download-md">Download .md</button>
                    </div>
                  </div>

                  <div class="card">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <div class="label">2. Available Project Capsules</div>
                      <button class="btn" id="cap-refresh-list" style="padding:3px 7px;">Refresh</button>
                    </div>
                    ${
                      availableCapsules.length === 0
                        ? `<div class="mono">No synced capsules loaded. Ensure API token is set in the extension popup.</div>`
                        : availableCapsules
                            .slice(0, 6)
                            .map(
                              (c) => `
                              <div class="cap-item ${recommended?.capsuleId === c.capsuleId ? "highlight" : ""}">
                                <div style="display:flex;justify-content:space-between;align-items:center;">
                                  <strong>${c.projectName}</strong>
                                  <span class="mono">${c.capsuleCode} · v${c.version}</span>
                                </div>
                                <div class="mono">Last: ${c.sourceAi} · Health ${c.healthScore}%</div>
                                <div style="font-size:11px;color:#334155;">Next: ${(c.nextAction || "").slice(0, 110)}</div>
                                <div class="row">
                                  <button class="btn primary" data-paste="${c.capsuleId}">Paste into ${PLATFORM}</button>
                                  <button class="btn" data-copy="${c.capsuleId}">Copy</button>
                                  <button class="btn" data-view="${c.capsuleId}">View</button>
                                </div>
                              </div>`
                            )
                            .join("")
                    }
                  </div>

                  ${
                    previewMarkdown
                      ? `<div class="card">
                          <div style="display:flex;justify-content:space-between;align-items:center;">
                            <div class="label">Preview: ${escapeHtml(previewTitle)}</div>
                            <button class="btn" id="cap-close-preview" style="padding:2px 6px;">Hide</button>
                          </div>
                          <pre class="md-preview">${previewMarkdown.replace(/</g, "&lt;")}</pre>
                        </div>`
                      : ""
                  }
                </div>
              </div>`
            : ""
        }

        <button class="pill" id="cap-toggle-pill" title="Open AI Context Capsule">
          <svg width="14" height="14" viewBox="0 0 28 28" fill="none">
            <rect x="2" y="6" width="24" height="16" rx="8" stroke="currentColor" stroke-width="2.6"/>
            <line x1="14" y1="6" x2="14" y2="22" stroke="currentColor" stroke-width="2.2"/>
          </svg>
          <span>${escapeHtml(badgeText)}</span>
        </button>
      </div>
    `;

    root.getElementById("cap-toggle-pill")?.addEventListener("click", () => {
      drawerOpen = !drawerOpen;
      if (drawerOpen) refreshAvailableCapsules(true);
      renderWidget();
    });
    root.getElementById("cap-close-drawer")?.addEventListener("click", () => {
      drawerOpen = false;
      renderWidget();
    });
    root.getElementById("cap-open-drawer")?.addEventListener("click", () => {
      drawerOpen = true;
      refreshAvailableCapsules(true);
      renderWidget();
    });
    root.getElementById("cap-dismiss-limit")?.addEventListener("click", () => {
      limitBannerDismissed = true;
      renderWidget();
    });
    root.getElementById("cap-quick-limit-save")?.addEventListener("click", () => {
      syncCurrentConversation("extension_limit_detected");
    });
    root.getElementById("cap-sync-now")?.addEventListener("click", () => {
      syncCurrentConversation(limitDetected ? "extension_limit_detected" : "extension_sync");
    });
    root.getElementById("cap-refresh-list")?.addEventListener("click", () => {
      refreshAvailableCapsules(true);
    });
    root.getElementById("cap-close-preview")?.addEventListener("click", () => {
      previewMarkdown = "";
      renderWidget();
    });
    root.getElementById("cap-download-md")?.addEventListener("click", () => {
      const t = extractVisibleTurns();
      const name = (root.getElementById("cap-project-name")?.value || guessProjectTitle()).trim();
      const md = buildLocalFallbackMarkdown(name, t);
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 28) || "CAPSULE"}-CAPSULE.md`;
      a.click();
      URL.revokeObjectURL(url);
      statusMessage = "Downloaded local Markdown capsule.";
      statusIsError = false;
      renderWidget();
    });

    const handleResumeAction = (capsuleId, mode) => {
      const capObj = availableCapsules.find((c) => c.capsuleId === capsuleId);
      const handoff = capObj
        ? {
            projectId: capObj.projectId,
            projectName: capObj.projectName,
            capsuleId: capObj.capsuleId,
            capsuleCode: capObj.capsuleCode,
            version: capObj.version,
            sourceAi: PLATFORM,
            updatedAt: new Date().toISOString(),
          }
        : null;

      chrome.runtime.sendMessage(
        { type: "FETCH_RESUME_PROMPT", id: capsuleId, targetAi: PLATFORM, handoff },
        async (res) => {
          if (!res?.ok) {
            statusMessage = res?.error || "Could not load capsule prompt.";
            statusIsError = true;
            renderWidget();
            return;
          }
          if (capObj) {
            linkedProject = {
              projectId: capObj.projectId,
              projectName: capObj.projectName,
              capsuleId: capObj.capsuleId,
              capsuleCode: capObj.capsuleCode,
              version: capObj.version,
            };
          }
          if (mode === "paste") {
            const injected = injectPromptIntoComposer(res.prompt);
            if (!injected.ok) {
              await navigator.clipboard.writeText(res.prompt).catch(() => {});
              statusMessage = "Composer not found — copied full prompt to clipboard instead.";
            } else {
              statusMessage = `Pasted ${capObj?.capsuleCode || "capsule"} into ${PLATFORM}. Updates will sync to ${capObj?.projectName || "this project"}.`;
            }
          } else {
            await navigator.clipboard.writeText(res.prompt).catch(() => {});
            statusMessage = `Copied ${capObj?.capsuleCode || "capsule"} prompt to clipboard.`;
          }
          statusIsError = false;
          renderWidget();
        }
      );
    };

    root.getElementById("cap-quick-paste")?.addEventListener("click", () => {
      if (recommended) handleResumeAction(recommended.capsuleId, "paste");
    });

    root.querySelectorAll("[data-paste]").forEach((btn) => {
      btn.addEventListener("click", () => handleResumeAction(btn.getAttribute("data-paste"), "paste"));
    });
    root.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => handleResumeAction(btn.getAttribute("data-copy"), "copy"));
    });
    root.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-view");
        const capObj = availableCapsules.find((c) => c.capsuleId === id);
        chrome.runtime.sendMessage({ type: "FETCH_CAPSULE_DETAIL", id }, (res) => {
          if (res?.ok && res.capsule) {
            previewTitle = `${capObj?.capsuleCode || "Capsule"} (v${res.capsule.version})`;
            previewMarkdown = res.capsule.markdown;
            renderWidget();
          }
        });
      });
    });
  }

  let checkTimer = null;
  const observer = new MutationObserver(() => {
    if (checkTimer) clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      chrome.storage.local.get(["autoLimitBanner"], (cfg) => {
        if (cfg.autoLimitBanner !== false && detectQuotaLimitText()) {
          limitDetected = true;
        }
        renderWidget();
      });
    }, 900);
  });

  renderWidget();
  refreshAvailableCapsules(true);
  observer.observe(document.body, { childList: true, subtree: true });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "GET_PAGE_CONTEXT") {
      const turns = extractVisibleTurns();
      sendResponse({
        ok: true,
        platform: PLATFORM,
        pageTitle: document.title,
        turnCount: turns.length,
        turns,
        limitDetected: detectQuotaLimitText(),
        linkedProject,
      });
      return true;
    }

    if (message.type === "INJECT_CAPSULE") {
      const res = injectPromptIntoComposer(message.promptText || "");
      sendResponse(res);
      return true;
    }
    return false;
  });
})();
