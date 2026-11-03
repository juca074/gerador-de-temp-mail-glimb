import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/lib/theme";

const nav = [
  { to: "/", label: "Caixa" },
  { to: "/docs", label: "API" },
  { to: "/conta", label: "Conta" },
] as const;

export function Logo() {
  return (
    <Link to="/" className="header-brand" aria-label="Glimb Mail — início">
      <img className="theme-logo-dark" src="/assets/glimb-wordmark.webp" alt="Glimb" />
      <img className="theme-logo-light" src="/assets/glimb-wordmark-blue.webp" alt="Glimb" />
      <small>mail</small>
    </Link>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-glow" />
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Logo />
          <nav className="flex items-center gap-1">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
                activeProps={{ className: "bg-secondary text-foreground" }}
                activeOptions={{ exact: true }}
              >
                {n.label}
              </Link>
            ))}
            <div className="ml-2">
              <ThemeToggle />
            </div>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} Glimb Mail</span>
          <div className="flex gap-4">
            <Link to="/privacidade" className="hover:text-foreground">
              Privacidade
            </Link>
            <Link to="/termos" className="hover:text-foreground">
              Termos
            </Link>
            <Link to="/docs" className="hover:text-foreground">
              Documentação
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
