import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function loadExtensionAdapters() {
  const ctx: Record<string, unknown> = {
    globalThis: {} as Record<string, unknown>,
  };
  ctx.globalThis = ctx;

  const files = [
    "extension/shared/limit-detector.js",
    "extension/adapters/base-adapter.js",
    "extension/adapters/chatgpt.js",
    "extension/adapters/claude.js",
    "extension/adapters/gemini.js",
    "extension/adapters/grok.js",
    "extension/adapters/registry.js",
  ];

  for (const rel of files) {
    const code = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    vm.runInNewContext(code, ctx);
  }

  return ctx as {
    CapsuleAdapterRegistry: {
      detectProviderAdapter: (host: string, path?: string) => {
        name: string;
        extractTurns: (doc: unknown) => Array<{ role: string; content: string }>;
        detectQuotaLimit: (doc: unknown) => boolean;
        injectPrompt: (text: string, doc: unknown) => { ok: boolean; error?: string };
      } | null;
    };
    CapsuleLimitDetector: {
      detectQuotaLimitInText: (text: string) => boolean;
    };
  };
}

test("Provider adapter registry identifies ChatGPT, Claude, Gemini, Grok, and rejects unknown hosts", () => {
  const { CapsuleAdapterRegistry } = loadExtensionAdapters();

  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("chatgpt.com")?.name, "ChatGPT");
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("chat.openai.com")?.name, "ChatGPT");
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("claude.ai")?.name, "Claude");
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("gemini.google.com")?.name, "Gemini");
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("grok.com")?.name, "Grok");
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("x.com", "/i/grok")?.name, "Grok");
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("x.com", "/home"), null);
  assert.equal(CapsuleAdapterRegistry.detectProviderAdapter("example.com"), null);
});

test("Limit detector identifies usage-limit messages and ignores ordinary errors", () => {
  const { CapsuleLimitDetector } = loadExtensionAdapters();

  assert.equal(
    CapsuleLimitDetector.detectQuotaLimitInText("You've reached your usage limit for Claude."),
    true
  );
  assert.equal(
    CapsuleLimitDetector.detectQuotaLimitInText("Message limit reached. Limit will reset at 5:00 PM."),
    true
  );
  assert.equal(
    CapsuleLimitDetector.detectQuotaLimitInText("Network error: failed to fetch response."),
    false
  );
});

test("Adapters handle missing DOM elements gracefully without throwing", () => {
  const { CapsuleAdapterRegistry } = loadExtensionAdapters();
  const emptyDoc = {
    querySelector: () => null,
    querySelectorAll: () => [],
    body: null,
  };

  for (const host of ["chatgpt.com", "claude.ai", "gemini.google.com", "grok.com"]) {
    const adapter = CapsuleAdapterRegistry.detectProviderAdapter(host);
    assert.ok(adapter, `Expected adapter for ${host}`);
    assert.equal(adapter.extractTurns(emptyDoc).length, 0);
    assert.equal(adapter.detectQuotaLimit(emptyDoc), false);
    const injectRes = adapter.injectPrompt("Hello", emptyDoc);
    assert.equal(injectRes.ok, false);
  }
});
