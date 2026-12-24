import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

import type { MessageType } from "./types";

export type MediaBucket = "avatars" | "chat-media" | "chat-backgrounds";

const SIGNED_URL_TTL = 60 * 60; // seconds

/** Create a short-lived signed URL for a private-bucket object. */
export async function getSignedUrl(bucket: MediaBucket, path: string): Promise<string | null> {
  if (/^https?:\/\//i.test(path)) return path;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL);
  if (error) {
    console.error("createSignedUrl failed", error);
    return null;
  }
  return data.signedUrl;
}

/** Signed URL as a cached react-query hook (refreshes before expiry). */
export function useSignedUrl(bucket: MediaBucket, path: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: ["signed-url", bucket, path],
    queryFn: () => (path ? getSignedUrl(bucket, path) : null),
    enabled: !!path,
    staleTime: (SIGNED_URL_TTL - 600) * 1000,
    gcTime: SIGNED_URL_TTL * 1000,
  });
  return data ?? null;
}

export function detectMessageType(mime: string): MessageType {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "file";
}

export interface UploadedFile {
  file_path: string;
  file_name: string;
  file_size: number;
  mime_type: string;
}

/** Upload a chat attachment under the chat's folder (enforced by storage RLS). */
export async function uploadChatFile(chatId: string, file: File): Promise<UploadedFile> {
  const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(-80);
  const path = `${chatId}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage
    .from("chat-media")
    .upload(path, file, { contentType: file.type });
  if (error) throw error;
  return {
    file_path: path,
    file_name: file.name,
    file_size: file.size,
    mime_type: file.type,
  };
}

/** Upload a user avatar; returns the storage path (versioned to bust caches). */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = (file.name.split(".").pop() ?? "png").toLowerCase();
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

/** Upload a group avatar under the chat folder; returns the storage path. */
export async function uploadGroupAvatar(chatId: string, file: File): Promise<string> {
  const ext = (file.name.split(".").pop() ?? "png").toLowerCase();
  const path = `${chatId}/group-avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("chat-media")
    .upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}
