import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordStrength } from "../shared/password";
const scrypt = promisify(scryptCb);
export function hashHex(value: string) { return createHash("sha256").update(value).digest("hex"); }

const requestRateBuckets = new Map<string, number[]>();
/** Process-local abuse guard. Deploy Cloudflare/WAF limits as well for multi-instance enforcement. */
export function consumeRequestLimit(key: string, maximum: number, windowMs: number, now = Date.now()) {
  const cutoff = now - windowMs;
  const recent = (requestRateBuckets.get(key) || []).filter(timestamp => timestamp > cutoff);
  if (recent.length >= maximum) {
    requestRateBuckets.set(key, recent);
    return { allowed: false, retryAfterMs: Math.max(1, recent[0]! + windowMs - now) };
  }
  recent.push(now);
  requestRateBuckets.set(key, recent);
  if (requestRateBuckets.size > 20_000) {
    const globalCutoff = now - 60 * 60_000;
    for (const [bucketKey, timestamps] of requestRateBuckets) {
      const active = timestamps.filter(timestamp => timestamp > globalCutoff);
      if (active.length) requestRateBuckets.set(bucketKey, active);
      else requestRateBuckets.delete(bucketKey);
    }
  }
  return { allowed: true, retryAfterMs: 0 };
}
export function validateAge(age: number) { return Number.isInteger(age) && age >= 13 && age <= 120; }
export async function passwordHash(password: string, salt = randomBytes(32).toString("hex")) {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) throw new Error(`Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`);
  const strength = passwordStrength(password);
  if (!strength.allowed) throw new Error(`Password is too weak. ${strength.hint}`);
  const out = await scrypt(password, salt, 64) as Buffer;
  return { salt, hash: out.toString("hex") };
}
export async function verifyPassword(password: string, salt: string, expectedHex: string) {
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function createEmailCode() { return String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, "0"); }
export function createVerifyLinkToken(customerId: number) {
  const key = process.env.MANUS_JWT_SECRET;
  if (!key) throw new Error("Email verification service is not configured");
  const payload = Buffer.from(`${customerId}.${Date.now() + 10 * 60_000}.${randomBytes(24).toString("base64url")}`).toString("base64url");
  const sig = createHmac("sha256", key).update(`noizy-verify-link:v1:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}
export function verifyVerifyLinkToken(token: string) {
  const key = process.env.MANUS_JWT_SECRET;
  if (!key || token.length > 512) return null;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra) return null;
  const expected = createHmac("sha256", key).update(`noizy-verify-link:v1:${payload}`).digest();
  let actual: Buffer;
  try { actual = Buffer.from(sig, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const decoded = Buffer.from(payload, "base64url").toString("utf8").split(".");
    const id = Number(decoded[0]), expires = Number(decoded[1]);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isFinite(expires) || expires <= Date.now()) return null;
    return id;
  } catch { return null; }
}
export function createPasswordResetToken(customerId: number, passwordHash: string) {
  const key = process.env.MANUS_JWT_SECRET;
  if (!key) throw new Error("Password reset service is not configured");
  const payload = Buffer.from(`${customerId}.${Date.now() + 10 * 60_000}.${hashHex(passwordHash)}.${randomBytes(24).toString("base64url")}`).toString("base64url");
  const sig = createHmac("sha256", key).update(`noizy-password-reset:v1:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}
export function verifyPasswordResetToken(token: string) {
  const key = process.env.MANUS_JWT_SECRET;
  if (!key || token.length > 512) return null;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra) return null;
  const expected = createHmac("sha256", key).update(`noizy-password-reset:v1:${payload}`).digest();
  const actual = Buffer.from(sig, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const parts = Buffer.from(payload, "base64url").toString("utf8").split(".");
  const id = Number(parts[0]), expires = Number(parts[1]), credential = parts[2];
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isFinite(expires) || expires <= Date.now() || !/^[a-f0-9]{64}$/.test(credential || "")) return null;
  return { customerId: id, credentialHash: credential! };
}
export function hashCode(email: string, purpose: string, code: string) {
  const masterKey = process.env.MANUS_JWT_SECRET;
  if (!masterKey) throw new Error("Email verification service is not configured");
  const pepper = createHmac("sha256", masterKey)
    .update("noizy-cheat:customer-email-code:v1")
    .digest();
  return createHmac("sha256", pepper)
    .update(`${email.toLowerCase()}|${purpose}|${code}`)
    .digest("hex");
}
export async function verifyTurnstile(token: string, remoteIp?: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ secret, response: token, ...(remoteIp ? { remoteip: remoteIp } : {}) }), signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return false;
    return (await response.json() as { success?: boolean }).success === true;
  } catch { return false; }
}
export type EmailFailureReason =
  | "not_configured" | "bad_sender" | "unauthorized" | "domain_not_verified"
  | "recipient_restricted" | "rate_limited" | "provider_down" | "network" | "rejected";

