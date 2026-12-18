import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CAPSULE — Universal AI Context Portability",
  description:
    "Preserve project context, verified facts, technical decisions, and next actions across ChatGPT, Claude, Gemini, and coding assistants.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-[#f8f9fa] text-[#0f172a] antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
