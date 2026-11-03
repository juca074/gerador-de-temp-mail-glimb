// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mailResponse, readMailJson } from "@/lib/mail-handlers.server";

vi.mock("@/lib/api-auth.server", () => ({
  authorizeApiRequest: vi.fn(async () =>
    Response.json({ error: "Chave inválida" }, { status: 401 }),
  ),
}));

const request = (
  body: string,
  contentType = "application/json",
  more: Record<string, string> = {},
) =>
  new Request("https://glimb.example/api/mail", {
    method: "POST",
    headers: { "Content-Type": contentType, ...more },
    body,
  });

const streamRequest = (body: ReadableStream<Uint8Array>) =>
  new Request("https://glimb.example/api/mail", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    duplex: "half",
  } as RequestInit);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("mail HTTP boundary", () => {
  it("returns 415 for an unexpected request format", async () => {
    const result = await mailResponse(request("test", "text/plain"));
    expect(result.status).toBe(415);
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(result.headers.get("x-content-type-options")).toBe("nosniff");
  });
  it("returns 400 for malformed JSON", async () => {
    expect((await mailResponse(request("{"))).status).toBe(400);
  });
  it("limits actual streamed bytes when Content-Length is missing or dishonest", async () => {
    expect((await mailResponse(request("x".repeat(2049)))).status).toBe(413);
    expect(
      (await mailResponse(request("x".repeat(2049), "application/json", { "Content-Length": "1" })))
        .status,
    ).toBe(413);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects declared oversized requests before reading", async () => {
    await expect(
      readMailJson(request("{}", "application/json", { "Content-Length": "2049" })),
    ).rejects.toMatchObject({ status: 413 });
  });
  it("bounds an unclosed stream to five seconds even if cancellation never settles", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    let settled = false;
    const pending = mailResponse(streamRequest(new ReadableStream({ cancel }))).then((result) => {
      settled = true;
      return result;
    });
    await vi.advanceTimersByTimeAsync(4999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await pending;
    expect(result.status).toBe(408);
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("enforces a total deadline rather than restarting the timer for each chunk", async () => {
    vi.useFakeTimers();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const cancel = vi.fn();
    const pending = mailResponse(
      streamRequest(
        new ReadableStream({
          start(value) {
            controller = value;
          },
          cancel,
        }),
      ),
    );
    await vi.advanceTimersByTimeAsync(4000);
    controller.enqueue(new TextEncoder().encode('{"username":'));
    await vi.advanceTimersByTimeAsync(1000);
    expect((await pending).status).toBe(408);
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("counts UTF-8 bytes and decodes a multibyte character split across chunks", async () => {
    vi.useFakeTimers();
    const value = { x: "é".repeat(1020) };
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    expect(bytes.byteLength).toBe(2048);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 7));
        controller.enqueue(bytes.slice(7));
        controller.close();
      },
    });
    await expect(readMailJson(streamRequest(body))).resolves.toEqual(value);
    expect(vi.getTimerCount()).toBe(0);
    expect((await mailResponse(request(JSON.stringify({ x: "é".repeat(1021) })))).status).toBe(413);
  });
  it("does not await a stalled cancellation hook after exceeding the byte limit", async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(2049));
      },
      cancel,
    });
    expect((await mailResponse(streamRequest(body))).status).toBe(413);
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("checks API key authorization before touching provider data", async () => {
    const result = await mailResponse(
      request('{"username":"teste","domain":"mailhihi.com"}'),
      true,
    );
    expect(result.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
});
