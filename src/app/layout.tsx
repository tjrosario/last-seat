import type { Metadata } from "next";
import { Alfa_Slab_One, Public_Sans } from "next/font/google";
import "./globals.css";

const alfa = Alfa_Slab_One({ weight: "400", subsets: ["latin"], variable: "--font-alfa" });
const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public" });

export const metadata: Metadata = {
  title: "Last Seat: school theater ticketing that never sells a seat twice",
  description: "Send 200 buyers after 40 seats and watch a real database sort it out.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${alfa.variable} ${publicSans.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
