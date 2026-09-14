import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://vibe-eibgliaz9-nova-labs7.vercel.app"),

  title: {
    default: "Vibe — Your People, Your Voice, Your Vibe",
    template: "%s | Vibe",
  },

  description:
    "Vibe is a social platform for connecting with people, sharing posts, messaging, discovering communities, and expressing yourself.",

  keywords: [
    "Vibe",
    "social media",
    "social platform",
    "Vibe social",
    "communities",
    "messaging",
    "social network",
  ],

  robots: {
    index: true,
    follow: true,
  },

  openGraph: {
    title: "Vibe — Your People, Your Voice, Your Vibe",
    description:
      "Connect, share, message, discover communities, and express yourself on Vibe.",
    url: "https://vibe-eibgliaz9-nova-labs7.vercel.app",
    siteName: "Vibe",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "Vibe — Your People, Your Voice, Your Vibe",
    description:
      "Connect, share, message, discover communities, and express yourself on Vibe.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <meta
          name="google-site-verification"
          content="Wl2Yuz8KDqzJs_sgGSKL6HwXB2VdNDd_qMx-5Y02zRM"
        />
      </head>

      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}