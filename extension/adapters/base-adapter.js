(() => {
  const DEFAULT_COMPOSER_SELECTORS = [
    "#prompt-textarea",
    "div.ProseMirror[contenteditable='true']",
    "div[contenteditable='true'][role='textbox']",
    "rich-textarea div[contenteditable='true']",
    "textarea[aria-label]",
    "textarea",
  ];

  function extractFallbackTurns(doc = document) {
    const turns = [];
    const main = doc.querySelector("main") || doc.body;
    if (!main) return turns;
    main.querySelectorAll("article, [role='article'], section").forEach((el, idx) => {
      const content = (el.innerText || el.textContent || "").trim();
      if (content && content.length > 12) {
        turns.push({ role: idx % 2 === 0 ? "user" : "assistant", content });
      }
    });
    return turns;
  }

  function injectPromptWithSelectors(promptText, selectors = DEFAULT_COMPOSER_SELECTORS, doc = document) {
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (!el) continue;

      if (typeof el.focus === "function") el.focus();
      if (el.tagName === "TEXTAREA") {
        const setter = Object.getOwnPropertyDescriptor(
          globalThis.HTMLTextAreaElement?.prototype || {},
          "value"
        )?.set;
        if (setter) setter.call(el, promptText);
        else el.value = promptText;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { ok: true, selector: sel };
      }

      el.innerText = promptText;
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: promptText }));
      return { ok: true, selector: sel };
    }

    return { ok: false, error: "Could not locate active chat input box." };
  }

  globalThis.CapsuleBaseAdapter = {
    DEFAULT_COMPOSER_SELECTORS,
    extractFallbackTurns,
    injectPromptWithSelectors,
  };
})();
