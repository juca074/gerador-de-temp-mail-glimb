// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const from = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
import { loadDomainSnapshot, saveDomainSnapshot } from "@/lib/mail-domain-cache.server";

afterEach(() => { from.mockReset(); vi.useRealTimers(); });

describe("durable domain cache", () => {
  it("loads only provider metadata scoped to its origin", async () => {
    const eq = vi.fn().mockReturnThis();
    const query = {
      select: vi.fn().mockReturnThis(), eq,
      abortSignal: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: {
        domains: ["mailhihi.com"], validated_at: "2026-12-20T04:00:00Z", retry_after: "2026-12-20T04:01:00Z",
      }, error: null }),
    };
    from.mockReturnValue(query);
    expect(await loadDomainSnapshot("https://mailhihi.com")).toEqual({
      domains: ["mailhihi.com"], validatedAt: Date.parse("2026-12-20T04:00:00Z"), retryAfter: Date.parse("2026-12-20T04:01:00Z"),
    });
    expect(eq).toHaveBeenCalledWith("origin", "https://mailhihi.com");
  });

  it("bounds a stalled cache read and cancels it after 750ms", async () => {
    vi.useFakeTimers();
    const abortSignal = vi.fn().mockReturnThis();
    from.mockReturnValue({ select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      abortSignal, maybeSingle: () => new Promise(() => {}),
    });
    const result = loadDomainSnapshot("https://mailhihi.com");
    await vi.advanceTimersByTimeAsync(750);
    expect(await result).toBeUndefined();
    expect(abortSignal.mock.calls[0]?.[0].aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cache errors do not prevent live provider responses", async () => {
    from.mockImplementation(() => { throw new Error("cache unavailable"); });
    expect(await loadDomainSnapshot("https://mailhihi.com")).toBeUndefined();
    await expect(saveDomainSnapshot("https://mailhihi.com", {
      domains: ["mailhihi.com"], validatedAt: Date.now(), retryAfter: Date.now(),
    })).resolves.toBeUndefined();
  });
});