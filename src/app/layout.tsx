import type { Metadata, Viewport } from "next";
import "./globals.css";
import { OfflineStatus } from "./offline-status";

export const metadata: Metadata = {
  title: "Kaira OS",
  appleWebApp: { capable: true, title: "Kaira OS" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <OfflineStatus />
        {children}
      </body>
    </html>
  );
}
