import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type DomainSnapshot = {
  domains: string[];
  validatedAt: number;
  retryAfter: number;
};

// Public provider metadata only. Never store addresses or message content here.
async function bounded<T>(operation: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Domain cache deadline exceeded"));
    }, 750);
  });
  try {
    return await Promise.race([operation(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export async function loadDomainSnapshot(origin: string): Promise<DomainSnapshot | undefined> {
  try {
    const { data, error } = await bounded((signal) =>
      supabaseAdmin.from("mail_provider_domain_cache")
        .select("domains,validated_at,retry_after").eq("origin", origin)
        .abortSignal(signal).maybeSingle(),
    );
    if (error || !data) return undefined;
    return {
      domains: data.domains,
      validatedAt: Date.parse(data.validated_at),
      retryAfter: Date.parse(data.retry_after),
    };
  } catch {
    return undefined;
  }
}

export async function saveDomainSnapshot(origin: string, snapshot: DomainSnapshot): Promise<void> {
  try {
    await bounded((signal) => supabaseAdmin.from("mail_provider_domain_cache").upsert({
      origin,
      domains: snapshot.domains,
      validated_at: new Date(snapshot.validatedAt).toISOString(),
      retry_after: new Date(snapshot.retryAfter).toISOString(),
    }, { onConflict: "origin" }).abortSignal(signal));
  } catch {
    // Cache availability must not prevent a successful live provider response.
  }
}