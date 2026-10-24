import { supabase } from "@/integrations/supabase/client";
/**
 * Atomically find or create the 1:1 chat between two users.
 */
export async function ensureDirectChat(myId: string, otherId: string): Promise<string> {
  if (!myId || !otherId || myId === otherId) {
    throw new Error("Choose another registered user");
  }
  const { data, error } = await supabase.rpc("create_direct_chat", {
    _other_user_id: otherId,
  });
  if (error) throw error;
  if (!data) throw new Error("Chat could not be created");
  return data;
}
