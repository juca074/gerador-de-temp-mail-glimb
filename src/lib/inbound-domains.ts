/**
 * Domains whose mail Glimb Mail receives itself (Cloudflare Email Routing -> Worker -> here).
 * Their inboxes are open like the provider's: knowing the address is enough to read it.
 * Shared with the browser, so this file holds no server code.
 */
export const INBOUND_DOMAINS: readonly string[] = ["glimbmail.app"];

export const REFRESH_INTERVAL_SECONDS = 10;
export const FAST_REFRESH_SECONDS = 1;
export const FAST_REFRESH_WINDOW_MS = 15 * 60_000;
export const AUTO_REFRESH_WINDOW_MS = 30 * 60_000;

/** Only own-domain inboxes stop automatically; manual reactivation starts a new window. */
export function autoRefreshExpired(domain: string, activatedAt: number, now: number): boolean {
  return INBOUND_DOMAINS.includes(domain) && now - activatedAt >= AUTO_REFRESH_WINDOW_MS;
}

/**
 * How often an open inbox checks for mail. Own domains are read from our own database, so
 * they are checked every second for 15 minutes after the address was last activated;
 * provider domains always keep the slower pace.
 */
export function refreshIntervalSeconds(domain: string, activatedAt: number, now: number): number {
  const age = now - activatedAt;
  return INBOUND_DOMAINS.includes(domain) && age >= 0 && age < FAST_REFRESH_WINDOW_MS
    ? FAST_REFRESH_SECONDS
    : REFRESH_INTERVAL_SECONDS;
}
