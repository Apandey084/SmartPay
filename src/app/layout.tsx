import "./globals.css";
import { Providers } from "./providers";
import type { Metadata } from "next";
import { Playfair_Display, Lato } from "next/font/google";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-serif",
  display: "swap",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SmartPay - Direct UPI Rent Collection & Property Ledger",
  description: "Direct-to-owner UPI rent collection, ML delay risk prediction, multi-roommate bed ledger, and automated WhatsApp receipts.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${playfair.variable} ${lato.variable}`}>
      <body className="bg-[#FFF8F2] text-[#1C1209] font-sans antialiased min-h-screen selection:bg-[#E8C98A] selection:text-[#1C1209]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
