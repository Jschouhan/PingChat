import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

/**
 * Online presence backed by the realtime presence channel. Every signed-in
 * client tracks itself under its user id; the returned set contains the ids
 * of everyone currently online. Also heartbeats `profiles.last_seen` so the
 * "last seen" label stays fresh.
 */
export function usePresence(userId: string | undefined): Set<string> {
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) return;

    const channel = supabase.channel("online-users", {
      config: { presence: { key: userId } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        setOnlineIds(new Set(Object.keys(channel.presenceState())));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ online_at: new Date().toISOString() });
        }
      });

    const beat = () => {
      void supabase
        .from("profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("id", userId);
    };
    beat();
    const interval = setInterval(beat, 60_000);
    window.addEventListener("beforeunload", beat);

    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeunload", beat);
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return onlineIds;
}
