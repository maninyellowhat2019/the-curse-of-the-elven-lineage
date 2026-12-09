import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Cormorant_Garamond, Golos_Text } from "next/font/google";
import { APP_NAME } from "@/lib/sections";
import "./globals.css";

const headingFont = Cormorant_Garamond({
  subsets: ["latin", "cyrillic"],
  display: "swap",
  variable: "--font-folio-heading",
});

const bodyFont = Golos_Text({
  subsets: ["latin", "cyrillic"],
  display: "swap",
  variable: "--font-folio-body",
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Кабинет вашей D&D кампании: персонажи, мир, предметы, заметки и календарь игр.",
};

export const viewport: Viewport = {
  themeColor: "#0C1310",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={`${headingFont.variable} ${bodyFont.variable}`}>
      <body>{children}</body>
    </html>
  );
}
