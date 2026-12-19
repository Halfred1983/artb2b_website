"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const STORAGE_DAY_KEY = "artb2b_wv_day";
const STORAGE_MONTH_KEY = "artb2b_wv_month";
const STORAGE_ALL_KEY = "artb2b_wv_all";

function getUtcKeys() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return { dayKey: `${y}-${m}-${d}`, monthKey: `${y}-${m}` };
}

export function PageViewTracker() {
  const pathname = usePathname();
  const lastSentRef = useRef<{ path: string; at: number } | null>(null);

  useEffect(() => {
    if (!pathname) return;

    const nowMs = Date.now();
    const last = lastSentRef.current;
    // Deduplicate rapid duplicate fires (e.g. React StrictMode in dev)
    if (last && last.path === pathname && nowMs - last.at < 2000) {
      return;
    }
    lastSentRef.current = { path: pathname, at: nowMs };

    const { dayKey, monthKey } = getUtcKeys();
    let isNewDayVisitor = false;
    let isNewMonthVisitor = false;
    let isNewAllTimeVisitor = false;
    let lang = "en";

    try {
      if (localStorage.getItem(STORAGE_DAY_KEY) !== dayKey) {
        isNewDayVisitor = true;
        localStorage.setItem(STORAGE_DAY_KEY, dayKey);
      }
      if (localStorage.getItem(STORAGE_MONTH_KEY) !== monthKey) {
        isNewMonthVisitor = true;
        localStorage.setItem(STORAGE_MONTH_KEY, monthKey);
      }
      if (!localStorage.getItem(STORAGE_ALL_KEY)) {
        isNewAllTimeVisitor = true;
        localStorage.setItem(STORAGE_ALL_KEY, "1");
      }
      lang =
        document.documentElement.lang ||
        localStorage.getItem("artb2b_lang") ||
        "en";
    } catch {
      // Private browsing or blocked storage; still record page view
    }

    const payload = JSON.stringify({
      path: pathname,
      referrer: document.referrer || "",
      lang,
      isNewDayVisitor,
      isNewMonthVisitor,
      isNewAllTimeVisitor,
    });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        const queued = navigator.sendBeacon("/api/track-view", blob);
        if (queued) return;
      }
    } catch {
      // Fallback to fetch below
    }

    fetch("/api/track-view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Ignore network errors for analytics beacons
    });
  }, [pathname]);

  return null;
}
