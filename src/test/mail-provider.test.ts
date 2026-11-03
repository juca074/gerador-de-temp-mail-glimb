// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const domains = () => Response.json({ status: "success", data: [{ domain_name: "mailhihi.com" }] });
const inbox = (id = "42") =>
  Response.json({
    result: [{ id, subject: "Olá", from: "teste@example.com", date: "2026-11-03" }],
  });

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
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
    await vi.advanceTimersByTimeAsync(12_001);
    await failed;
  });
});
