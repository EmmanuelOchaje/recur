import type { Metadata } from "next";
import "./globals.css";
import { WalletProvider } from "@/components/WalletProvider";
import { AppProvider } from "@/lib/app-context";

export const metadata: Metadata = {
  title: "Recur — rule receipts for recurring payments",
  description:
    "Say the payment rule once. Sign it once. The contract enforces it, and the receipt is permanent.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AppProvider>
          <WalletProvider>{children}</WalletProvider>
        </AppProvider>
      </body>
    </html>
  );
}
