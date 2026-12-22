import { authorizeApiRequest } from "./api-auth.server";
import {
  getMailDomains,
  MAIL_PROVIDER,
  MailProviderError,
  mailErrorResponse,
  mailJson,
  parseMailRequest,
  readMail,
} from "./mailhihi.server";
import {
  isInboundDomain,
  parseProviderTime,
  readInboundMail,
  withInboundDomains,
} from "./inbound-mail.server";

/**
 * Own domains are read from our database; every other domain goes to the provider.
 * `since` (own domains only) keeps the every-second check down to the newer messages.
 */
function readAnyMail(body: unknown) {
  const fields =
    typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  return isInboundDomain(fields["domain"])
    ? readInboundMail(parseMailRequest(body), parseProviderTime(fields["since"]))
    : readMail(body);
}

const MAX_REQUEST_BYTES = 2048;
const REQUEST_BODY_TIMEOUT_MS = 5000;

/** Limit bytes and total read time, including slow or unclosed request streams. */
export async function readMailJson(request: Request): Promise<unknown> {
  if (
    request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  ) {
    throw new MailProviderError("Envie os dados no formato JSON.", 415);
  }
  if (Number(request.headers.get("Content-Length")) > MAX_REQUEST_BYTES) {
    throw new MailProviderError("A solicitação excede o tamanho permitido.", 413);
  }
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let length = 0;
  if (reader) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new MailProviderError("O envio da solicitação demorou demais. Tente novamente.", 408),
          ),
        REQUEST_BODY_TIMEOUT_MS,
      );
    });
    try {
      while (true) {
        const { done, value } = await Promise.race([reader.read(), deadline]);
        if (done) break;
        length += value.byteLength;
        if (length > MAX_REQUEST_BYTES) {
          throw new MailProviderError("A solicitação excede o tamanho permitido.", 413);
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } catch (error) {
      // A hostile stream's cancel hook may never settle; do not wait for it.
      void reader.cancel().catch(() => {});
      throw error;
    } finally {
      clearTimeout(timer);
      reader.releaseLock();
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new MailProviderError("Os dados da solicitação são inválidos.", 400);
  }
}

export async function domainsResponse(request?: Request, authenticated = false): Promise<Response> {
  try {
    if (authenticated && request) {
      const denied = await authorizeApiRequest(request);
      if (denied) return denied;
    }
    return mailJson({
      domains: withInboundDomains(await getMailDomains()),
      provider: MAIL_PROVIDER,
    });
  } catch (error) {
    return mailErrorResponse(error);
  }
}

export async function mailResponse(request: Request, authenticated = false): Promise<Response> {
  try {
    if (authenticated) {
      const denied = await authorizeApiRequest(request);
      if (denied) return denied;
    }
    return mailJson(await readAnyMail(await readMailJson(request)));
  } catch (error) {
    return mailErrorResponse(error);
  }
}

/** Keep the initial Lovable URL working while the original documented API is restored. */
export async function legacyMessagesResponse(request: Request): Promise<Response> {
  try {
    const denied = await authorizeApiRequest(request);
    if (denied) return denied;
    const url = new URL(request.url);
    const address = url.searchParams.get("address") ?? "";
    const parts = address.split("@");
    if (parts.length !== 2)
      throw new MailProviderError("Informe um endereço de e-mail válido.", 400);
    const [username, domain] = parts;
    const id = url.searchParams.get("id");
    const result = await readAnyMail({ username, domain, ...(id ? { id } : {}) });
    return "html" in result
      ? mailJson({ message: { id, html: result.html } })
      : mailJson({ address, messages: result.messages });
  } catch (error) {
    return mailErrorResponse(error);
  }
}

// The keyed API is called from other origins (the browser extension). Identity is the
// Bearer key only, never cookies, so any origin may call it.
const API_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "Retry-After",
  "Access-Control-Max-Age": "86400",
};

export async function withApiCors(pending: Response | Promise<Response>): Promise<Response> {
  const response = await pending;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(API_CORS_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

export function apiPreflightResponse(): Response {
  return new Response(null, { status: 204, headers: API_CORS_HEADERS });
}
