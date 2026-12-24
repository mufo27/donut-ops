import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai, Inter } from "next/font/google";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v14-appRouter";
import "./globals.css";
import Providers from "./providers";

const thai = IBM_Plex_Sans_Thai({
  subsets: ["thai"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-thai",
});
const latin = Inter({ subsets: ["latin"], variable: "--font-latin" });

export const metadata: Metadata = {
  title: "BranchFlow — ระบบศูนย์กระจายสินค้าและเครือข่ายสาขา",
  description: "รับเข้า–กระจายสินค้า · ขายปลีก/ส่ง · แดชบอร์ดตามบทบาท",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body
        className={thai.variable + " " + latin.variable}
        style={{
          fontFamily:
            "var(--font-thai), var(--font-latin), system-ui, sans-serif",
        }}
      >
        <AppRouterCacheProvider options={{ enableCssLayer: true }}>
          <Providers>{children}</Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
