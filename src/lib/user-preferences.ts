import { supabase } from "@/integrations/supabase/client";

export interface NotificationPreferences {
  sounds_enabled: boolean;
  desktop_notifications_enabled: boolean;
}

export const defaultNotificationPreferences: NotificationPreferences = {
  sounds_enabled: true,
  desktop_notifications_enabled: false,
};

export function isAuthSessionNotReady(error: unknown): boolean {
  return error instanceof Error && error.message === "AUTH_SESSION_NOT_READY";
}

export function isMissingUserPreferencesTable(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string };
  return (
    candidate.code === "42P01" ||
    candidate.message?.toLowerCase().includes("user_preferences") === true
  );
}

/**
 * Loads notification settings only for the restored authenticated session.
 * A missing row is the first-use case and is provisioned with database defaults.
 */
export async function loadNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session || session.user.id !== userId) {
    throw new Error("AUTH_SESSION_NOT_READY");
  }

  const { data, error } = await supabase
    .from("user_preferences")
    .select("sounds_enabled, desktop_notifications_enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  const { data: created, error: createError } = await supabase
    .from("user_preferences")
    .insert({
      user_id: userId,
      ...defaultNotificationPreferences,
    })
    .select("sounds_enabled, desktop_notifications_enabled")
    .single();
  if (createError) {
    if (createError.code !== "23505") throw createError;
    const { data: existing, error: rereadError } = await supabase
      .from("user_preferences")
      .select("sounds_enabled, desktop_notifications_enabled")
      .eq("user_id", userId)
      .single();
    if (rereadError) throw rereadError;
    return existing;
  }
  return created;
}

export async function saveNotificationPreferences(
  userId: string,
  preferences: Partial<NotificationPreferences>,
) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) {
    throw new Error("AUTH_SESSION_NOT_READY");
  }
  const { error } = await supabase.from("user_preferences").upsert({
    user_id: userId,
    ...preferences,
  });
  if (error) throw error;
}
