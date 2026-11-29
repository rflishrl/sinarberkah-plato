import type { Metadata } from "next";
import { Mulish, Open_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { Providers } from "@/components/providers";
import { absoluteUrl, siteConfig } from "@/lib/data/site";
import { getPublicMediaDomain } from "@/lib/env";

import "./globals.css";

const mulish = Mulish({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-mulish",
  display: "swap",
});

const openSans = Open_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-open-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  title: {
    default: `${siteConfig.name} | ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  openGraph: {
    type: "website",
    locale: siteConfig.locale,
    siteName: siteConfig.name,
    url: siteConfig.url,
    title: `${siteConfig.name} | ${siteConfig.tagline}`,
    description: siteConfig.description,
    images: [
      {
        url: absoluteUrl("/images/hero-1.png"),
        width: 1148,
        height: 770,
        alt: "Pekerja bengkel Sinar Berkah memotong plat besi",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} | ${siteConfig.tagline}`,
    description: siteConfig.description,
    images: [absoluteUrl("/images/hero-1.png")],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${mulish.variable} ${openSans.variable}`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground antialiased">
        <Providers mediaDomain={getPublicMediaDomain()}>{children}</Providers>
      </body>
    </html>
  );
}
