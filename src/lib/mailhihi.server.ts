import sanitize from "sanitize-html";

/**
 * MailHiHi's documented public integration: https://mailhihi.com/document
 * Only public domains and public, unlocked inboxes are supported.
 * No credentials, tokens or arbitrary upstream URLs are accepted from visitors.
 */
export const MAIL_PROVIDER = "MailHiHi" as const;
const DEFAULT_BASE_URL = "https://mailhihi.com";
const TIMEOUT_MS = 12_000;
const MAIL_OPERATION_TIMEOUT_MS = 20_000;
const MAX_PENDING_MAIL_OPERATIONS = 64;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const DOMAIN_CACHE_MS = 60_000;
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const USERNAME_PATTERN = USERNAME_RE;
const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const MESSAGE_ID_PATTERN = /^[1-9][0-9]{0,31}$/;

export type MailMessage = {
  id: string;
  subject: string;
  from: string;
  date: string;
};
export type MessageSummary = MailMessage;

export type MailRequest = { username: string; domain: string; id?: string };

export class MailProviderError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "MailProviderError";
    this.status = status;
  }
}

function providerBaseUrl(): string {
  const configured = process.env["MAIL_PROVIDER_BASE_URL"] || DEFAULT_BASE_URL;
  try {
    const url = new URL(configured);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.pathname !== "/" && url.pathname !== "")
    ) {
      throw new Error("Invalid provider origin");
    }
    return url.origin;
  } catch {
    throw new MailProviderError("O serviço de e-mail não está configurado corretamente.", 503);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProviderJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new MailProviderError("O provedor retornou uma resposta inválida. Tente novamente.");
  }
}

function providerTimeout(): MailProviderError {
  return new MailProviderError("O provedor demorou para responder. Tente novamente.", 504);
}

/** A caller can stop waiting for a shared domain request without cancelling other callers. */
async function withinOperation<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    void pending.catch(() => {});
    throw providerTimeout();
  }
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(providerTimeout());
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([pending, aborted]);
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}

async function requestProvider(
  path: string,
  init?: RequestInit,
  operationSignal?: AbortSignal,
): Promise<string> {
  if (operationSignal?.aborted) throw providerTimeout();
  const controller = new AbortController();
  const abort = () => controller.abort();
  operationSignal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await withinOperation(
      fetch(new URL(path, providerBaseUrl()), {
        ...init,
        redirect: "manual",
        cache: "no-store",
        signal: controller.signal,
        headers: { Accept: "application/json, text/html;q=0.9", ...init?.headers },
      }),
      controller.signal,
    );
    if (response.status === 429) {
      throw new MailProviderError(
        "Muitas solicitações. Aguarde alguns segundos e tente novamente.",
        429,
      );
    }
    if (!response.ok) {
      throw new MailProviderError(
        "O provedor de e-mail está indisponível. Tente novamente em instantes.",
      );
    }
    if (Number(response.headers.get("Content-Length")) > MAX_RESPONSE_BYTES) {
      throw new MailProviderError("Esta mensagem excede o tamanho permitido para leitura.", 413);
    }
    if (!response.body) return "";
    const reader = response.body["getReader"]();
    const decoder = new TextDecoder();
    let length = 0;
    let result = "";
    try {
      while (true) {
        const { value, done } = await withinOperation(reader.read(), controller.signal);
        if (done) break;
        length += value.byteLength;
        if (length > MAX_RESPONSE_BYTES) {
          void reader.cancel().catch(() => {});
          throw new MailProviderError(
            "Esta mensagem excede o tamanho permitido para leitura.",
            413,
          );
        }
        result += decoder.decode(value, { stream: true });
      }
      return result + decoder.decode();
    } finally {
      // Cancellation is best effort; a broken upstream stream must not hold the deadline open.
      if (controller.signal.aborted) void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  } catch (error) {
    if (error instanceof MailProviderError) throw error;
    if (controller.signal.aborted) {
      throw providerTimeout();
    }
    throw new MailProviderError(
      "Não foi possível conectar ao provedor de e-mail. Tente novamente.",
    );
  } finally {
    clearTimeout(timeout);
    operationSignal?.removeEventListener("abort", abort);
  }
}

let domainCache: { baseUrl: string; expires: number; domains: string[] } | undefined;
let domainRequest: { baseUrl: string; pending: Promise<string[]> } | undefined;

