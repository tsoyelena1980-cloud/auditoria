import type { Metadata, Viewport } from "next";
import { Literata, Manrope } from "next/font/google";
import "./globals.css";

const serif = Literata({ subsets: ["latin", "cyrillic"], weight: ["500", "600", "700"], variable: "--font-serif", display: "swap" });
const sans = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Учебный центр «Аудитория»", template: "%s — Аудитория" },
  description: "Финансы, английский, математика и основы ИИ для взрослых. Небольшие группы, занятия вечером и по выходным.",
};

export const viewport: Viewport = { themeColor: "#E8EEF0", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
