"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { ThemeProvider, useTheme } from "next-themes";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

const MediaDomainContext = createContext<string | undefined>(undefined);

export function useMediaDomain(): string | undefined {
  return useContext(MediaDomainContext);
}

function ColorSchemeMetaSync() {
  const { theme } = useTheme();

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="color-scheme"]'
    );
    if (!meta) return;
    meta.content =
      theme === "dark" ? "dark" : theme === "light" ? "light" : "light dark";
  }, [theme]);

  return null;
}

export function Providers({
  children,
  mediaDomain,
}: {
  children: ReactNode;
  mediaDomain?: string;
}) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <MediaDomainContext.Provider value={mediaDomain}>
        <ColorSchemeMetaSync />
        <TooltipProvider>
          {children}
          <Toaster richColors position="bottom-right" />
        </TooltipProvider>
      </MediaDomainContext.Provider>
    </ThemeProvider>
  );
}
