import {
  INBOUND_DOMAINS,
  isInboundDomain,
  providerTime,
  readBodyBytes,
  readInboundMail,
} from "./inbound-mail.server";
import { MailProviderError, parseMailRequest } from "./mailhihi.server";

/**
 * Glimb Mail's own domains in the same request/response format as the MailHiHi API
 * (https://mailhihi.com/document), so a panel built for that API can point here.
 */
const MAX_REQUEST_BYTES = 2048;
const HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });

export function compatPreflightResponse(): Response {
  return new Response(null, { status: 204, headers: HEADERS });
}

export function compatDomainListResponse(): Response {
  return json({
    status: "success",
    data: INBOUND_DOMAINS.map((domain_name) => ({ domain_name })),
  });
}

function field(fields: Record<string, unknown>, name: string): string | undefined {
  const value = fields[name];
  if (typeof value === "string") return value;
  return typeof value === "number" ? String(value) : undefined;
}

async function readFields(request: Request): Promise<Record<string, unknown>> {
  const text = new TextDecoder().decode(await readBodyBytes(request, MAX_REQUEST_BYTES));
  const type = request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
  if (type === "application/json") {
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed))
        return parsed as Record<string, unknown>;
    } catch {
      // Reported below as invalid input.
    }
    throw new MailProviderError("invalid_request", 400);
  }
  return Object.fromEntries(new URLSearchParams(text));
}

export async function compatMessagesResponse(request: Request): Promise<Response> {
  try {
    const fields = await readFields(request);
    const domain = field(fields, "domain")?.trim().toLowerCase();
    if (!isInboundDomain(domain)) return json({ error: "invalid_domain" }, 400);
    const id = field(fields, "id");
    let mail;
    try {
      mail = parseMailRequest({
        username: field(fields, "username")?.trim().toLowerCase(),
        domain,
        ...(id ? { id } : {}),
      });
    } catch {
      return json({ error: id ? "invalid_id_or_username" : "invalid_username" }, 400);
    }
    const update = field(fields, "update");
    const since =
      update && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(update)
        ? new Date(`${update.replace(" ", "T")}Z`)
        : undefined;
    const serverTime = providerTime(Date.now());
    const result = await readInboundMail(
      mail,
      since && !Number.isNaN(since.getTime()) ? since : undefined,
    );
    // Like the provider: the detail call answers with the HTML as a JSON string.
    return "html" in result
      ? json(result.html)
      : json({ result: result.messages, server_time: serverTime });
  } catch (error) {
    if (error instanceof MailProviderError)
      return json({ error: error.status === 404 ? "not_found" : error.message }, error.status);
    return json({ error: "unavailable" }, 500);
  }
}
