import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: review a project request before you start",
  description:
    "Paste a client's project request and get an editable brief that separates confirmed requirements from unclear wording and missing decisions.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
