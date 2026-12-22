import PostalMime from "postal-mime";
import {
  MailProviderError,
  USERNAME_RE,
  mailErrorResponse,
  mailJson,
  sanitizeHtml,
  type MailMessage,
  type MailRequest,
} from "./mailhihi.server";

import { INBOUND_DOMAINS } from "./inbound-domains";

export { INBOUND_DOMAINS };

// Ed25519 public key of the receiving Worker. The private half exists only in that Worker.
const WORKER_PUBLIC_KEY = "9LIkiK1JG2u1w6mpigXleMHXqNffb6ON7j3mugR2Z6I=";
const MAX_EMAIL_BYTES = 1_000_000;
const MAX_CLOCK_SKEW_MS = 5 * 60_000;
const BODY_TIMEOUT_MS = 10_000;
const DB_TIMEOUT_MS = 8_000;
const RETENTION_MS = 7 * 24 * 60 * 60_000;
const MAILBOX_LIMIT = 50;

export type MailResult = { messages: MailMessage[] } | { html: string };

export function isInboundDomain(domain: unknown): domain is string {
  return typeof domain === "string" && INBOUND_DOMAINS.includes(domain);
}

export function withInboundDomains(domains: string[]): string[] {
  return [...new Set([...domains, ...INBOUND_DOMAINS])];
}

/** "YYYY-MM-DD HH:MM:SS" in UTC, the date format the provider API uses. */
export function providerTime(value: string | number | Date): string {
  return new Date(value).toISOString().slice(0, 19).replace("T", " ");
}

/** Parses the provider's "YYYY-MM-DD HH:MM:SS" (UTC); anything else is ignored. */
export function parseProviderTime(value: unknown): Date | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value))
    return undefined;
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Read at most `maxBytes`, bounded in time, whatever Content-Length claims. */
export async function readBodyBytes(request: Request, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new MailProviderError("A solicitação excede o tamanho permitido.", 413);
  if (Number(request.headers.get("Content-Length")) > maxBytes) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new MailProviderError("O envio da solicitação demorou demais.", 408)),
      BODY_TIMEOUT_MS,
    );
  });
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), deadline]);
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) throw tooLarge();
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function headerValue(request: Request, name: string): string | null {
  const raw = request.headers.get(name);
  if (!raw || raw.length > 1024) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function timeoutSignal(): AbortSignal {
  return AbortSignal.timeout(DB_TIMEOUT_MS);
}

/**
 * Webhook for the receiving Worker. The caller is proven by an Ed25519 signature over the
 * timestamp, envelope and body digest; nothing is stored for an unsigned or stale request.
 */
export async function inboundEmailResponse(
  request: Request,
  publicKey: string = WORKER_PUBLIC_KEY,
): Promise<Response> {
  try {
    const timestamp = request.headers.get("x-glimb-timestamp") ?? "";
    const recipient = headerValue(request, "x-glimb-recipient");
    const sender = headerValue(request, "x-glimb-sender") ?? "";
    const signature = fromBase64(request.headers.get("x-glimb-signature") ?? "");
    const key = fromBase64(publicKey);
    const denied = () => mailJson({ error: "unauthorized" }, 401);
    if (!/^\d{13}$/.test(timestamp) || !recipient || !signature || !key) return denied();
    if (Math.abs(Date.now() - Number(timestamp)) > MAX_CLOCK_SKEW_MS) return denied();
    const bytes = await readBodyBytes(request, MAX_EMAIL_BYTES);
    const digest = await sha256Hex(bytes);
    const verifyKey = await crypto.subtle.importKey("raw", key, { name: "Ed25519" }, false, [
      "verify",
    ]);
    const signed = new TextEncoder().encode(`${timestamp}\n${recipient}\n${sender}\n${digest}`);
    if (!(await crypto.subtle.verify({ name: "Ed25519" }, verifyKey, signature, signed)))
      return denied();

    const parts = recipient.toLowerCase().split("@");
    const [username, domain] = parts;
    if (parts.length !== 2 || !username || !USERNAME_RE.test(username) || !isInboundDomain(domain))
      return mailJson({ error: "address_not_accepted" }, 422);
    if (!bytes.byteLength) return mailJson({ error: "empty_message" }, 422);

    const email = await PostalMime.parse(bytes);
    const author = email.from;
    const from =
      author && "address" in author && author.address
        ? author.name
          ? `${author.name} <${author.address}>`
          : author.address
        : sender || "Remetente desconhecido";
    const html = sanitizeHtml(
      email.html?.trim()
        ? email.html
        : `<pre style="white-space: pre-wrap">${escapeHtml(email.text ?? "")}</pre>`,
    );
    const dedupeKey = await sha256Hex(new TextEncoder().encode(`${username}@${domain}\n${digest}`));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .rpc("store_inbound_message", {
        _domain: domain,
        _username: username,
        _sender: from.slice(0, 2000),
        _subject: (email.subject?.trim() || "(Sem assunto)").slice(0, 2000),
        _html: html,
        _dedupe_key: dedupeKey,
      })
      .abortSignal(timeoutSignal());
    if (error) {
      console.error("inbound mail store failed", error.code);
      return mailJson({ error: "storage_unavailable" }, 503);
    }
    return mailJson({ ok: true, result: data });
  } catch (error) {
    if (error instanceof MailProviderError) return mailErrorResponse(error);
    console.error("inbound mail failed", error instanceof Error ? error.name : "unknown");
    return mailJson({ error: "unavailable" }, 503);
  }
}

/** Reads an own-domain inbox from our database; `since` keeps only newer messages. */
export async function readInboundMail(request: MailRequest, since?: Date): Promise<MailResult> {
  if (!isInboundDomain(request.domain))
    throw new MailProviderError("Este domínio não está disponível. Selecione outro domínio.", 400);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const retention = new Date(Date.now() - RETENTION_MS);
  const cutoff = since && since > retention ? since : retention;
  const unavailable = () =>
    new MailProviderError("Não foi possível abrir esta caixa de e-mail. Tente novamente.", 503);
  if (request.id) {
    const id = Number(request.id);
    const missing = () =>
      new MailProviderError("Esta mensagem não está disponível nesta caixa de e-mail.", 404);
    if (!Number.isSafeInteger(id)) throw missing();
    // The inbox is part of the filter: an ID never opens another address's message.
    const { data, error } = await supabaseAdmin
      .from("inbound_messages")
      .select("html")
      .eq("id", id)
      .eq("domain", request.domain)
      .eq("username", request.username)
      .gte("received_at", retention.toISOString())
      .abortSignal(timeoutSignal())
      .maybeSingle();
    if (error) throw unavailable();
    if (!data) throw missing();
    return { html: data.html };
  }
  const { data, error } = await supabaseAdmin
    .from("inbound_messages")
    .select("id,subject,sender,received_at")
    .eq("domain", request.domain)
    .eq("username", request.username)
    .gte("received_at", cutoff.toISOString())
    .order("received_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(MAILBOX_LIMIT)
    .abortSignal(timeoutSignal());
  if (error) throw unavailable();
  return {
    messages: (data ?? []).map((row) => ({
      id: String(row.id),
      subject: row.subject,
      from: row.sender,
      date: providerTime(row.received_at),
    })),
  };
}
