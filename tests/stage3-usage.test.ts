import test from "node:test";
import assert from "node:assert/strict";
import {
  computeContextUtilization,
  estimateTokensFromTurns,
} from "../src/lib/usage/estimator";

test("estimateTokensFromTurns distinguishes estimated values and counts messages", () => {
  const result = estimateTokensFromTurns([
    { role: "user", content: "Hello world!" }, // 12 chars
    { role: "assistant", content: "Hi there, how can I help?" }, // 25 chars
  ]);

  assert.equal(result.messageCount, 2);
  assert.equal(result.estimatedTokens, Math.ceil(37 / 4));
  assert.equal(result.measurementType, "estimated");
});

test("computeContextUtilization caps at 100% and handles zero limit", () => {
  assert.equal(computeContextUtilization(64000, 128000), 50);
  assert.equal(computeContextUtilization(200000, 128000), 100);
  assert.equal(computeContextUtilization(1000, 0), 0);
});
