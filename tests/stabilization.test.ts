import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret } from "../src/lib/security/crypto";
import { validateExternalHost } from "../src/lib/security/ssrf";

test("AES-256-GCM encryptSecret/decryptSecret round-trips and detects tampering", () => {
  const secret = "postgres://user:pass@db.example.com:5432/capsules?sslmode=require";
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);

  const tampered = encrypted.slice(0, -2) + "xx";
  assert.throws(() => decryptSecret(tampered));
});

test("SSRF validator blocks localhost, private IPs, and cloud metadata endpoints", () => {
  assert.equal(validateExternalHost("http://127.0.0.1:5432").ok, false);
  assert.equal(validateExternalHost("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateExternalHost("10.0.0.5:5432").ok, false);
  assert.equal(validateExternalHost("192.168.1.10").ok, false);
  assert.equal(validateExternalHost("172.16.0.1").ok, false);
  assert.equal(validateExternalHost("db.example.com:5432").ok, true);
});

import { getEncryptionKey } from "../src/lib/security/crypto";
import { isBlockedIp, resolveAndValidateHost } from "../src/lib/security/ssrf";

test("Production mode fails closed when CAPSULE_ENCRYPTION_KEY is missing", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevKey = process.env.CAPSULE_ENCRYPTION_KEY;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.CAPSULE_ENCRYPTION_KEY;
    assert.throws(() => getEncryptionKey(), /CAPSULE_ENCRYPTION_KEY is required in production/);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    if (prevKey !== undefined) process.env.CAPSULE_ENCRYPTION_KEY = prevKey;
  }
});

test("SSRF blocks IPv6 loopback, ULA, link-local, IPv4-mapped IPv6, and unsafe DNS results", async () => {
  assert.equal(isBlockedIp("::1"), true);
  assert.equal(isBlockedIp("fc00::1"), true);
  assert.equal(isBlockedIp("fe80::1"), true);
  assert.equal(isBlockedIp("::ffff:127.0.0.1"), true);

  const mixedDns = await resolveAndValidateHost("postgres://user:pw@db.example.com:5432/app", async () => [
    { address: "93.184.216.34" },
    { address: "10.0.0.12" },
  ]);
  assert.equal(mixedDns.ok, false);

  const safeDns = await resolveAndValidateHost("postgres://user:pw@db.example.com:5432/app", async () => [
    { address: "93.184.216.34" },
  ]);
  assert.equal(safeDns.ok, true);
});

import { getSessionSecret } from "../src/lib/auth";

test("Production mode fails closed when CAPSULE_SESSION_SECRET is missing", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.CAPSULE_SESSION_SECRET;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.CAPSULE_SESSION_SECRET;
    assert.throws(() => getSessionSecret(), /CAPSULE_SESSION_SECRET is required in production/);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    if (prevSecret !== undefined) process.env.CAPSULE_SESSION_SECRET = prevSecret;
  }
});
