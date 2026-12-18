"use client";

import { ThemeProvider } from "@primer/react/next";
import { createContext, useCallback, useContext, useState } from "react";
import { THEME_COOKIE, type ThemePreference } from "@/lib/theme/theme";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

interface ThemePreferenceValue {
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
}

const ThemePreferenceContext = createContext<ThemePreferenceValue | null>(null);

/**
 * The server renders the saved preference as `data-color-mode` on <html>, and
 * "auto" is resolved by Primer's CSS media queries, so the first paint is right.
 */
export function ThemePreferenceProvider({
  initialPreference,
  children,
}: {
  initialPreference: ThemePreference;
  children: React.ReactNode;
}) {
  const [preference, setState] = useState(initialPreference);

  const setPreference = useCallback((next: ThemePreference) => {
    setState(next);
    document.documentElement.dataset.colorMode = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
  }, []);

  return (
    <ThemePreferenceContext value={{ preference, setPreference }}>
      <ThemeProvider colorMode={preference} contextOnly>
        {children}
      </ThemeProvider>
    </ThemePreferenceContext>
  );
}

export function useThemePreference(): ThemePreferenceValue {
  const value = useContext(ThemePreferenceContext);
  if (!value) throw new Error("useThemePreference must be used inside ThemePreferenceProvider");
  return value;
}
