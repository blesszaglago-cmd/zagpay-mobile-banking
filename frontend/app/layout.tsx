import type { Metadata } from "next";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Zagpay | Your money in your pocket",
  description:
    "Your Zagpay account, payments, cards and activity. Together in one place.",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};
export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
