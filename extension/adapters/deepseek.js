(() => {
  const adapter = {
    name: "DeepSeek",
    matches(host) {
      return host.includes("chat.deepseek.com");
    },
    extractTurns(doc = document) {
      const turns = [];
      doc.querySelectorAll('[class*="message"], [data-role]').forEach((el, idx) => {
        const content = (el.innerText || el.textContent || "").trim();
        if (content && content.length > 8) {
          const roleAttr = (el.getAttribute("data-role") || "").toLowerCase();
          const isUser = roleAttr === "user" || (!roleAttr && idx % 2 === 0);
          turns.push({ role: isUser ? "user" : "assistant", content });
        }
      });
      return turns.length > 0 ? turns : globalThis.CapsuleBaseAdapter.extractFallbackTurns(doc);
    },
    detectQuotaLimit(doc = document) {
      const main = doc.querySelector("main") || doc.body;
      return globalThis.CapsuleLimitDetector.detectQuotaLimitInText(
        main?.innerText || main?.textContent || ""
      );
    },
    injectPrompt(promptText, doc = document) {
      return globalThis.CapsuleBaseAdapter.injectPromptWithSelectors(
        promptText,
        ["textarea", "div[contenteditable='true'][role='textbox']"],
        doc
      );
    },
  };

  globalThis.CapsuleAdapters = globalThis.CapsuleAdapters || {};
  globalThis.CapsuleAdapters.DeepSeek = adapter;
})();
