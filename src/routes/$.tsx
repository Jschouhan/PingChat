import { useEffect } from "react";

import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { BrandMark } from "@/components/chat/brand";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/$")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Page not found — Ping" },
      {
        name: "description",
        content: "This Ping page doesn't exist. Head back to your chats.",
      },
      { property: "og:title", content: "Page not found — Ping" },
      {
        property: "og:description",
        content: "This Ping page doesn't exist. Head back to your chats.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CatchAll,
});

/**
 * Unknown URLs (stale links, refreshes on removed paths) send the visitor to
 * the right place instead of a dead end: chats when signed in, sign-in if not.
 */
function CatchAll() {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      void navigate({ to: data.session ? "/chat" : "/auth", replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <BrandMark className="h-14 w-14 rounded-2xl" />
      <h1 className="text-xl font-semibold text-foreground">Page not found</h1>
      <p className="text-sm text-muted-foreground">Taking you back to Ping…</p>
    </div>
  );
}
