import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

// Auth gate: every route under _authenticated requires a live session.
// ssr: false because prerender has no session to check.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // On a fresh tab the session may still be rehydrating from storage, so
    // give it a couple of short retries before bouncing to sign-in.
    let session = (await supabase.auth.getSession()).data.session;
    for (let i = 0; !session && i < 3; i++) {
      await new Promise((r) => setTimeout(r, 150));
      session = (await supabase.auth.getSession()).data.session;
    }
    if (!session) {
      throw redirect({
        to: "/auth",
        search: { redirect: location.href },
      });
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("account_status")
      .eq("id", session.user.id)
      .maybeSingle();
    if (profile?.account_status === "suspended" || profile?.account_status === "deletion_pending") {
      throw redirect({
        to: "/auth",
        search: { redirect: location.href },
      });
    }
  },

  component: () => <Outlet />,
});
