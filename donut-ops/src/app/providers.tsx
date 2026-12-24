"use client";
import React from "react";
import { SessionProvider } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/components/theme-provider";
import { MuiProvider } from "@/components/mui-provider";
import { Toaster } from "@/components/ui/sonner";
import { ConfirmProvider } from "@/components/confirm";

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15000, refetchOnWindowFocus: false, retry: 1 },
  },
});

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <MuiProvider>
        <SessionProvider>
          <QueryClientProvider client={qc}>
            <ConfirmProvider>
              {children}
              <Toaster position="top-right" />
            </ConfirmProvider>
          </QueryClientProvider>
        </SessionProvider>
      </MuiProvider>
    </ThemeProvider>
  );
}
