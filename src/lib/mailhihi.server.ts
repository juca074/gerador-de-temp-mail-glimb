const BASE = "https://mailhihi.com";

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{0,39}$/;

export type MessageSummary = { id: string; subject: string; from: string; date: string };

export async function fetchDomains(): Promise<string[]> {
  const res = await fetch(`${BASE}/api/domain_list`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`Serviço de domínios indisponível (${res.status})`);
  const json = (await res.json()) as { data?: { domain_name?: string }[] };
  const list = (json["data"] ?? []).map((d) => String(d["domain_name"] ?? "").toLowerCase()).filter(Boolean);
  return Array.from(new Set(list));
}

async function post(params: Record<string, string>) {
  const res = await fetch(`${BASE}/messages`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(params).toString(),
  });
  if (!res.ok) throw new Error(`Serviço de e-mail indisponível (${res.status})`);
  return (await res.json()) as Record<string, unknown>;
}

export async function assertAddress(username: string, domain: string) {
  const u = username.toLowerCase();
  const d = domain.toLowerCase();
  if (!USERNAME_RE.test(u)) throw new Error("Nome de usuário inválido");
  const domains = await fetchDomains();
  if (!domains.includes(d)) throw new Error("Domínio não suportado");
  return { username: u, domain: d };
}

export async function fetchMessages(username: string, domain: string): Promise<MessageSummary[]> {
  const json = await post({ username, domain });
  const result = Array.isArray(json["result"]) ? json["result"] : [];
  return result.map((m: Record<string, unknown>) => ({
    id: String(m["id"] ?? ""),
    subject: String(m["subject"] ?? ""),
    from: String(m["from"] ?? ""),
    date: String(m["date"] ?? ""),
  }));
}

export async function fetchMessage(username: string, domain: string, id: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error("ID inválido");
  const json = await post({ username, domain, id });
  const r = (Array.isArray(json["result"]) ? json["result"][0] : json["result"]) as Record<string, unknown> | undefined;
  const raw = String(r?.["body"] ?? r?.["html"] ?? r?.["content"] ?? json["body"] ?? json["html"] ?? "");
  return {
    id,
    subject: String(r?.["subject"] ?? ""),
    from: String(r?.["from"] ?? ""),
    date: String(r?.["date"] ?? ""),
    html: sanitizeHtml(raw),
  };
}

// Defense in depth: the HTML is also rendered in a sandboxed iframe without scripts.
export function sanitizeHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style[^>]*?javascript|iframe|object|embed|applet|form|frame|frameset|base|meta|link|svg|math)[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|iframe|object|embed|applet|form|frame|frameset|base|meta|link|input|button|textarea|select)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src|action|xlink:href|formaction)\s*=\s*("|')\s*(javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"');
}
