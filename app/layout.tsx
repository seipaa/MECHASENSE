import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { TelemetryProvider } from "@/components/TelemetryProvider";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Mechasense - Smart Motor Monitoring",
  description: "IoT-based predictive maintenance system for AC motors",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <TelemetryProvider>
          <Navbar />
          {/* Ruang untuk bottom tab bar di mobile */}
          <main className="pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
        </TelemetryProvider>
      </body>
    </html>
  );
}