/** Thrown when an e-mail could not be delivered. `hint` is plain-language and safe to show to admins only. */
export class EmailDeliveryError extends Error {
  constructor(public reason: EmailFailureReason, public hint: string, public detail = "") {
    super("Email delivery service is unavailable");
    this.name = "EmailDeliveryError";
  }
}

const FREE_MAIL = new Set(["gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "icloud.com", "proton.me", "protonmail.com", "aol.com"]);
const senderAddress = (from: string) => (/<([^>]+)>/.exec(from)?.[1] ?? from).trim();

/** Static checks of the e-mail environment variables, in plain language (no network call, no secrets). */
export function emailConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const problems: string[] = [];
  const key = env.RESEND_API_KEY?.trim();
  const from = env.CUSTOMER_EMAIL_FROM?.trim();
  if (!key) problems.push("RESEND_API_KEY is not set. Create an API key in your Resend dashboard and add it to the server settings.");
  else if (!key.startsWith("re_")) problems.push("RESEND_API_KEY does not look like a Resend key (it should start with re_).");
  if (!from) problems.push("CUSTOMER_EMAIL_FROM is not set. Example: NOIZY CHEAT <support@your-domain.com>");
  else {
    const address = senderAddress(from);
    const domain = address.split("@")[1]?.toLowerCase() ?? "";
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) problems.push("CUSTOMER_EMAIL_FROM is not a valid address. Use: NOIZY CHEAT <support@your-domain.com>");
    else if (FREE_MAIL.has(domain)) problems.push(`CUSTOMER_EMAIL_FROM uses ${domain}. Resend cannot send from a free mail address (Gmail, Yahoo, Outlook...). Use an address on your OWN domain and verify that domain in Resend (DNS records).`);
    else if (domain === "resend.dev") problems.push("CUSTOMER_EMAIL_FROM uses resend.dev, which only delivers to your own Resend account e-mail. Verify your own domain in Resend to reach customers.");
  }
  const origin = env.PUBLIC_ORIGIN?.trim();
  if (!origin) problems.push("PUBLIC_ORIGIN is not set, so links in e-mails use the default website address. Set it to your real https:// website address.");
  return problems;
}

/** Writes any e-mail setup problem to the server log once at start-up. */
export function logEmailConfig() {
  const problems = emailConfigProblems();
  if (!problems.length) console.log("[Email] Configuration looks complete.");
  else for (const problem of problems) console.warn(`[Email] SETUP PROBLEM: ${problem}`);
}

