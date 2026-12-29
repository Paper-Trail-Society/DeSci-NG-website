import type { Metadata } from "next";
import { Text } from "@/components/ui/text";
import BrowserPreference from "./browser-preference";

export const metadata: Metadata = {
  title: "Analytics preferences | Nubian Research",
  robots: { index: false, follow: false },
};

export default function AnalyticsPreferencesPage() {
  return (
    <main className="mx-auto min-h-screen max-w-xl py-10 sm:py-16">
      <Text as="h1" weight="bold" className="text-2xl sm:text-3xl">
        Analytics preferences
      </Text>
      <Text as="p" className="mt-3 leading-relaxed text-[var(--text-muted)]">
        Choose whether Nubian Research counts visits from this browser.
      </Text>
      <BrowserPreference />
      <Text as="p" size="sm" className="mt-6 leading-relaxed text-[var(--text-muted)]">
        Your choice applies to all Nubian tabs in this browser profile. Set it
        separately on other devices and browsers, or again if you clear site data.
      </Text>
    </main>
  );
}
