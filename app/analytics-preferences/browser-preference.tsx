"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";

const key = "umami.disabled";
const messages = {
  checking: "Checking this browser...",
  included: "This browser allows analytics.",
  excluded: "Your visits are excluded from analytics.",
  unavailable: "Site storage is blocked. Analytics is off.",
};

function readPreference() {
  try {
    return localStorage.getItem(key) ? "excluded" : "included";
  } catch {
    return "unavailable";
  }
}

export default function BrowserPreference() {
  const [status, setStatus] = useState<keyof typeof messages>("checking");
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    function refresh(event?: StorageEvent | PageTransitionEvent) {
      if (event && "key" in event && event.key !== null && event.key !== key) return;
      setStatus(readPreference());
      setSaveFailed(false);
    }
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  function toggle() {
    const exclude = status === "included";
    try {
      if (exclude) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    } catch {
      // Read back the actual setting even when the browser rejects writes.
    }
    const saved = readPreference();
    setStatus(saved);
    setSaveFailed(saved !== (exclude ? "excluded" : "included"));
  }

  return (
    <Card className="mt-7 space-y-4 p-5 shadow-none sm:p-6">
      <Text as="p" role="status" weight="medium" className="text-lg">
        {messages[status]}
      </Text>
      {(status === "included" || status === "excluded") && (
        <Button type="button" onClick={toggle} className="min-h-12 w-full px-5 sm:w-auto">
          {status === "excluded" ? "Include my visits" : "Exclude my visits"}
        </Button>
      )}
      {saveFailed && (
        <Text as="p" role="alert" size="sm" className="text-primary">
          Could not save your choice. Check your browser's site storage settings.
        </Text>
      )}
    </Card>
  );
}
