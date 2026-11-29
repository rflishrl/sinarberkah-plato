"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: "light" | "dark" | "auto";
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

const SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
  (process.env.NODE_ENV !== "production" ? "1x00000000000000000000AA" : "");

export function TurnstileField({
  action = "login",
  resetSignal = 0,
  onTokenChange,
}: {
  action?: string;
  resetSignal?: number;
  onTokenChange: (token: string | null) => void;
}) {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbackRef = useRef(onTokenChange);
  const [loadFailed, setLoadFailed] = useState(!SITE_KEY);

  useEffect(() => {
    callbackRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    if (!SITE_KEY) return;
    const theme: "light" | "dark" = resolvedTheme === "dark" ? "dark" : "light";

    function renderWidget() {
      if (!containerRef.current || !window.turnstile || widgetIdRef.current !== null) {
        return;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        action,
        theme,
        callback: (token) => callbackRef.current(token),
        "expired-callback": () => callbackRef.current(null),
        "error-callback": () => callbackRef.current(null),
      });
    }

    if (window.turnstile) {
      renderWidget();
      return () => {
        if (widgetIdRef.current !== null && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
          callbackRef.current(null);
        }
      };
    }

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    const onLoad = () => renderWidget();
    const onError = () => {
      script?.remove();
      setLoadFailed(true);
    };

    if (!script) {
      script = document.createElement("script");
      script.src = TURNSTILE_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);

    return () => {
      script?.removeEventListener("load", onLoad);
      script?.removeEventListener("error", onError);
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
        callbackRef.current(null);
      }
    };
  }, [action, resolvedTheme]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current !== null && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetSignal]);

  if (loadFailed) {
    return (
      <p
        role="alert"
        className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
      >
        Widget keamanan gagal dimuat. Muat ulang halaman dan coba lagi.
      </p>
    );
  }

  return <div ref={containerRef} className="cf-turnstile min-h-[65px]" />;
}
