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

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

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
  it("checks API key authorization before touching provider data", async () => {
    const result = await mailResponse(
      request('{"username":"teste","domain":"mailhihi.com"}'),
      true,
    );
    expect(result.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
});
