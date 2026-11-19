import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { SwRegister } from "@/components/SwRegister";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN || "http://localhost:3000"),
  title: { default: "Вигідно — радар цін на комп'ютерні деталі", template: "%s · Вигідно" },
  description: "Знаходимо комп'ютерні деталі, дешевші за ринок, і повідомляємо за хвилини. Оцінка чесної ціни, історія цін, підбір збірки під гру.",
  applicationName: "Вигідно",
  appleWebApp: { capable: true, title: "Вигідно", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F4F6FA",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="uk">
      <body>
        <a href="#main" className="skip">
          Перейти до змісту
        </a>
        {children}
        <SwRegister nonce={nonce} />
      </body>
    </html>
  );
}
