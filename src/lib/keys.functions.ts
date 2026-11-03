import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export async function sha256Hex(input: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { name: string }) => ({
    name: String(i?.name ?? "")
      .trim()
      .slice(0, 60),
  }))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store, private");
    if (!data.name) throw new Error("Dê um nome à chave");
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const body = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const secret = `glm_${body}`;
    const hash = await sha256Hex(secret);
    const { error } = await context.supabase.rpc("create_api_key", {
      _name: data.name,
      _prefix: secret.slice(0, 10),
      _hash: hash,
    });
    if (error) {
      if (error.message.includes("key_limit"))
        throw new Error("Limite de 3 chaves ativas no plano Free");
      throw new Error("Não foi possível criar a chave");
    }
    // Secret is returned once and never stored in plain text.
    return { secret };
  });
