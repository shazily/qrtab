import { useEffect, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import { analyticsPage } from "@/lib/google-analytics";

type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

export function GoogleAnalytics({ measurementId, enabled }: { measurementId: string | null; enabled: boolean }) {
  const { pathname } = useLocation();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const page = analyticsPage(pathname);
    if (!enabled || !measurementId || window.location.hostname !== "qrtab.dufoodie.ae" || !page) {
      previous.current = null;
      return;
    }
    if (previous.current === page) return;
    const win = window as AnalyticsWindow;
    if (!win.gtag) {
      win.dataLayer = win.dataLayer || [];
      win.gtag = function () { win.dataLayer!.push(arguments); };
      win.gtag("set", "developer_id.dZjgwMW", true);
      win.gtag("js", new Date());
      win.gtag("config", measurementId, {
        send_page_view: false,
        page_location: page,
        page_referrer: "",
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
      document.head.appendChild(script);
    }
    win.gtag("event", "page_view", { page_location: page, page_referrer: "", page_title: pathname === "/" ? "QRtab by Dufoodie" : "Restaurant menu" });
    previous.current = page;
  }, [pathname, enabled, measurementId]);
  return null;
}