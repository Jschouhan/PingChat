export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      blocked_users: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: {
          blocker_id?: string;
          blocked_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocked_users_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocked_users_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      privacy_preferences: {
        Row: {
          last_seen_visible: boolean;
          online_status_visible: boolean;
          profile_photo_visibility: string;
          read_receipts_enabled: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          last_seen_visible?: boolean;
          online_status_visible?: boolean;
          profile_photo_visibility?: string;
          read_receipts_enabled?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          last_seen_visible?: boolean;
          online_status_visible?: boolean;
          profile_photo_visibility?: string;
          read_receipts_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "privacy_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_preferences: {
        Row: {
          desktop_notifications_enabled: boolean;
          focus_indicators: boolean;
          high_contrast: boolean;
          reduced_motion: boolean;
          sounds_enabled: boolean;
          text_size: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          desktop_notifications_enabled?: boolean;
          focus_indicators?: boolean;
          high_contrast?: boolean;
          reduced_motion?: boolean;
          sounds_enabled?: boolean;
          text_size?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          desktop_notifications_enabled?: boolean;
          focus_indicators?: boolean;
          high_contrast?: boolean;
          reduced_motion?: boolean;
          sounds_enabled?: boolean;
          text_size?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attachments: {
        Row: {
          created_at: string;
          file_name: string;
          file_path: string;
          file_size: number | null;
          id: string;
          message_id: string;
          mime_type: string | null;
        };
        Insert: {
          created_at?: string;
          file_name: string;
          file_path: string;
          file_size?: number | null;
          id?: string;
          message_id: string;
          mime_type?: string | null;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          file_path?: string;
          file_size?: number | null;
          id?: string;
          message_id?: string;
          mime_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      call_history: {
        Row: {
          call_type: string;
          caller_id: string;
          chat_id: string;
          created_at: string;
          duration_seconds: number;
          ended_at: string | null;
          id: string;
          started_at: string;
          status: string;
        };
        Insert: {
          call_type: string;
          caller_id: string;
          chat_id: string;
          created_at?: string;
          duration_seconds?: number;
          ended_at?: string | null;
          id?: string;
          started_at?: string;
          status?: string;
        };
        Update: {
          call_type?: string;
          caller_id?: string;
          chat_id?: string;
          created_at?: string;
          duration_seconds?: number;
          ended_at?: string | null;
          id?: string;
          started_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "call_history_caller_id_fkey";
            columns: ["caller_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "call_history_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_members: {
        Row: {
          archived_at: string | null;
          chat_id: string;
          joined_at: string;
          last_read_at: string;
          locked_at: string | null;
          pinned_at: string | null;
          role: Database["public"]["Enums"]["group_role"];
          user_id: string;
        };
        Insert: {
          archived_at?: string | null;
          chat_id: string;
          joined_at?: string;
          last_read_at?: string;
          locked_at?: string | null;
          pinned_at?: string | null;
          role?: Database["public"]["Enums"]["group_role"];
          user_id: string;
        };
        Update: {
          archived_at?: string | null;
          chat_id?: string;
          joined_at?: string;
          last_read_at?: string;
          locked_at?: string | null;
          pinned_at?: string | null;
          role?: Database["public"]["Enums"]["group_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_members_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chats: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          created_by: string | null;
          direct_key: string | null;
          disappearing_after_seconds: number;
          id: string;
          last_message_at: string;
          name: string | null;
          type: Database["public"]["Enums"]["chat_type"];
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          direct_key?: string | null;
          disappearing_after_seconds?: number;
          id?: string;
          last_message_at?: string;
          name?: string | null;
          type?: Database["public"]["Enums"]["chat_type"];
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          direct_key?: string | null;
          disappearing_after_seconds?: number;
          id?: string;
          last_message_at?: string;
          name?: string | null;
          type?: Database["public"]["Enums"]["chat_type"];
        };
        Relationships: [
          {
            foreignKeyName: "chats_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_member_settings: {
        Row: {
          chat_id: string;
          user_id: string;
          muted_until: string | null;
          is_favorite: boolean;
          favorite_position: number;
          list_name: string;
          theme: string;
          background_image_path: string | null;
          background_position_x: number;
          background_position_y: number;
          background_zoom: number;
          background_fit: "cover" | "contain";
          background_overlay_opacity: number;
          updated_at: string;
        };
        Insert: {
          chat_id: string;
          user_id: string;
          muted_until?: string | null;
          is_favorite?: boolean;
          favorite_position?: number;
          list_name?: string;
          theme?: string;
          background_image_path?: string | null;
          background_position_x?: number;
          background_position_y?: number;
          background_zoom?: number;
          background_fit?: "cover" | "contain";
          background_overlay_opacity?: number;
          updated_at?: string;
        };
        Update: {
          chat_id?: string;
          user_id?: string;
          muted_until?: string | null;
          is_favorite?: boolean;
          favorite_position?: number;
          list_name?: string;
          theme?: string;
          background_image_path?: string | null;
          background_position_x?: number;
          background_position_y?: number;
          background_zoom?: number;
          background_fit?: "cover" | "contain";
          background_overlay_opacity?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      scheduled_calls: {
        Row: {
          id: string;
          chat_id: string;
          user_id: string;
          starts_at: string;
          call_type: string;
          time_zone: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          chat_id: string;
          user_id: string;
          starts_at: string;
          call_type: string;
          time_zone?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          chat_id?: string;
          user_id?: string;
          starts_at?: string;
          call_type?: string;
          time_zone?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      message_receipts: {
        Row: {
          message_id: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          message_id: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          message_id?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_receipts_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_receipts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          chat_id: string;
          content: string;
          created_at: string;
          deleted_at: string | null;
          edited_at: string | null;
          expires_at: string | null;
          forwarded_from_id: string | null;
          id: string;
          reply_to_id: string | null;
          sender_id: string | null;
          type: Database["public"]["Enums"]["message_type"];
        };
        Insert: {
          chat_id: string;
          content?: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          expires_at?: string | null;
          forwarded_from_id?: string | null;
          id?: string;
          reply_to_id?: string | null;
          sender_id?: string | null;
          type?: Database["public"]["Enums"]["message_type"];
        };
        Update: {
          chat_id?: string;
          content?: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          expires_at?: string | null;
          forwarded_from_id?: string | null;
          id?: string;
          reply_to_id?: string | null;
          sender_id?: string | null;
          type?: Database["public"]["Enums"]["message_type"];
        };
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_forwarded_from_id_fkey";
            columns: ["forwarded_from_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey";
            columns: ["reply_to_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          chat_id: string | null;
          created_at: string;
          id: string;
          read: boolean;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          chat_id?: string | null;
          created_at?: string;
          id?: string;
          read?: boolean;
          title: string;
          type?: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          chat_id?: string | null;
          created_at?: string;
          id?: string;
          read?: boolean;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          account_status: string;
          avatar_url: string | null;
          bio: string;
          created_at: string;
          display_name: string;
          id: string;
          last_seen: string;
          phone: string | null;
          updated_at: string;
          username: string;
          deletion_requested_at: string | null;
        };
        Insert: {
          avatar_url?: string | null;
          bio?: string;
          display_name: string;
          id: string;
          last_seen?: string;
          phone?: string | null;
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string;
          display_name?: string;
          last_seen?: string;
          phone?: string | null;
          username?: string;
        };
        Relationships: [];
      };
      reactions: {
        Row: {
          created_at: string;
          emoji: string;
          id: string;
          message_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          emoji: string;
          id?: string;
          message_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          emoji?: string;
          id?: string;
          message_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reactions_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reactions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_direct_chat: { Args: { _other_user_id: string }; Returns: string };
      create_group_chat: {
        Args: { _member_ids: string[]; _name: string };
        Returns: string;
      };
      find_profile_by_phone: {
        Args: { _phone: string };
        Returns: {
          avatar_url: string;
          bio: string;
          display_name: string;
          id: string;
          last_seen: string;
          username: string;
        }[];
      };
      get_chat_overview: {
        Args: never;
        Returns: {
          avatar_url: string;
          chat_id: string;
          chat_type: Database["public"]["Enums"]["chat_type"];
          last_content: string;
          last_created_at: string;
          last_deleted_at: string;
          last_message_at: string;
          last_sender_id: string;
          last_type: Database["public"]["Enums"]["message_type"];
          name: string;
          other_avatar_url: string;
          other_display_name: string;
          other_last_seen: string;
          other_user_id: string;
          pinned_at: string;
          unread_count: number;
        }[];
      };
      set_chat_disappearing: { Args: { _chat_id: string; _seconds: number }; Returns: undefined };
      get_scheduled_call_for_member: {
        Args: { _scheduled_call_id: string };
        Returns: {
          id: string;
          chat_id: string;
          starts_at: string;
          call_type: string;
          time_zone: string;
        }[];
      };
      is_chat_callable: { Args: { _chat_id: string }; Returns: boolean };
      get_my_account_status: { Args: never; Returns: string };
      is_phone_available: { Args: { _phone: string }; Returns: boolean };
      is_username_available: { Args: { _username: string }; Returns: boolean };
      my_phone: { Args: never; Returns: string };
      request_account_deletion: { Args: never; Returns: string };
      cancel_account_deletion: { Args: never; Returns: undefined };
      suspend_account: { Args: { target_user_id: string }; Returns: undefined };
      reactivate_account: { Args: { target_user_id: string }; Returns: undefined };
    };
    Enums: {
      chat_type: "direct" | "group";
      group_role: "admin" | "member";
      message_type: "text" | "image" | "video" | "audio" | "file";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      chat_type: ["direct", "group"],
      group_role: ["admin", "member"],
      message_type: ["text", "image", "video", "audio", "file"],
    },
  },
} as const;
