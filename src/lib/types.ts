// App-level domain types for the Ping chat application.

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  /** E.164-style phone number (+ followed by 6–15 digits), optional. */
  phone: string | null;
  last_seen: string;
  created_at?: string;
  updated_at?: string;
  account_status?: "active" | "suspended" | "deletion_pending";
  deletion_requested_at?: string | null;
}

export type ProfilePhotoVisibility = "everyone" | "contacts" | "nobody";

export interface PrivacyPreferences {
  user_id: string;
  online_status_visible: boolean;
  last_seen_visible: boolean;
  profile_photo_visibility: ProfilePhotoVisibility;
  read_receipts_enabled: boolean;
  updated_at?: string;
}

export type ChatType = "direct" | "group";
export type MessageType = "text" | "image" | "video" | "audio" | "file";
export type GroupRole = "admin" | "member";

/** Row returned by the get_chat_overview() RPC — powers the sidebar. */
export interface ChatOverview {
  chat_id: string;
  chat_type: ChatType;
  name: string | null;
  avatar_url: string | null;
  last_message_at: string;
  pinned_at: string | null;
  other_user_id: string | null;
  other_display_name: string | null;
  other_avatar_url: string | null;
  other_last_seen: string | null;
  last_content: string | null;
  last_type: MessageType | null;
  last_sender_id: string | null;
  last_created_at: string | null;
  last_deleted_at: string | null;
  unread_count: number;
  archived_at?: string | null;
  locked_at?: string | null;
}

export interface Attachment {
  id: string;
  message_id: string;
  file_path: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
}

export interface Reaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
}

export interface Receipt {
  message_id: string;
  user_id: string;
  status: "delivered" | "read";
}

export interface ReplyPreview {
  id: string;
  content: string;
  type: MessageType;
  deleted_at: string | null;
  expires_at?: string | null;
  sender: { display_name: string } | null;
}

export interface MessageSender {
  display_name: string;
  avatar_url: string | null;
}

export interface ChatMessage {
  id: string;
  chat_id: string;
  sender_id: string | null;
  content: string;
  type: MessageType;
  reply_to_id: string | null;
  forwarded_from_id: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  expires_at?: string | null;
  attachments: Attachment[];
  reactions: Reaction[];
  receipts: Receipt[];
  reply_to: ReplyPreview | null;
  sender: MessageSender | null;
}

export interface CallHistory {
  id: string;
  chat_id: string;
  caller_id: string;
  call_id?: string;
  receiver_id?: string | null;
  call_type: "audio" | "video";
  status:
    | "ringing"
    | "answered"
    | "completed"
    | "missed"
    | "declined"
    | "rejected"
    | "cancelled"
    | "failed";
  started_at: string;
  connected_at?: string | null;
  ended_at: string | null;
  duration_seconds: number;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  chat_id: string | null;
  read: boolean;
  created_at: string;
}

export interface ChatMember {
  chat_id: string;
  user_id: string;
  role: GroupRole;
  pinned_at: string | null;
  last_read_at: string;
  joined_at: string;
  archived_at: string | null;
  locked_at: string | null;
  profile: Profile;
}
