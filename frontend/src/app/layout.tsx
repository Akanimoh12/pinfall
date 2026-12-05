import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Nav } from "@/components/Nav";
import { DeployBanner } from "@/components/DeployBanner";

export const metadata: Metadata = {
  title: "Pinfall · Wicks don't count",
  description: "A stop-loss that sells only when the drop holds. Built on Uniswap v4, Unichain and Reactive.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  icons: { icon: "/logo.svg" },
  openGraph: { images: ["/images/og.png"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap"
        />
      </head>
      <body>
        <Providers>
          <DeployBanner />
          <Nav />
          {children}
        </Providers>
      </body>
    </html>
  );
}
