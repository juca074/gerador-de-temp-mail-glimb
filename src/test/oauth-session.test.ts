import { beforeEach, describe, expect, it, vi } from "vitest";

const { brokerSignIn, setSession } = vi.hoisted(() => ({
  brokerSignIn: vi.fn(),
  setSession: vi.fn(),
}));

vi.mock("@lovable.dev/cloud-auth-js", () => ({
  createLovableAuth: () => ({ signInWithOAuth: brokerSignIn }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { setSession } },
}));

import { lovable } from "@/integrations/lovable";

const tokens = { access_token: "test-access-token", refresh_token: "test-refresh-token" };

beforeEach(() => {
  vi.resetAllMocks();
});

describe("OAuth session handoff", () => {
  it("preserves a redirect without trying to establish a local session", async () => {
    const redirect = { redirected: true, error: null };
    brokerSignIn.mockResolvedValue(redirect);

    expect(await lovable.auth.signInWithOAuth("google")).toBe(redirect);
    expect(setSession).not.toHaveBeenCalled();
  });

  it("preserves a broker failure without trying to establish a session", async () => {
    const failure = { error: new Error("Sign in was cancelled") };
    brokerSignIn.mockResolvedValue(failure);

    expect(await lovable.auth.signInWithOAuth("google")).toBe(failure);
    expect(setSession).not.toHaveBeenCalled();
  });

  it("accepts the broker result only after the session has been established", async () => {
    const success = { tokens, error: null };
    brokerSignIn.mockResolvedValue(success);
    setSession.mockResolvedValue({ data: { session: { user: { id: "test-user" } } }, error: null });

    expect(await lovable.auth.signInWithOAuth("google")).toBe(success);
    expect(setSession).toHaveBeenCalledWith(tokens);
  });

  it("reports a resolved Supabase auth error instead of silently reporting success", async () => {
    const error = new Error("Invalid refresh token");
    brokerSignIn.mockResolvedValue({ tokens, error: null });
    setSession.mockResolvedValue({ data: { session: null }, error });

    expect(await lovable.auth.signInWithOAuth("google")).toEqual({ error });
  });

  it("rejects a missing session even when the backend returns no error", async () => {
    brokerSignIn.mockResolvedValue({ tokens, error: null });
    setSession.mockResolvedValue({ data: { session: null }, error: null });

    const result = await lovable.auth.signInWithOAuth("lovable");
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error?.message).toContain("estabelecer a sessão");
  });

  it("converts an unexpected session failure into a visible auth error", async () => {
    brokerSignIn.mockResolvedValue({ tokens, error: null });
    setSession.mockRejectedValue(new Error("Connection interrupted"));

    const result = await lovable.auth.signInWithOAuth("google");
    expect(result.error?.message).toBe("Connection interrupted");
  });
});
