(() => {
  const adapter = {
    name: "Gemini",
    matches(host) {
      return host.includes("gemini.google.com");
    },
    extractTurns(doc = document) {
      const turns = [];
      doc
        .querySelectorAll("user-query, model-response, .query-text, .model-response-text")
        .forEach((el) => {
          const tag = (el.tagName || "").toLowerCase();
          const isUser = tag === "user-query" || el.classList?.contains("query-text");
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
        ["rich-textarea div[contenteditable='true']", "div[contenteditable='true'][role='textbox']", "textarea"],
        doc
      );
    },
  };

  globalThis.CapsuleAdapters = globalThis.CapsuleAdapters || {};
  globalThis.CapsuleAdapters.Gemini = adapter;
})();
