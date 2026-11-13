import { useEffect, useRef, useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { assertCurrentUserId, logDataApiError } from "@/lib/auth-identity";
import type { PrivacyPreferences, Profile } from "@/lib/types";

/** Columns readable through general profile reads (phone is owner-only). */
const PROFILE_COLUMNS = "id,username,display_name,avatar_url,bio,last_seen,created_at,updated_at";

/** Reactive auth user — null when signed out. */
export function useAuthUser() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const previousUserId = useRef<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      previousUserId.current = data.user?.id ?? null;
      setUser(data.user);
      setLoading(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      if (!nextUser || (previousUserId.current && previousUserId.current !== nextUser.id)) {
        queryClient.clear();
      }
      previousUserId.current = nextUser?.id ?? null;
      setUser(nextUser);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, [queryClient]);

  return { user, loading };
}

/**
 * Current user's profile. Profiles are created lazily on first load because
 * the hosted auth schema does not allow signup triggers — the insert is
 * idempotent (upsert on user id) and the username is derived from the email
 * plus a unique suffix from the user id.
 */
export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Profile> => {
      // Phone numbers are not readable through general profile reads — the
      // owner fetches their own via a dedicated function.
      const { data, error, status } = await supabase
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", userId!)
        .maybeSingle();
      if (error) {
        logDataApiError("Read profile", error, status);
        throw error;
      }
      if (data) {
        const { data: ownPhone } = await supabase.rpc("my_phone");
        return { ...data, phone: ownPhone ?? null } as Profile;
      }

      const { data: userData } = await supabase.auth.getUser();
      const u = userData.user;
      if (!u) throw new Error("Not signed in");
      if (u.id !== userId) {
        throw new Error("The current auth user does not match the profile being initialized.");
      }
      const meta = u.user_metadata ?? {};
      const chosen = (meta["username"] as string | undefined)
        ?.toLowerCase()
        .replace(/[^a-z0-9_]/g, "");
      const base =
        chosen ||
        (u.email?.split("@")[0] ?? "user")
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "")
          .slice(0, 20) ||
        "user";
      const displayName =
        (meta["display_name"] as string | undefined) ??
        (meta["full_name"] as string | undefined) ??
        base;
      const phone = (meta["phone"] as string | undefined) ?? u.phone ?? null;
      const idSuffix = u.id.replace(/-/g, "");
      const candidates = [
        base,
        `${base.slice(0, 12)}_${idSuffix.slice(0, 6)}`,
        `${base.slice(0, 12)}_${idSuffix.slice(6, 12)}`,
      ];

      // Usernames are globally unique — if the chosen one is taken, fall back
      // to a suffixed variant so profile creation never blocks sign-in.
      for (const candidate of candidates) {
        const { error: insertError, status: insertStatus } = await supabase
          .from("profiles")
          .insert({
            id: u.id,
            username: candidate,
            display_name: displayName,
            avatar_url: (meta["avatar_url"] as string | undefined) ?? null,
            phone,
          });
        if (!insertError) {
          const {
            data: created,
            error: readError,
            status: readStatus,
          } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", u.id).single();
          if (readError) {
            logDataApiError("Read newly created profile", readError, readStatus);
            throw readError;
          }
          return { ...created, phone } as Profile;
        }

        // A concurrent tab may have created the profile between the initial
        // read and this insert. Read the existing profile using the scoped
        // columns permitted by the database policy.
        if (insertError.code === "23505") {
          const {
            data: existing,
            error: readError,
            status: readStatus,
          } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", u.id).maybeSingle();
          if (existing) return { ...existing, phone } as Profile;
          if (readError) {
            logDataApiError("Read profile after concurrent creation", readError, readStatus);
            throw readError;
          }
        }

        // 23505 = unique violation (username or phone already used).
        if (insertError.code !== "23505") {
          logDataApiError("Create profile", insertError, insertStatus);
          throw insertError;
        }
      }
      throw new Error(
        "Could not create your profile. Your username or phone number may already be in use.",
      );
    },
  });
}

/** Private visibility and receipt controls for the signed-in user. */
export function usePrivacyPreferences(userId: string | undefined) {
  return useQuery({
    queryKey: ["privacy-preferences", userId],
    enabled: !!userId,
    queryFn: async (): Promise<PrivacyPreferences> => {
      await assertCurrentUserId(userId!);
      const { data, error, status } = await supabase
        .from("privacy_preferences")
        .select("*")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) {
        logDataApiError("Read privacy preferences", error, status);
        throw error;
      }
      if (data) return data as PrivacyPreferences;

      const defaults: PrivacyPreferences = {
        user_id: userId!,
        online_status_visible: true,
        last_seen_visible: true,
        profile_photo_visibility: "everyone",
        read_receipts_enabled: true,
      };
      const {
        data: created,
        error: insertError,
        status: insertStatus,
      } = await supabase.from("privacy_preferences").insert(defaults).select("*").single();
      if (!insertError && created) return created as PrivacyPreferences;

      // Another tab can insert the same PK after our read. Re-read that
      // account's row instead of treating a duplicate as a settings failure.
      if (insertError?.code === "23505") {
        const {
          data: existing,
          error: readError,
          status: readStatus,
        } = await supabase
          .from("privacy_preferences")
          .select("*")
          .eq("user_id", userId!)
          .maybeSingle();
        if (readError) {
          logDataApiError(
            "Read privacy preferences after concurrent creation",
            readError,
            readStatus,
          );
          throw readError;
        }
        if (existing) return existing as PrivacyPreferences;
      }

      if (insertError) {
        logDataApiError("Create privacy preferences", insertError, insertStatus);
        throw insertError;
      }
      throw new Error("Privacy preferences were not returned after creation.");
    },
  });
}