function classifyFailure(status: number, detail: string): EmailDeliveryError {
  const text = detail.toLowerCase();
  if (status === 401 || text.includes("api key")) return new EmailDeliveryError("unauthorized", "Resend refused the API key. Create a new key in Resend and update RESEND_API_KEY.", detail);
  if (text.includes("not verified") || text.includes("verify your domain")) return new EmailDeliveryError("domain_not_verified", "The sender domain is not verified in Resend. Add the DNS records Resend shows for your domain and wait until it says Verified.", detail);
  if (text.includes("your own email") || text.includes("testing emails")) return new EmailDeliveryError("recipient_restricted", "Resend is in test mode: it only delivers to your own account e-mail. Verify your domain to send to customers.", detail);
  if (status === 422 || text.includes("invalid") && text.includes("from")) return new EmailDeliveryError("bad_sender", "Resend rejected the sender address. Check CUSTOMER_EMAIL_FROM (format: NOIZY CHEAT <support@your-domain.com>).", detail);
  if (status === 429) return new EmailDeliveryError("rate_limited", "Resend is rate-limiting this account (daily or per-second quota). Wait a little or upgrade the plan.", detail);
  if (status >= 500) return new EmailDeliveryError("provider_down", "Resend had a temporary problem. Try again in a few minutes.", detail);
  return new EmailDeliveryError("rejected", `Resend rejected the message (HTTP ${status}).`, detail);
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Sends one e-mail through Resend. Retries short outages (network, 429, 5xx) up to 3 times with the same
 * idempotency key, so a retry can never deliver the message twice. Throws EmailDeliveryError with a reason.
 */
export async function sendCustomerEmail(to: string, subject: string, text: string, html?: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim(), from = process.env.CUSTOMER_EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    const problems = emailConfigProblems().filter(p => p.startsWith("RESEND_API_KEY") || p.startsWith("CUSTOMER_EMAIL_FROM"));
    console.error("[Email] NOT SENT: RESEND_API_KEY and/or CUSTOMER_EMAIL_FROM is not set on the server.");
    throw new EmailDeliveryError("not_configured", problems.join(" ") || "E-mail is not configured on the server.");
  }
  const replyTo = process.env.SUPPORT_EMAIL?.trim();
  const body = JSON.stringify({
    from, to, subject, text,
    ...(html ? { html } : {}),
    ...(replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo) ? { reply_to: replyTo } : {}),
  });
  const idempotencyKey = randomBytes(16).toString("hex");
  let last: EmailDeliveryError | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "idempotency-key": idempotencyKey },
        body,
        signal: AbortSignal.timeout(12_000),
      });
      if (response.ok) return;
      // Resend explains the cause (e.g. "domain is not verified"). Never log the API key.
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      last = classifyFailure(response.status, detail);
      console.error(`[Email] NOT SENT (attempt ${attempt}/3): Resend returned ${response.status}: ${detail}`);
      if (last.reason !== "rate_limited" && last.reason !== "provider_down") break;
    } catch (error) {
      last = new EmailDeliveryError("network", "The server could not reach Resend (network problem or timeout).", error instanceof Error ? error.message : "unknown");
      console.error(`[Email] NOT SENT (attempt ${attempt}/3): could not reach Resend:`, last.detail);
    }
    if (attempt < 3) await sleep(attempt * 700);
  }
  throw last ?? new EmailDeliveryError("rejected", "The e-mail could not be sent.");
}

