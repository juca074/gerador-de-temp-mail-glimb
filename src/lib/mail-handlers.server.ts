import { authorizeApiRequest } from "./api-auth.server";
import {
  getMailDomains,
  MAIL_PROVIDER,
  MailProviderError,
  mailErrorResponse,
  mailJson,
  readMail,
} from "./mailhihi.server";

const MAX_REQUEST_BYTES = 2048;

/** Limit the stream, including requests which omit or forge Content-Length. */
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
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > MAX_REQUEST_BYTES) {
          await reader.cancel();
          throw new MailProviderError("A solicitação excede o tamanho permitido.", 413);
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } finally {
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
    return mailJson({ domains: await getMailDomains(), provider: MAIL_PROVIDER });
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
    return mailJson(await readMail(await readMailJson(request)));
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
    const result = await readMail({ username, domain, ...(id ? { id } : {}) });
    return "html" in result
      ? mailJson({ message: { id, html: result.html } })
      : mailJson({ address, messages: result.messages });
  } catch (error) {
    return mailErrorResponse(error);
  }
}
