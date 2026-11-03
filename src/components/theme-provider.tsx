"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { ThemeProvider as NextThemeProvider, useTheme } from "next-themes";

function ThemeFavicon() {
  const { resolvedTheme } = useTheme();

  useLayoutEffect(() => {
    if (!resolvedTheme) return;
    const favicon = document.getElementById("theme-favicon");
    const icon = favicon?.dataset[resolvedTheme === "light" ? "light" : "dark"];
    if (icon && favicon.getAttribute("href") !== icon) {
      favicon.setAttribute("href", icon);
    }
  }, [resolvedTheme]);

  return null;
}

function RestoreTheme() {
  const { setTheme } = useTheme();
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    let storedTheme: string | null = null;
    try {
      storedTheme = window.localStorage.getItem("glimb:theme");
    } catch {
      // A blocked storage API falls back to the light theme.
    }
    setTheme(storedTheme === "dark" ? "dark" : "light");
  }, [setTheme]);

  return null;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemeProvider
      attribute="data-theme"
      storageKey="glimb:theme"
      defaultTheme="light"
      enableSystem={false}
      themes={["dark", "light"]}
      disableTransitionOnChange
    >
      <RestoreTheme />
      <ThemeFavicon />
      {children}
    </NextThemeProvider>
  );
}
