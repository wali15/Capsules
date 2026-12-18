(() => {
  const adapter = {
    name: "ChatGPT",
    matches(host) {
      return host.includes("chatgpt.com") || host.includes("chat.openai.com");
    },
    extractTurns(doc = document) {
      const turns = [];
      doc.querySelectorAll("[data-message-author-role]").forEach((el) => {
        const role = el.getAttribute("data-message-author-role") === "user" ? "user" : "assistant";
        const content = (el.innerText || el.textContent || "").trim();
        if (content) turns.push({ role, content });
      });
      return turns.length > 0 ? turns : globalThis.CapsuleBaseAdapter.extractFallbackTurns(doc);
    },
    detectQuotaLimit(doc = document) {
      const main = doc.querySelector("main") || doc.body;
      return globalThis.CapsuleLimitDetector.detectQuotaLimitInText(main?.innerText || main?.textContent || "");
    },
    injectPrompt(promptText, doc = document) {
      return globalThis.CapsuleBaseAdapter.injectPromptWithSelectors(
        promptText,
        ["#prompt-textarea", "div.ProseMirror[contenteditable='true']", "textarea"],
        doc
      );
    },
  };

  globalThis.CapsuleAdapters = globalThis.CapsuleAdapters || {};
  globalThis.CapsuleAdapters.ChatGPT = adapter;
})();
