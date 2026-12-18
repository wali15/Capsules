import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { POST as registerPost } from "../src/app/api/auth/register/route";
import { validateStrongPassword } from "../src/lib/security/password";
import {
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  verifyTotpCode,
} from "../src/lib/security/totp";

test("Public self-registration is disabled with HTTP 403", async () => {
  const res = await registerPost();
  assert.equal(res.status, 403);
});

test("Strong password policy enforces 12+ chars, complexity, and rejects common passwords", () => {
  assert.equal(validateStrongPassword("Short1!").ok, false);
  assert.equal(validateStrongPassword("alllowercase123!").ok, false);
  assert.equal(validateStrongPassword("Password123!").ok, false);
  assert.equal(validateStrongPassword("Correct-Horse-Battery-99!").ok, true);
});

test("TOTP secret generation, 6-digit verification, and recovery code hashing work", () => {
  const secret = generateTotpSecret();
  const now = Date.now();
  const counter = Math.floor(now / 1000 / 30);
  const code = generateTotpCode(secret, counter);

  assert.equal(verifyTotpCode(secret, code, now), true);
  assert.equal(verifyTotpCode(secret, "000000", now), false);

  const codes = generateRecoveryCodes(4);
  assert.equal(codes.length, 4);
  assert.notEqual(hashRecoveryCode(codes[0]), codes[0]);
});

test("Demo seed uses Hello World! and contains no Haven WordPress Plugin references", () => {
  const seedSrc = fs.readFileSync(path.resolve(process.cwd(), "src/db/seed.ts"), "utf8");
  assert.ok(seedSrc.includes("Hello World!"));
  assert.equal(seedSrc.toLowerCase().includes("haven"), false);
});

import { DELETE as deleteAccount } from "../src/app/api/security/account/route";
import { GET as listAdminUsers } from "../src/app/api/admin/users/route";

test("Unauthenticated requests to admin and account-deletion routes return 401/403", async () => {
  const adminRes = await listAdminUsers(new Request("http://localhost:3000/api/admin/users"));
  assert.equal(adminRes.status, 403);

  const delRes = await deleteAccount(
    new Request("http://localhost:3000/api/security/account", { method: "DELETE" })
  );
  assert.equal(delRes.status, 401);
});
