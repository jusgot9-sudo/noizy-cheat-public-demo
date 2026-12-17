/** One branded e-mail layout for every message the store sends (HTML + plain-text twin). */
const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type EmailContent = {
  /** Hidden preview line shown by inboxes next to the subject. */
  preheader: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  /** One-time code shown in a box (e.g. account deletion). */
  code?: string;
  /** Small grey print at the bottom. */
  footnote?: string;
};

export function renderEmail(content: EmailContent): { html: string; text: string } {
  const { preheader, heading, paragraphs, button, code, footnote } = content;
  const body = paragraphs.map(p => `<p style="margin:0 0 14px;color:#c4c4c4;font-size:15px;line-height:1.6">${esc(p)}</p>`).join("");
  const btn = button
    ? `<p style="text-align:center;margin:28px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#ef4444;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:10px">${esc(button.label)}</a></p><p style="margin:0 0 14px;color:#8b8b8b;font-size:12px;line-height:1.5;word-break:break-all">If the button does not work, copy this link into your browser:<br>${esc(button.url)}</p>`
    : "";
  const codeBox = code
    ? `<p style="margin:26px 0;text-align:center"><strong style="display:inline-block;background:#080808;border:1px solid #ef4444;border-radius:10px;padding:14px 24px;font:700 28px monospace;letter-spacing:8px;color:#ffffff">${esc(code)}</strong></p>`
    : "";
  const note = footnote ? `<p style="margin:18px 0 0;font-size:12px;color:#8b8b8b;line-height:1.5">${esc(footnote)}</p>` : "";
  const html =
    `<!doctype html><html><body style="margin:0;background:#080808">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}</div>` +
    `<div style="background:#080808;padding:36px 16px;font-family:Arial,Helvetica,sans-serif;color:#f5f3ef">` +
    `<div style="max-width:520px;margin:auto;background:#111111;border:1px solid #343434;border-radius:18px;padding:30px">` +
    `<div style="font-size:22px;font-weight:800;letter-spacing:4px">NOIZY <span style="color:#ef4444">CHEAT</span></div>` +
    `<h1 style="font-size:24px;margin:26px 0 12px;color:#ffffff">${esc(heading)}</h1>${body}${btn}${codeBox}${note}` +
    `</div></div></body></html>`;
  const text = [
    heading,
    "",
    ...paragraphs,
    ...(button ? ["", `${button.label}: ${button.url}`] : []),
    ...(code ? ["", `Code: ${code}`] : []),
    ...(footnote ? ["", footnote] : []),
    "",
    "— NOIZY CHEAT",
  ].join("\n");
  return { html, text };
}

export function verifyEmailContent(url: string): EmailContent {
  return {
    preheader: "Open the secure link to finish setting up your account.",
    heading: "Verify your email",
    paragraphs: ["Tap the button below to verify your email and finish setting up your NOIZY CHEAT account.", "This secure link expires in 10 minutes and can be used once."],
    button: { label: "Verify email", url },
    footnote: "No password is included in this email. If you did not request this, you can ignore it.",
  };
}

export function resetPasswordContent(url: string): EmailContent {
  return {
    preheader: "Choose a new password. The link expires in 10 minutes.",
    heading: "Reset your password",
    paragraphs: ["Use the secure button below to choose a new password. The link expires in 10 minutes and works only once."],
    button: { label: "Reset password", url },
    footnote: "If you did not request this, ignore this email. Your password will not change unless the link is used.",
  };
}

export function deleteAccountContent(code: string): EmailContent {
  return {
    preheader: "Your one-time code to confirm account deletion.",
    heading: "Confirm account deletion",
    paragraphs: ["Enter this one-time code on the website to permanently delete your account. This cannot be undone.", "The code expires in 10 minutes."],
    code,
    footnote: "If you did not request this, ignore this email and do not share the code with anyone.",
  };
}
