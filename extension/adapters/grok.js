(() => {
  const adapter = {
    name: "Grok",
    matches(host, path = "") {
      return host.includes("grok.com") || (host.includes("x.com") && path.includes("/grok"));
    },
    extractTurns(doc = document) {
      const turns = [];
      const grokBlocks = doc.querySelectorAll(
        '[data-testid*="message"], [class*="message-bubble"], .response-content-markdown, article'
      );
      grokBlocks.forEach((el, idx) => {
        const content = (el.innerText || el.textContent || "").trim();
        if (content && content.length > 8) {
          const testId = (el.getAttribute("data-testid") || "").toLowerCase();
          const cls = (el.className || "").toString().toLowerCase();
          const isUser =
            testId.includes("user") ||
            cls.includes("user") ||
            (!testId && !cls.includes("assistant") && idx % 2 === 0);
          turns.push({ role: isUser ? "user" : "assistant", content });
        }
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
        ["textarea[aria-label]", "textarea", "div[contenteditable='true'][role='textbox']"],
        doc
      );
    },
  };

  globalThis.CapsuleAdapters = globalThis.CapsuleAdapters || {};
  globalThis.CapsuleAdapters.Grok = adapter;
})();
