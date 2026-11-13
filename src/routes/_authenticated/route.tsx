import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { getAccountStatus } from "@/lib/account-status";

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
    const status = await getAccountStatus();
    if (status === "suspended" || status === "deletion_pending") {
      throw redirect({
        to: "/auth",
        search: { redirect: location.href },
      });
    }
    // `profile_missing` is expected on first OAuth login; useProfile creates
    // the profile with this same auth user ID when the route loads.
  },

  component: () => <Outlet />,
});
