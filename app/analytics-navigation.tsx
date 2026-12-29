"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export default function AnalyticsNavigation() {
  const pathname = usePathname();
  useEffect(() => {
    window.dispatchEvent(new Event("nubian:route-change"));
  }, [pathname]);
  return null;
}
