import { supabase } from "@/integrations/supabase/client";

/** Ensure user-scoped writes use the ID bound to the current verified session. */
export async function assertCurrentUserId(expectedUserId: string): Promise<void> {
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    logIdentityError("Could not verify current auth user", error);
    throw new Error("Could not verify the signed-in account. Please try again.");
  }
  if (!data.user || data.user.id !== expectedUserId) {
    if (import.meta.env.DEV) {
      console.warn("[auth-identity] user-scoped request did not match current session", {
        hasCurrentUser: !!data.user,
        expectedIdMatchesSession: data.user?.id === expectedUserId,
      });
    }
    throw new Error("Your sign-in changed. Refresh the page and try again.");
  }
}

export function logDataApiError(
  context: string,
  error: {
    code?: string;
    message: string;
  },
  httpStatus?: number,
): void {
  if (!import.meta.env.DEV) return;
  console.error(`[data-api] ${context}`, {
    httpStatus,
    code: error.code,
    message: error.message,
  });
}

function logIdentityError(
  context: string,
  error: { message: string; status?: number | undefined },
): void {
  if (!import.meta.env.DEV) return;
  console.error(`[auth-identity] ${context}`, {
    httpStatus: error.status,
    message: error.message,
  });
}
