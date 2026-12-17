import React, { createContext, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";

import type { MailTheme, ThemeMode } from "@unificamail/generated/accounts";

import { DARK_PALETTE, LIGHT_PALETTE, type UnificaMailPalette } from "./tokens";

interface ThemeContextValue {
  palette: UnificaMailPalette;
  isDark: boolean;
  mailBodyDark: boolean;
  themeMode: ThemeMode;
  mailTheme: MailTheme;
}

const ThemeContext = createContext<ThemeContextValue>({
  palette: LIGHT_PALETTE,
  isDark: false,
  mailBodyDark: false,
  themeMode: "system",
  mailTheme: "follow",
});

export function UnificaMailThemeProvider({
  themeMode,
  mailTheme,
  children,
}: {
  themeMode: ThemeMode;
  mailTheme: MailTheme;
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme();

  const value = useMemo<ThemeContextValue>(() => {
    const isDark =
      themeMode === "dark" ||
      (themeMode === "system" && systemScheme === "dark");
    const mailBodyDark = mailTheme === "follow" && isDark;
    return {
      palette: isDark ? DARK_PALETTE : LIGHT_PALETTE,
      isDark,
      mailBodyDark,
      themeMode,
      mailTheme,
    };
  }, [themeMode, mailTheme, systemScheme]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useUnificaMailTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
