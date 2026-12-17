/**
 * Password rules shared by the browser (live meter) and the server (final check).
 * Minimum length is 10. The strength check has three outcomes:
 *   low      -> NOT allowed (too short, very common, repeated or sequential characters)
 *   balanced -> allowed
 *   good     -> allowed
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 256;

export type PasswordLevel = "low" | "balanced" | "good";
export type PasswordStrength = { level: PasswordLevel; allowed: boolean; label: string; hint: string; percent: number };

const COMMON = new Set([
  "123456", "1234567", "12345678", "123456789", "1234567890", "111111", "000000", "121212", "654321",
  "password", "password1", "passw0rd", "qwerty", "qwerty123", "qwertyuiop", "abc123", "abcdef", "iloveyou",
  "admin", "admin123", "letmein", "welcome", "monkey", "dragon", "football", "noizycheat", "noizy123", "freefire",
]);

function isRepeated(p: string) { return /^(.)\1+$/.test(p); }
function isSequential(p: string) {
  const s = p.toLowerCase();
  if (s.length < 6) return false;
  let up = true, down = true;
  for (let i = 1; i < s.length; i++) {
    const d = s.charCodeAt(i) - s.charCodeAt(i - 1);
    if (d !== 1) up = false;
    if (d !== -1) down = false;
  }
  return up || down;
}

export function passwordStrength(password: string): PasswordStrength {
  const p = password ?? "";
  const low = (hint: string): PasswordStrength => ({ level: "low", allowed: false, label: "Low", hint, percent: p.length ? 25 : 0 });
  if (!p.length) return low(`Use at least ${PASSWORD_MIN_LENGTH} characters.`);
  if (p.length < PASSWORD_MIN_LENGTH) return low(`Too short — use at least ${PASSWORD_MIN_LENGTH} characters.`);
  if (p.length > PASSWORD_MAX_LENGTH) return low(`Too long — maximum ${PASSWORD_MAX_LENGTH} characters.`);
  if (COMMON.has(p.toLowerCase())) return low("This password is too common. Choose something less guessable.");
  if (isRepeated(p)) return low("Do not repeat one character. Mix letters and numbers.");
  if (isSequential(p)) return low("Avoid simple sequences like 123456 or abcdef.");

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length;
  const lengthPoints = p.length >= 12 ? 3 : p.length >= 8 ? 2 : 1;
  const score = lengthPoints + Math.max(0, classes - 1);
  if (score < 2) return low("Too simple — add a number, a capital letter or more characters.");
  if (score >= 4) return { level: "good", allowed: true, label: "Good", hint: "Strong password.", percent: 100 };
  return { level: "balanced", allowed: true, label: "Balanced", hint: "OK. Add more characters or symbols to make it stronger.", percent: 65 };
}
