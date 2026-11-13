import { supabase } from "@/integrations/supabase/client";

export type AccountStatus = "active" | "suspended" | "deletion_pending" | "profile_missing";

/** Read only the signed-in user's lifecycle state through the self-scoped RPC. */
export async function getAccountStatus(): Promise<AccountStatus> {
  const { data, error, status, statusText } = await supabase.rpc("get_my_account_status");
  if (error) {
    if (import.meta.env.DEV) {
      console.error("[account-status] verification request failed", {
        httpStatus: status,
        httpStatusText: statusText,
        code: error.code,
        message: error.message,
      });
    }
    throw new Error("Account status verification failed");
  }

  if (
    data !== "active" &&
    data !== "suspended" &&
    data !== "deletion_pending" &&
    data !== "profile_missing"
  ) {
    if (import.meta.env.DEV) {
      console.error("[account-status] verification returned an unexpected result", {
        resultType: typeof data,
      });
    }
    throw new Error("Account status verification returned an invalid response");
  }

  return data;
}
