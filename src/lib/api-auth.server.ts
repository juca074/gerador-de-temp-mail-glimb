import { sha256Hex } from "./keys.functions";

const MESSAGES: Record<string, [number, string]> = {
  invalid_key: [401, "Chave de API inválida ou revogada"],
  rate_limited: [429, "Limite de 60 chamadas por minuto excedido"],
  quota_exceeded: [429, "Cota mensal de 1000 chamadas do plano Free atingida"],
};

// Identity comes only from the API key; client-sent identity headers are ignored.
export async function authorizeApiRequest(request: Request): Promise<Response | null> {
  const auth = request.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!/^glm_[a-f0-9]{48}$/.test(key))
    return json({ error: "Chave de API inválida ou revogada" }, 401);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("consume_api_call", {
    _hash: await sha256Hex(key),
  });
  if (error) return json({ error: "Erro interno" }, 500);
  if (data !== "ok") {
    const [status, msg] = MESSAGES[String(data)] ?? [403, "Acesso negado"];
    const now = new Date();
    const nextMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
    const retryAfter =
      data === "quota_exceeded" ? Math.ceil((nextMonth - now.getTime()) / 1000) : 60;
    return json({ error: msg }, status, status === 429 ? retryAfter : undefined);
  }
  return null;
}

export function json(body: unknown, status = 200, retryAfter?: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "x-content-type-options": "nosniff",
      ...(retryAfter ? { "retry-after": String(retryAfter) } : {}),
    },
  });
}