export async function getMailDomains(): Promise<string[]> {
  const baseUrl = providerBaseUrl();
  if (domainCache?.baseUrl === baseUrl && domainCache.expires > Date.now())
    return [...domainCache.domains];
  if (domainRequest?.baseUrl === baseUrl) return [...(await domainRequest.pending)];
  const pending = (async () => {
    const data = parseProviderJson(await requestProvider("/api/domain_list"));
    if (!isRecord(data) || data["status"] !== "success" || !Array.isArray(data["data"])) {
      throw new MailProviderError(
        "Não foi possível carregar os domínios de e-mail. Tente novamente.",
      );
    }
    const domains = [
      ...new Set(
        data["data"].flatMap((item: unknown) => {
          if (!isRecord(item) || typeof item["domain_name"] !== "string") return [];
          const domain = item["domain_name"].toLowerCase();
          return DOMAIN_PATTERN.test(domain) ? [domain] : [];
        }),
      ),
    ];
    if (!domains.length)
      throw new MailProviderError("Nenhum domínio está disponível no momento.", 503);
    domainCache = { baseUrl, domains, expires: Date.now() + DOMAIN_CACHE_MS };
    return domains;
  })();
  domainRequest = { baseUrl, pending };
  try {
    return [...(await pending)];
  } finally {
    if (domainRequest?.pending === pending) domainRequest = undefined;
  }
}

export function parseMailRequest(body: unknown): MailRequest {
  if (
    !isRecord(body) ||
    typeof body["username"] !== "string" ||
    !USERNAME_PATTERN.test(body["username"])
  ) {
    throw new MailProviderError(
      "Use de 1 a 64 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.",
      400,
    );
  }
  if (typeof body["domain"] !== "string" || !DOMAIN_PATTERN.test(body["domain"])) {
    throw new MailProviderError("Selecione um domínio de e-mail válido.", 400);
  }
  const request: MailRequest = { username: body["username"], domain: body["domain"] };
  if (body["id"] !== undefined) {
    const id =
      typeof body["id"] === "number" && Number.isSafeInteger(body["id"])
        ? String(body["id"])
        : body["id"];
    if (typeof id !== "string" || !MESSAGE_ID_PATTERN.test(id)) {
      throw new MailProviderError("O identificador da mensagem é inválido.", 400);
    }
    request.id = id;
  }
  return request;
}

function checkProviderError(data: Record<string, unknown>): void {
  if (data["error"] === "locked" || data["error"] === "Auth_Token") {
    throw new MailProviderError(
      "Esta caixa não está disponível para acesso público. Gere outro endereço.",
      403,
    );
  }
  if (data["error"])
    throw new MailProviderError(
      "Não foi possível abrir esta caixa de e-mail. Tente outro endereço.",
    );
}

type MailResult = { messages: MailMessage[] } | { html: string };
// This coalesces only simultaneous identical reads in this worker. No inbox or
// message content remains cached once the operation settles, and it is not a
// replacement for a distributed rate limit at the deployment edge.
const pendingMail = new Map<string, Promise<MailResult>>();

export async function readMail(body: unknown): Promise<MailResult> {
  const request = parseMailRequest(body);
  const key = JSON.stringify([providerBaseUrl(), request.username, request.domain, request.id]);
  const existing = pendingMail.get(key);
  if (existing) return existing;
  if (pendingMail.size >= MAX_PENDING_MAIL_OPERATIONS) {
    throw new MailProviderError(
      "Muitas solicitações. Aguarde alguns segundos e tente novamente.",
      429,
    );
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MAIL_OPERATION_TIMEOUT_MS);
  const pending = readMailOperation(request, controller.signal);
  pendingMail.set(key, pending);
  try {
    return await pending;
  } finally {
    clearTimeout(timeout);
    if (pendingMail.get(key) === pending) pendingMail.delete(key);
  }
}

