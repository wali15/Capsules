import test from "node:test";
import assert from "node:assert/strict";
import { getProviderById, listProviders } from "../src/lib/providers/registry";

test("Provider registry lists implemented browser adapters with honest capabilities", () => {
  const providers = listProviders();
  assert.equal(providers.length, 5);

  const ids = providers.map((p) => p.id);
  assert.deepEqual(ids, ["chatgpt", "claude", "gemini", "grok", "deepseek"]);

  for (const provider of providers) {
    assert.equal(provider.capabilities.conversationExtraction, true);
    assert.equal(provider.capabilities.contextInsertion, true);
    assert.equal(provider.capabilities.quotaDetection, true);
    // Must not claim unsupported native API or MCP support
    assert.equal(provider.capabilities.nativeApiSupport, false);
    assert.equal(provider.capabilities.mcpSupport, false);
  }
});

test("getProviderById resolves case-insensitively and returns null for unknown providers", () => {
  assert.equal(getProviderById("Claude")?.name, "Claude");
  assert.equal(getProviderById("unknown-ai"), null);
});
