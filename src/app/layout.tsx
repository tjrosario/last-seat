import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import { themeScript } from "@/lib/theme-script";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

export const metadata: Metadata = {
  title: "Last Seat: school theater ticketing that never sells a seat twice",
  description: "Send 200 buyers after 40 seats and watch a real database sort it out.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script changes the class before React loads.
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
