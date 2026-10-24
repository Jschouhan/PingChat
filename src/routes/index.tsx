import { useEffect } from "react";

import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";

import { BrandMark } from "@/components/chat/brand";
import { supabase } from "@/integrations/supabase/client";
import { safeAppPath, takePostAuthRedirect } from "@/lib/auth-redirect";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ping — Real-time Chat" },
      {
        name: "description",
        content:
          "Ping is a real-time chat app: direct messages, group chats, media sharing, reactions, typing indicators and read receipts.",
      },
      { property: "og:title", content: "Ping — Real-time Chat" },
      {
        property: "og:description",
        content:
          "Ping is a real-time chat app: direct messages, group chats, media sharing, reactions, typing indicators and read receipts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/** Splash router: signed-in users go to chats, everyone else to sign in. */
function Index() {
  const navigate = useNavigate();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) {
        // Honor a deep link (e.g. invite) stashed before an OAuth round-trip.
        const dest = safeAppPath(takePostAuthRedirect());
        if (dest) {
          router.history.replace(dest);
        } else {
          void navigate({ to: "/chat", replace: true });
        }
      } else {
        void navigate({ to: "/auth", replace: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [navigate, router]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
      <BrandMark className="h-16 w-16 animate-pulse-ring rounded-2xl" />
      <h1 className="text-2xl font-semibold text-foreground">Ping — Real-time Chat</h1>
      <p className="max-w-md text-center text-sm text-muted-foreground">
        Direct messages and group chats with instant delivery, photo and voice sharing, reactions,
        typing indicators, read receipts, and voice or video calls. Loading your conversations…
      </p>
    </div>
  );
}
