import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Every page reads D1 or the session cookie at request time on the Worker.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL("https://justgrabon.com"),
  title: {
    default: "JustGrabOn — Ready-made CMS website you can launch today",
    template: "%s · JustGrabOn",
  },
  description:
    "Grab a complete, fully responsive CMS website with a powerful admin panel. One-time payment, instant download, free updates.",
  openGraph: { siteName: "JustGrabOn", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#6d28d9",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-white text-slate-900">{children}</body>
    </html>
  );
}