/** Minimum gap between two e-mails of the same kind to the same address. */
export const EMAIL_COOLDOWN_SECONDS = 60;
const lastEmailAt = new Map<string, number>();
/** Returns 0 and starts the cooldown, or the seconds still to wait. */
export function takeEmailCooldown(kind: string, email: string, seconds = EMAIL_COOLDOWN_SECONDS, now = Date.now()): number {
  const key = `${kind}:${email.trim().toLowerCase()}`;
  const last = lastEmailAt.get(key) ?? 0;
  const wait = Math.ceil((last + seconds * 1000 - now) / 1000);
  if (wait > 0) return wait;
  lastEmailAt.set(key, now);
  if (lastEmailAt.size > 5000) for (const [k, t] of lastEmailAt) if (t < now - 3_600_000) lastEmailAt.delete(k);
  return 0;
}
/** Gives the cooldown back when a send FAILED, so the person is not locked out for a minute by our error. */
export function releaseEmailCooldown(kind: string, email: string) { lastEmailAt.delete(`${kind}:${email.trim().toLowerCase()}`); }
export type ParsedAttachment = { fileName: string; mime: string; size: number; bytes: Buffer };
const SIGNATURES: Array<{ mime: string; match: (b: Buffer) => boolean }> = [
 { mime: "image/jpeg", match: b => b.length >= 3 && b[0]===0xff && b[1]===0xd8 && b[2]===0xff },
 { mime: "image/png", match: b => b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
 { mime: "image/webp", match: b => b.length>=12 && b.toString("ascii",0,4)==="RIFF" && b.toString("ascii",8,12)==="WEBP" },
 { mime: "image/gif", match: b => b.length>=6 && ["GIF87a","GIF89a"].includes(b.toString("ascii",0,6)) },
 { mime: "image/avif", match: b => b.length>=12 && b.toString("ascii",4,8)==="ftyp" && ["avif","avis"].includes(b.toString("ascii",8,12)) },
 { mime: "image/heic", match: b => b.length>=12 && b.toString("ascii",4,8)==="ftyp" && ["heic","heix","hevc","hevx","mif1"].includes(b.toString("ascii",8,12)) },
 { mime: "video/mp4", match: b => b.length>=12 && b.toString("ascii",4,8)==="ftyp" },
 { mime: "video/webm", match: b => b.length>=4 && b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])) },
 { mime: "audio/webm", match: b => b.length>=4 && b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])) },
 { mime: "audio/ogg", match: b => b.length>=4 && b.toString("ascii",0,4)==="OggS" },
 { mime: "audio/wav", match: b => b.length>=12 && b.toString("ascii",0,4)==="RIFF" && b.toString("ascii",8,12)==="WAVE" },
 { mime: "audio/mp4", match: b => b.length>=12 && b.toString("ascii",4,8)==="ftyp" },
 { mime: "audio/mpeg", match: b => b.length>=3 && (b.toString("ascii",0,3)==="ID3" || (b[0]===0xff && (b[1]!&0xe0)===0xe0)) },
];
export function parseAttachments(input: Array<{fileName:string;data:string}> = []): ParsedAttachment[] {
 if (input.length>5) throw new Error("Maximum 5 attachments");
 let total=0;
 const out=input.map(file=>{
  if (file.fileName.length<1 || file.fileName.length>180 || /[\\/\0-\x1f]/.test(file.fileName) || file.fileName==='.' || file.fileName==='..') throw new Error("Invalid attachment filename");
  const match=/^data:([\w.+-]+\/[\w.+-]+)(?:;[\w.+-]+=[\w.+-]+)*;base64,([A-Za-z0-9+/]*={0,2})$/i.exec(file.data);
  if (!match || match[2].length%4===1) throw new Error("Invalid attachment data URL");
  const bytes=Buffer.from(match[2],"base64");
  if (bytes.toString("base64").replace(/=+$/,'')!==match[2].replace(/=+$/,'')) throw new Error("Invalid Base64 attachment");
  if (!bytes.length || bytes.length>16*1024*1024) throw new Error("Attachment exceeds 16 MiB");
  const mime=match[1].toLowerCase();
  const signature=SIGNATURES.find(s=>s.mime===mime && s.match(bytes));
  if (!signature) throw new Error("Unsupported attachment MIME type or file signature");
  total+=bytes.length; return {fileName:file.fileName,mime,size:bytes.length,bytes};
 });
 if(total>25*1024*1024) throw new Error("Combined attachments exceed 25 MiB");
 return out;
}
export function safeEqualHex(a:string,b:string) { const x=Buffer.from(a,"hex"),y=Buffer.from(b,"hex"); return x.length===y.length && timingSafeEqual(x,y); }
