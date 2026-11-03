import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FREE_PLAN, type AccountData, type AccountDomain } from "./account-types";
import { normalizeRootDomain } from "./domain-policy";
import type { Tables } from "@/integrations/supabase/types";

const domainFields =
  "id,domain,visibility,status,verification_token,created_at,verified_at" as const;
const keyFields = "id,name,prefix,created_at,last_used_at,revoked_at" as const;
const validId = (value: unknown) => {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  )
    throw new Error("Identificador inválido.");
  return value;
};
const validVisibility = (value: unknown): AccountDomain["visibility"] => {
  if (value !== "private" && value !== "public") throw new Error("Escolha um acesso válido.");
  return value;
};
const domainItem = (
  item: Pick<
    Tables<"custom_domains">,
    "id" | "domain" | "visibility" | "status" | "verification_token" | "created_at" | "verified_at"
  >,
): AccountDomain => ({
  id: item.id,
  hostname: item.domain,
  visibility: item.visibility === "public" ? "public" : "private",
  status: item.status === "verified" ? "verified" : "pending",
  token: item.verification_token,
  createdAt: item.created_at,
  verifiedAt: item.verified_at,
});

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AccountData> => {
    setResponseHeader("Cache-Control", "no-store, private");
    const period = new Date().toISOString().slice(0, 7);
    const [keys, domains, usage] = await Promise.all([
      context.supabase
        .from("api_keys")
        .select(keyFields)
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false }),
      context.supabase
        .from("custom_domains")
        .select(domainFields)
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false }),
      context.supabase
        .from("api_usage")
        .select("calls")
        .eq("user_id", context.userId)
        .eq("month", `${period}-01`)
        .maybeSingle(),
    ]);
    if (keys.error || domains.error || usage.error)
      throw new Error("Não foi possível carregar sua conta. Tente novamente.");
    const email = typeof context.claims.email === "string" ? context.claims.email : "";
    return {
      user: { email, displayName: email },
      plan: FREE_PLAN,
      usage: { requests: usage.data?.calls ?? 0, period },
      keys: (keys.data ?? []).map((key) => ({
        id: key.id,
        name: key.name,
        prefix: key.prefix,
        createdAt: key.created_at,
        lastUsedAt: key.last_used_at,
        revokedAt: key.revoked_at,
      })),
      domains: (domains.data ?? []).map(domainItem),
    };
  });

export const revokeKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => ({ id: validId(input?.id) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("revoke_api_key", { _id: data.id });
    if (error) throw new Error("Não foi possível revogar esta chave.");
    return { success: true };
  });

export const addDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { hostname: string; visibility: AccountDomain["visibility"] }) => {
    const hostname = normalizeRootDomain(input?.hostname);
    if (!hostname)
      throw new Error("Informe um domínio raiz válido, como suaempresa.com ou empresa.com.br.");
    return { hostname, visibility: validVisibility(input?.visibility) };
  })
  .handler(async ({ data, context }) => {
    // Only this verified server path may call the privileged insertion RPC. Its
    // transaction locks the account before checking the plan's domain limit.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("add_account_domain", {
      _user_id: context.userId,
      _domain: data.hostname,
      _visibility: data.visibility,
    });
    if (result.error) {
      if (result.error.message.includes("domain_limit"))
        throw new Error("O plano Free permite um domínio. Remova o atual para cadastrar outro.");
      if (result.error.code === "23505") throw new Error("Este domínio já está cadastrado.");
      throw new Error("Não foi possível cadastrar este domínio.");
    }
    const item = await context.supabase
      .from("custom_domains")
      .select(domainFields)
      .eq("id", result.data)
      .eq("user_id", context.userId)
      .single();
    if (item.error)
      throw new Error("Domínio cadastrado. Atualize a página para consultar os dados.");
    return { item: domainItem(item.data) };
  });

export const updateDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; visibility: AccountDomain["visibility"] }) => ({
    id: validId(input?.id),
    visibility: validVisibility(input?.visibility),
  }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("set_domain_visibility", {
      _id: data.id,
      _visibility: data.visibility,
    });
    if (result.error) throw new Error("Não foi possível atualizar o acesso deste domínio.");
    const item = await context.supabase
      .from("custom_domains")
      .select(domainFields)
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .single();
    if (item.error) throw new Error("Domínio não encontrado.");
    return { item: domainItem(item.data) };
  });

export const removeDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => ({ id: validId(input?.id) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("custom_domains")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível remover este domínio.");
    return { success: true };
  });

function txtValue(value: string): string {
  // DNS-over-HTTPS encodes one TXT record as one or more quoted strings.
  const segments = value.match(/"(?:[^"\\]|\\.)*"/g);
  if (!segments) return value;
  try {
    return segments.map((part) => JSON.parse(part) as string).join("");
  } catch {
    return "";
  }
}

export const verifyDomainOwnership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => ({ id: validId(input?.id) }))
  .handler(async ({ data, context }) => {
    const domain = await context.supabase
      .from("custom_domains")
      .select(domainFields)
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .single();
    if (domain.error) throw new Error("Domínio não encontrado.");
    if (domain.data.status === "verified")
      return {
        item: domainItem(domain.data),
        message: "A propriedade deste domínio já foi verificada.",
      };
    const hostname = normalizeRootDomain(domain.data.domain);
    if (!hostname) throw new Error("O domínio cadastrado não é válido.");
    const url = new URL("https://dns.google/resolve");
    url.searchParams.set("name", `_glimb.${hostname}`);
    url.searchParams.set("type", "TXT");
    let payload: { Status?: number; Answer?: { type?: number; data?: string }[] };
    try {
      const response = await fetch(url, {
        headers: { accept: "application/dns-json" },
        signal: AbortSignal.timeout(10000),
        redirect: "error",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("DNS indisponível");
      const text = await response.text();
      if (text.length > 65536) throw new Error("DNS inválido");
      payload = JSON.parse(text);
    } catch {
      throw new Error("Não foi possível consultar o DNS agora. Tente novamente em alguns minutos.");
    }
    if (
      payload.Status !== 0 ||
      !payload.Answer?.some(
        (answer) =>
          answer.type === 16 &&
          typeof answer.data === "string" &&
          txtValue(answer.data) === domain.data.verification_token,
      )
    ) {
      throw new Error(
        "O registro TXT ainda não foi encontrado. Confira o host e o valor e aguarde a propagação do DNS.",
      );
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin
      .from("custom_domains")
      .update({ status: "verified", verified_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("verification_token", domain.data.verification_token)
      .select(domainFields)
      .single();
    if (result.error) throw new Error("Não foi possível salvar a verificação. Tente novamente.");
    return {
      item: domainItem(result.data),
      message:
        "Propriedade confirmada. O recebimento ainda depende da integração de e-mail e dos registros MX.",
    };
  });
