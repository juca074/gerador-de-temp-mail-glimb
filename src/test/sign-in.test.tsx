import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { signInWithPassword, signUp, signInWithOAuth } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword, signUp } },
}));
vi.mock("@/integrations/lovable", () => ({ lovable: { auth: { signInWithOAuth } } }));
vi.mock("@/components/account-client", () => ({ default: () => null }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

import { SignIn } from "@/routes/conta";

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/conta");
});
afterEach(cleanup);

describe("Account sign-in form", () => {
  it("offers Google as the only social sign-in option and returns to this account", async () => {
    signInWithOAuth.mockResolvedValue({ redirected: true });
    render(<SignIn />);

    const googleButton = screen.getByRole("button", { name: /^Continuar com Google$/ });
    expect(
      screen.queryByRole("button", { name: /Continuar com Lovable/i }),
    ).not.toBeInTheDocument();
    fireEvent.click(googleButton);

    await waitFor(() =>
      expect(signInWithOAuth).toHaveBeenCalledWith("google", {
        redirect_uri: `${window.location.origin}/conta`,
      }),
    );
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("allows an existing short password to reach the auth backend", async () => {
    signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: "Invalid credentials" },
    });
    render(<SignIn />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "test@example.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "abcdef" } });

    expect((screen.getByLabelText("Senha") as HTMLInputElement).checkValidity()).toBe(true);
    fireEvent.submit(screen.getByLabelText("E-mail").closest("form")!);

    await waitFor(() =>
      expect(signInWithPassword).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "abcdef",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Confira seu e-mail e senha");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("keeps the eight-character minimum when creating an account", () => {
    render(<SignIn />);
    fireEvent.click(screen.getByRole("button", { name: /Criar (?:agora|conta)/i }));
    const password = screen.getByLabelText("Senha") as HTMLInputElement;

    expect(password.minLength).toBe(8);
    expect(password.placeholder).toBe("Pelo menos 8 caracteres");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("explains a cancelled OAuth callback and removes only its error parameters", () => {
    window.history.replaceState(
      null,
      "",
      "/conta?tab=api#error=access_denied&error_description=User+rejected+authorization+request&state=test-state&access_token=test-token",
    );
    render(<SignIn />);

    expect(screen.getByRole("alert")).toHaveTextContent("Login cancelado");
    expect(window.location.search).toBe("?tab=api");
    expect(window.location.hash).toBe("#access_token=test-token");
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("uses a fixed message for an unknown OAuth error instead of reflecting its description", () => {
    window.history.replaceState(
      null,
      "",
      "/conta?tab=dominios&error=unexpected&error_description=untrusted-message&state=test-state#help",
    );
    render(<SignIn />);

    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível concluir o login");
    expect(screen.queryByText("untrusted-message")).not.toBeInTheDocument();
    expect(window.location.search).toBe("?tab=dominios");
    expect(window.location.hash).toBe("#help");
  });
});
