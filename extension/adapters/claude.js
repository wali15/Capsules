(() => {
  const adapter = {
    name: "Claude",
    matches(host) {
      return host.includes("claude.ai");
    },
    extractTurns(doc = document) {
      const turns = [];
      const blocks = doc.querySelectorAll(
        '[data-testid="user-message"], .font-claude-message, [data-is-streaming]'
      );
      blocks.forEach((el) => {
        const isUser = typeof el.matches === "function" && el.matches('[data-testid="user-message"]');
        const content = (el.innerText || el.textContent || "").trim();
        if (content) turns.push({ role: isUser ? "user" : "assistant", content });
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
        ["div.ProseMirror[contenteditable='true']", "div[contenteditable='true'][role='textbox']", "textarea"],
        doc
      );
    },
  };

  globalThis.CapsuleAdapters = globalThis.CapsuleAdapters || {};
  globalThis.CapsuleAdapters.Claude = adapter;
})();
