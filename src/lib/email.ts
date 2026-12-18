import "server-only";
import { getEnv } from "./cf";

type Mail = { to: string; subject: string; html: string; text?: string };

/** Sends through Resend. Without RESEND_API_KEY the email is logged (local dev). */
export async function sendEmail(mail: Mail) {
  const env = getEnv();
  if (!env.RESEND_API_KEY) {
    console.log(`[email:dev] to=${mail.to} subject=${mail.subject}\n${mail.text ?? mail.html}`);
    return { ok: true, dev: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, ...mail }),
  });
  if (!res.ok) console.error("[email] Resend error", res.status, await res.text());
  return { ok: res.ok, dev: false };
}

export function emailLayout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table width="100%" style="max-width:560px;background:#fff;border-radius:16px;padding:32px">
  <tr><td style="font-size:20px;font-weight:800;color:#6d28d9;padding-bottom:16px">JustGrabOn</td></tr>
  <tr><td><h1 style="font-size:22px;margin:0 0 16px">${title}</h1>${body}</td></tr>
  <tr><td style="padding-top:24px;font-size:12px;color:#64748b">You received this email because of an account or purchase at JustGrabOn.</td></tr>
  </table></td></tr></table></body></html>`;
}

export function button(href: string, label: string) {
  return `<a href="${href}" style="display:inline-block;background:#6d28d9;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">${label}</a>`;
}
