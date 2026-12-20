// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const cache = vi.hoisted(() => {
  type Snapshot = { domains: string[]; validatedAt: number; retryAfter: number };
  const rows = new Map<string, Snapshot>();
  return {
    rows,
    load: vi.fn(async (origin: string) => rows.get(origin)),
    save: vi.fn(async (origin: string, snapshot: Snapshot) => { rows.set(origin, snapshot); }),
  };
});
vi.mock("@/lib/mail-domain-cache.server", () => ({
  loadDomainSnapshot: cache.load,
  saveDomainSnapshot: cache.save,
}));
const domains = () => Response.json({ status: "success", data: [{ domain_name: "mailhihi.com" }] });
const inbox = (id = "42") =>
  Response.json({
    result: [{ id, subject: "Olá", from: "teste@example.com", date: "2026-11-03" }],
  });

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  cache.rows.clear();
  cache.load.mockClear();
  cache.save.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("MAIL_PROVIDER_BASE_URL", "https://mailhihi.com");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("MailHiHi server boundary", () => {
  it("accepts the original 64-character address contract and rejects unsafe inputs", async () => {
    const { parseMailRequest } = await import("@/lib/mailhihi.server");
    expect(
      parseMailRequest({ username: "a".repeat(64), domain: "mailhihi.com" }).username,
    ).toHaveLength(64);
    for (const body of [
      null,
      [],
      { username: "A", domain: "mailhihi.com" },
      { username: "a".repeat(65), domain: "mailhihi.com" },
      { username: "a", domain: "localhost" },
      { username: "a", domain: "mailhihi.com", id: "../42" },
    ]) {
      expect(() => parseMailRequest(body)).toThrow();
    }
  });

  it("filters and deduplicates provider domains and caches only for the configured origin", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        status: "success",
        data: [
          { domain_name: "MAILHIHI.COM" },
          { domain_name: "mailhihi.com" },
          { domain_name: "localhost" },
          { domain_name: "https://evil.com" },
          null,
        ],
      }),
    );
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    expect(await getMailDomains()).toEqual(["mailhihi.com"]);
    expect(await getMailDomains()).toEqual(["mailhihi.com"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.redirect).toBe("manual");
    vi.stubEnv("MAIL_PROVIDER_BASE_URL", "https://another.example");
    fetchMock.mockResolvedValueOnce(Response.json({ status: "success", data: [{ domain_name: "another.example" }] }));
    expect(await getMailDomains()).toEqual(["another.example"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects unsupported domains before opening a mailbox", async () => {
    fetchMock.mockResolvedValueOnce(domains());
    const { readMail } = await import("@/lib/mailhihi.server");
    await expect(readMail({ username: "teste", domain: "other.com" })).rejects.toMatchObject({
      status: 400,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports locked mailboxes instead of pretending they are empty", async () => {
    fetchMock
      .mockResolvedValueOnce(domains())
      .mockResolvedValueOnce(Response.json({ error: "locked" }));
    const { readMail } = await import("@/lib/mailhihi.server");
    await expect(readMail({ username: "teste", domain: "mailhihi.com" })).rejects.toMatchObject({
      status: 403,
    });
  });

  it("reads the provider's JSON-string message format and strips executable HTML", async () => {
    fetchMock
      .mockResolvedValueOnce(domains())
      .mockResolvedValueOnce(inbox())
      .mockResolvedValueOnce(
        Response.json(
          '<p style="color:blue">Olá</p><script>alert(1)</script><img src="https://tracker.invalid/x"><a href="jav&#x61;script:alert(1)" onclick="alert(2)">link</a>',
        ),
      );
    const { readMail } = await import("@/lib/mailhihi.server");
    const result = await readMail({ username: "teste", domain: "mailhihi.com", id: "42" });
    expect(result).toEqual({ html: '<p style="color:blue">Olá</p><a>link</a>' });
    expect(String(fetchMock.mock.calls[2]?.[1]?.body)).toContain("id=42");
  });

  it("does not request the HTML of a message outside the chosen inbox", async () => {
    fetchMock.mockResolvedValueOnce(domains()).mockResolvedValueOnce(inbox("99"));
    const { readMail } = await import("@/lib/mailhihi.server");
    await expect(
      readMail({ username: "teste", domain: "mailhihi.com", id: "42" }),
    ).rejects.toMatchObject({ status: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects oversized upstream bodies, even if the server omits Content-Length", async () => {
    fetchMock.mockResolvedValueOnce(new Response("x".repeat(2 * 1024 * 1024 + 1)));
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    await expect(getMailDomains()).rejects.toMatchObject({ status: 413 });
  });

  it("aborts a stalled upstream instead of leaving a request running", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          });
        }),
    );
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    const failed = expect(getMailDomains()).rejects.toMatchObject({ status: 504 });
    await vi.advanceTimersByTimeAsync(3_001);
    await failed;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shares one budget across domain lookup, inbox ownership and detail lookup", async () => {
    vi.useFakeTimers();
    const operationSignals: AbortSignal[] = [];
    const delayed = (response: () => Response, delay: number) => (_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(() => resolve(response()), delay);
        const signal = init?.signal;
        if (signal) {
          operationSignals.push(signal);
          signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              reject(new Error("aborted"));
            },
            { once: true },
          );
        }
      });
    fetchMock
      .mockImplementationOnce(delayed(domains, 1_000))
      .mockImplementationOnce(delayed(inbox, 10_000))
      .mockImplementationOnce(delayed(() => Response.json("<p>message</p>"), 10_000));
    const { readMail } = await import("@/lib/mailhihi.server");
    const result = readMail({ username: "teste", domain: "mailhihi.com", id: "42" });
    const failed = expect(result).rejects.toMatchObject({ status: 504 });
    await vi.advanceTimersByTimeAsync(11_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(operationSignals[2]?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(9_000);
    await failed;
    expect(operationSignals[2]?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps simultaneous reads independent and never caches inbox contents", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(domains());
    const { readMail, getMailDomains } = await import("@/lib/mailhihi.server");
    await getMailDomains();
    fetchMock.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(inbox()), 100)),
      );
    const address = { username: "teste", domain: "mailhihi.com" };
    const first = readMail(address);
    const second = readMail(address);
    await vi.advanceTimersByTimeAsync(100);
    expect(await first).toEqual(await second);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockResolvedValueOnce(Response.json({ result: [] }));
    expect(await readMail(address)).toEqual({ messages: [] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a stalled caller cannot block a subsequent identical read", async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(domains())
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValueOnce(inbox());
    const { readMail, getMailDomains } = await import("@/lib/mailhihi.server");
    await getMailDomains();
    const address = { username: "teste", domain: "mailhihi.com" };
    const stalled = expect(readMail(address)).rejects.toMatchObject({ status: 504 });
    await vi.advanceTimersByTimeAsync(1);
    await expect(readMail(address)).resolves.toHaveProperty("messages");
    await vi.advanceTimersByTimeAsync(12_000);
    await stalled;
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([502, 429])("uses a last validated list during a provider %s and respects cooldown", async (status) => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(domains());
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    await getMailDomains();
    const validatedAt = cache.rows.get("https://mailhihi.com")?.validatedAt;
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    fetchMock.mockResolvedValueOnce(new Response("unavailable", { status }));
    expect(await getMailDomains()).toEqual(["mailhihi.com"]);
    expect(await getMailDomains()).toEqual(["mailhihi.com"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cache.rows.get("https://mailhihi.com")?.validatedAt).toBe(validatedAt);
    await vi.advanceTimersByTimeAsync(60_001);
    fetchMock.mockResolvedValueOnce(Response.json({ status: "success", data: [{ domain_name: "new.example" }] }));
    expect(await getMailDomains()).toEqual(["new.example"]);
  });

  it("falls back after three seconds even if the provider ignores abort", async () => {
    vi.useFakeTimers();
    cache.rows.set("https://mailhihi.com", { domains: ["mailhihi.com"], validatedAt: Date.now() - 3_600_000, retryAfter: 0 });
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    const result = getMailDomains();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await result).toEqual(["mailhihi.com"]);
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not reuse domains older than 24 hours or invent a cold-start fallback", async () => {
    cache.rows.set("https://mailhihi.com", { domains: ["mailhihi.com"], validatedAt: Date.now() - 86_400_000, retryAfter: Date.now() + 60_000 });
    fetchMock.mockResolvedValue(new Response("unavailable", { status: 503 }));
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    await expect(getMailDomains()).rejects.toMatchObject({ status: 502 });
    cache.rows.clear();
    await expect(getMailDomains()).rejects.toMatchObject({ status: 502 });
  });

  it("preserves the last validated list when the provider returns malformed data", async () => {
    cache.rows.set("https://mailhihi.com", { domains: ["mailhihi.com"], validatedAt: Date.now() - 3_600_000, retryAfter: 0 });
    fetchMock.mockResolvedValueOnce(new Response("not json"));
    const { getMailDomains } = await import("@/lib/mailhihi.server");
    expect(await getMailDomains()).toEqual(["mailhihi.com"]);
    expect(cache.rows.get("https://mailhihi.com")?.domains).toEqual(["mailhihi.com"]);
  });

  it("enforces the upstream deadline even when a response body and cancellation stall", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    fetchMock
      .mockResolvedValueOnce(domains())
      .mockResolvedValueOnce(new Response(new ReadableStream<Uint8Array>({ cancel })));
    const { readMail } = await import("@/lib/mailhihi.server");
    const failed = expect(
      readMail({ username: "teste", domain: "mailhihi.com" }),
    ).rejects.toMatchObject({ status: 504 });
    await vi.advanceTimersByTimeAsync(12_001);
    await failed;
    expect(cancel).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
