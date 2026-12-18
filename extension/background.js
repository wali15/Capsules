const DEFAULT_SERVER_URL = "http://localhost:3000";

async function getConfig() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ["serverUrl", "apiToken", "autoLimitBanner", "activeHandoff"],
      (data) => {
        resolve({
          serverUrl: (data.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, ""),
          apiToken: data.apiToken || "",
          autoLimitBanner: data.autoLimitBanner !== false,
          activeHandoff: data.activeHandoff || null,
        });
      }
    );
  });
}

function saveActiveHandoff(handoff) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ activeHandoff: handoff }, resolve);
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "GET_AVAILABLE_CAPSULES") {
    (async () => {
      const cfg = await getConfig();
      if (!cfg.apiToken) {
        sendResponse({
          ok: false,
          needsToken: true,
          latest: [],
          activeHandoff: cfg.activeHandoff,
          error: "Configure API token in extension popup Settings.",
        });
        return;
      }
      try {
        const titleParam = message.title ? `?title=${encodeURIComponent(message.title)}` : "";
        const res = await fetch(`${cfg.serverUrl}/api/capsules/sync${titleParam}`, {
          headers: { Authorization: `Bearer ${cfg.apiToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          sendResponse({
            ok: false,
            latest: [],
            activeHandoff: cfg.activeHandoff,
            error: data.error || `HTTP ${res.status}`,
          });
          return;
        }
        sendResponse({
          ok: true,
          latest: data.latest || [],
          matchedProjectId: data.matchedProjectId || null,
          activeHandoff: cfg.activeHandoff,
        });
      } catch (err) {
        sendResponse({
          ok: false,
          latest: [],
          activeHandoff: cfg.activeHandoff,
          error: err instanceof Error ? err.message : "Could not reach Capsule server",
        });
      }
    })();
    return true;
  }

  if (message.type === "SYNC_CAPSULE" || message.type === "SAVE_CAPSULE_FROM_TURNS") {
    (async () => {
      const cfg = await getConfig();
      const payload = message.payload;

      if (!cfg.apiToken) {
        sendResponse({
          ok: false,
          needsToken: true,
          error: "No API token configured in extension settings.",
        });
        return;
      }

      try {
        const res = await fetch(`${cfg.serverUrl}/api/capsules/sync`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cfg.apiToken}`,
          },
          body: JSON.stringify({
            projectId: payload.projectId || undefined,
            projectName: payload.projectName,
            sourceAi: payload.sourceAi,
            version: payload.version || undefined,
            turns: payload.turns,
            captureMethod: payload.captureMethod || "extension_sync",
            baseCapsuleId: payload.baseCapsuleId || undefined,
            expectedAuthoritativeId: payload.expectedAuthoritativeId || undefined,
            mergeWithLatest: payload.mergeWithLatest !== false,
            eventNotes: payload.eventNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status, error: data.error || `HTTP ${res.status}` });
          return;
        }

        const handoff = {
          projectId: data.projectId,
          projectName: data.content?.projectName || payload.projectName,
          capsuleId: data.id,
          capsuleCode: data.capsuleCode,
          version: data.content?.version || payload.version || "0.1.0",
          sourceAi: payload.sourceAi,
          updatedAt: new Date().toISOString(),
        };
        await saveActiveHandoff(handoff);

        sendResponse({
          ok: true,
          id: data.id,
          projectId: data.projectId,
          capsuleCode: data.capsuleCode,
          version: handoff.version,
          mergedWithCapsuleId: data.mergedWithCapsuleId || null,
          health: data.health,
          markdown: data.markdown,
          handoff,
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Could not reach Capsule server",
        });
      }
    })();
    return true;
  }

  if (message.type === "FETCH_CAPSULES") {
    (async () => {
      const cfg = await getConfig();
      if (!cfg.apiToken) {
        sendResponse({ ok: false, error: "Configure your API token in Settings first." });
        return;
      }
      try {
        const q = message.query ? `?q=${encodeURIComponent(message.query)}` : "";
        const res = await fetch(`${cfg.serverUrl}/api/capsules${q}`, {
          headers: { Authorization: `Bearer ${cfg.apiToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          sendResponse({ ok: false, error: data.error || `HTTP ${res.status}` });
          return;
        }
        sendResponse({ ok: true, capsules: data.capsules || [] });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Network error",
        });
      }
    })();
    return true;
  }

  if (message.type === "FETCH_CAPSULE_DETAIL") {
    (async () => {
      const cfg = await getConfig();
      if (!cfg.apiToken) {
        sendResponse({ ok: false, error: "Configure your API token in Settings first." });
        return;
      }
      try {
        const res = await fetch(`${cfg.serverUrl}/api/capsules/${encodeURIComponent(message.id)}`, {
          headers: { Authorization: `Bearer ${cfg.apiToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          sendResponse({ ok: false, error: data.error || `HTTP ${res.status}` });
          return;
        }
        sendResponse({ ok: true, capsule: data.capsule, health: data.health });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Network error",
        });
      }
    })();
    return true;
  }

  if (message.type === "FETCH_RESUME_PROMPT") {
    (async () => {
      const cfg = await getConfig();
      try {
        const res = await fetch(
          `${cfg.serverUrl}/api/capsules/${encodeURIComponent(message.id)}/export?format=prompt&targetAi=${encodeURIComponent(message.targetAi || "Generic")}`,
          {
            headers: { Authorization: `Bearer ${cfg.apiToken}` },
          }
        );
        const data = await res.json();
        if (!res.ok) {
          sendResponse({ ok: false, error: data.error || `HTTP ${res.status}` });
          return;
        }
        if (message.handoff) {
          await saveActiveHandoff(message.handoff);
          await fetch(`${cfg.serverUrl}/api/capsules/${encodeURIComponent(message.id)}/export`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${cfg.apiToken}`,
            },
            body: JSON.stringify({
              toAi: message.targetAi || "Generic",
              eventType: "resumed",
              notes: `Resumed capsule in ${message.targetAi || "browser"} chat`,
            }),
          }).catch(() => {});
        }
        sendResponse({ ok: true, prompt: data.prompt, filename: data.filename });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Network error",
        });
      }
    })();
    return true;
  }

  if (message.type === "REPORT_USAGE") {
    (async () => {
      const cfg = await getConfig();
      if (!cfg.apiToken) {
        sendResponse({ ok: false, needsToken: true });
        return;
      }
      try {
        const res = await fetch(`${cfg.serverUrl}/api/usage`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cfg.apiToken}`,
          },
          body: JSON.stringify(message.payload || {}),
        });
        sendResponse({ ok: res.ok });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  return false;
});
