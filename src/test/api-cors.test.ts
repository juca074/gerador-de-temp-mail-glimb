// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { apiPreflightResponse, mailResponse, withApiCors } from "@/lib/mail-handlers.server";

vi.mock("@/lib/api-auth.server", () => ({
  authorizeApiRequest: vi.fn(async () =>
    Response.json({ error: "Chave inválida" }, { status: 401 }),
  ),
}));

describe("keyed API from another origin (browser extension)", () => {
  it("answers the preflight for Authorization and JSON requests", () => {
    const response = apiPreflightResponse();
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toContain("Authorization");
    expect(response.headers.get("access-control-allow-methods")).toContain("POST");
  });
  it("keeps the status and body readable by the extension, even when denied", async () => {
    const request = new Request("https://glimb.example/api/v1/mail", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "chrome-extension://abc" },
      body: "{}",
    });
    const response = await withApiCors(mailResponse(request, true));
    expect(response.status).toBe(401);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await response.json()).toEqual({ error: "Chave inválida" });
  });
});