async function readMailOperation(request: MailRequest, signal: AbortSignal): Promise<MailResult> {
  if (signal.aborted) throw providerTimeout();
  const domains = await withinOperation(getMailDomains(), signal);
  if (!domains.includes(request.domain)) {
    throw new MailProviderError("Este domínio não está disponível. Selecione outro domínio.", 400);
  }
  if (request.id) {
    // Never allow an upstream message ID to be used to read a different inbox.
    const inbox = await readMailOperation(
      { username: request.username, domain: request.domain },
      signal,
    );
    if (!("messages" in inbox) || !inbox.messages.some((message) => message.id === request.id)) {
      throw new MailProviderError("Esta mensagem não está disponível nesta caixa de e-mail.", 404);
    }
  }
  const form = new URLSearchParams({ username: request.username, domain: request.domain });
  if (request.id) form.set("id", request.id);
  const text = await requestProvider(
    "/messages",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    },
    signal,
  );
  if (request.id) {
    // The provider returns a JSON string for message detail. Its own frontend
    // uses response.json(). Raw HTML is also accepted for compatible providers.
    let html = text;
    try {
      const decoded: unknown = JSON.parse(text);
      if (isRecord(decoded)) {
        checkProviderError(decoded);
        throw new MailProviderError("Não foi possível ler o conteúdo desta mensagem.");
      }
      if (typeof decoded !== "string")
        throw new MailProviderError("Esta mensagem não possui conteúdo disponível.", 404);
      html = decoded;
    } catch (error) {
      if (error instanceof MailProviderError) throw error;
      // A non-JSON body is valid only for the documented HTML response.
      if (!text.trim().startsWith("<"))
        throw new MailProviderError("O provedor retornou uma mensagem inválida.");
    }
    if (!html.trim())
      throw new MailProviderError("Esta mensagem não possui conteúdo disponível.", 404);
    return { html: sanitizeHtml(html) };
  }
  const data = parseProviderJson(text);
  if (!isRecord(data))
    throw new MailProviderError("O provedor retornou uma lista de mensagens inválida.");
  checkProviderError(data);
  if (!Array.isArray(data["result"]))
    throw new MailProviderError("Não foi possível atualizar esta caixa de e-mail.");
  const messages: MailMessage[] = data["result"].flatMap((item: unknown) => {
    if (!isRecord(item)) return [];
    const id =
      typeof item["id"] === "number" && Number.isSafeInteger(item["id"])
        ? String(item["id"])
        : item["id"];
    if (typeof id !== "string" || !MESSAGE_ID_PATTERN.test(id)) return [];
    return [
      {
        id,
        subject:
          typeof item["subject"] === "string" ? item["subject"].slice(0, 2000) : "(Sem assunto)",
        from:
          typeof item["from"] === "string" ? item["from"].slice(0, 2000) : "Remetente desconhecido",
        date: typeof item["date"] === "string" ? item["date"].slice(0, 100) : "",
      },
    ];
  });
  return { messages };
}

/** A parser-based server boundary, in addition to client DOMPurify and iframe CSP. */
export function sanitizeHtml(html: string): string {
  return sanitize(html, {
    allowedTags: [...sanitize.defaults.allowedTags, "h1", "h2", "del", "ins"],
    allowedAttributes: {
      "*": ["style", "title", "dir", "lang"],
      a: ["href", "title"],
      td: ["colspan", "rowspan", "align"],
      th: ["colspan", "rowspan", "align", "scope"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    allowedStyles: {
      "*": {
        color: [/^(?:#[a-f0-9]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i],
        "background-color": [/^(?:#[a-f0-9]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i],
        "font-size": [/^\d+(?:\.\d+)?(?:px|em|rem|pt|%)$/],
        "font-weight": [/^(?:normal|bold|bolder|lighter|[1-9]00)$/],
        "font-style": [/^(?:normal|italic|oblique)$/],
        "text-align": [/^(?:left|right|center|justify|start|end)$/],
        "text-decoration": [/^(?:none|underline|line-through|overline)$/],
        "line-height": [/^\d+(?:\.\d+)?(?:px|em|rem|pt|%)?$/],
        "white-space": [/^(?:normal|pre|pre-wrap|pre-line|break-spaces)$/],
        "border-collapse": [/^(?:collapse|separate)$/],
        "vertical-align": [/^(?:top|middle|bottom|baseline)$/],
        padding: [/^\d+(?:\.\d+)?(?:px|em|rem|pt|%)(?:\s+\d+(?:\.\d+)?(?:px|em|rem|pt|%)){0,3}$/],
        width: [/^\d+(?:\.\d+)?(?:px|em|rem|pt|%)$/],
        "max-width": [/^\d+(?:\.\d+)?(?:px|em|rem|pt|%)$/],
      },
    },
  });
}

// Compatibility for the initial Lovable components and their server functions.
export const fetchDomains = getMailDomains;
export async function assertAddress(username: string, domain: string) {
  const address = parseMailRequest({ username, domain });
  if (!(await getMailDomains()).includes(address.domain)) {
    throw new MailProviderError("Este domínio não está disponível. Selecione outro domínio.", 400);
  }
  return { username: address.username, domain: address.domain };
}
export async function fetchMessages(username: string, domain: string): Promise<MailMessage[]> {
  const result = await readMail({ username, domain });
  return "messages" in result ? result.messages : [];
}
export async function fetchMessage(username: string, domain: string, id: string) {
  const result = await readMail({ username, domain, id });
  return { id, subject: "", from: "", date: "", html: "html" in result ? result.html : "" };
}

export function mailJson(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      ...(status === 429 ? { "Retry-After": "15" } : {}),
    },
  });
}

export function mailErrorResponse(error: unknown): Response {
  return error instanceof MailProviderError
    ? mailJson({ error: error.message }, error.status)
    : mailJson({ error: "Ocorreu um erro ao acessar o serviço de e-mail. Tente novamente." }, 500);
}
