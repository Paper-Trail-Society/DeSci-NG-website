import Footer from "@/components/shared/footer";
import PublicNav from "@/components/shared/public-nav";
import { AuthProvider } from "@/lib/contexts/auth-context";
import ReactQueryProviders from "@/lib/react-query/provider";
import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import AnalyticsNavigation from "./analytics-navigation";

const spaceGrotesk = Space_Grotesk({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Nubian",
  description:
    "Nubian is building an open-access research infrastructure that welcomes scholarly contributions from every discipline.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {process.env.NODE_ENV === "production" && (
          <script defer src="/nubian-analytics.js"></script>
        )}
      </head>
      <body className={`${spaceGrotesk.className} flex min-h-dvh flex-col antialiased`}>
        {process.env.NODE_ENV === "production" && <AnalyticsNavigation />}
        <ReactQueryProviders>
          <AuthProvider>
            <PublicNav />
            <div className="mx-auto w-full max-w-6xl grow px-6 pt-4 md:px-0 md:py-8">
              {children}
            </div>
          </AuthProvider>
        </ReactQueryProviders>
        <Footer />
        <Toaster richColors />
      </body>
    </html>
  );
}
