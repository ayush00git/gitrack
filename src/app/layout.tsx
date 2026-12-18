import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { cookies } from "next/headers";
import "@primer/primitives/dist/css/primitives.css";
import "@primer/primitives/dist/css/functional/themes/light.css";
import "@primer/primitives/dist/css/functional/themes/dark.css";
import "./globals.css";
import { Providers } from "./providers";
import { parseThemePreference, THEME_COOKIE } from "@/lib/theme/theme";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });

export const metadata: Metadata = {
  title: { default: "gitrack", template: "%s · gitrack" },
  description: "See which of your GitHub pull requests need you, which are waiting, and what got merged.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light dark" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = parseThemePreference((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html lang="en" className={bricolage.variable} data-color-mode={theme} data-light-theme="light" data-dark-theme="dark">
      <body>
        <Providers initialTheme={theme}>{children}</Providers>
      </body>
    </html>
  );
}
