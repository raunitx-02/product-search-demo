import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Universal Product Search — RetailStacker Demo",
  description: "Search any product and get cross-marketplace price comparison & analytics across all Amazon platforms worldwide.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
