const COMMON_PASSWORDS = new Set([
  "password123!",
  "admin123456!",
  "qwerty123456!",
  "letmein12345!",
  "welcome12345!",
  "capsule12345!",
]);

export function validateStrongPassword(password: string): { ok: boolean; error?: string } {
  if (password.length < 12) {
    return { ok: false, error: "Password must be at least 12 characters." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password must be at most 128 characters." };
  }
  if (!/[A-Z]/.test(password)) {
    return { ok: false, error: "Password must include at least one uppercase letter." };
  }
  if (!/[a-z]/.test(password)) {
    return { ok: false, error: "Password must include at least one lowercase letter." };
  }
  if (!/[0-9]/.test(password)) {
    return { ok: false, error: "Password must include at least one number." };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { ok: false, error: "Password must include at least one special character." };
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return { ok: false, error: "Password is too common. Choose a stronger passphrase." };
  }
  return { ok: true };
}
