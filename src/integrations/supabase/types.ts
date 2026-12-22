export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      api_account_rate: {
        Row: {
          calls: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          user_id: string
          window_start: string
        }
        Update: {
          calls?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          last_used_at: string | null
          name: string
          prefix: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          last_used_at?: string | null
          name: string
          prefix: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          last_used_at?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      api_rate: {
        Row: {
          calls: number
          key_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          key_id: string
          window_start: string
        }
        Update: {
          calls?: number
          key_id?: string
          window_start?: string
        }
        Relationships: []
      }
      api_usage: {
        Row: {
          calls: number
          month: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          month: string
          user_id: string
        }
        Update: {
          calls?: number
          month?: string
          user_id?: string
        }
        Relationships: []
      }
      custom_domains: {
        Row: {
          created_at: string
          domain: string
          id: string
          status: string
          user_id: string
          verification_token: string
          verified_at: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          id?: string
          status?: string
          user_id: string
          verification_token?: string
          verified_at?: string | null
          visibility?: string
        }
        Update: {
          created_at?: string
          domain?: string
          id?: string
          status?: string
          user_id?: string
          verification_token?: string
          verified_at?: string | null
          visibility?: string
        }
        Relationships: []
      }
      inbound_mailboxes: {
        Row: {
          created_at: string
          domain: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          user_id: string
          username: string
        }
        Update: {
          created_at?: string
          domain?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      inbound_messages: {
        Row: {
          dedupe_key: string
          domain: string
          html: string
          id: number
          received_at: string
          sender: string
          subject: string
          username: string
        }
        ComputedFields: never
        Insert: {
          dedupe_key: string
          domain: string
          html: string
          id?: never
          received_at?: string
          sender: string
          subject: string
          username: string
        }
        Update: {
          dedupe_key?: string
          domain?: string
          html?: string
          id?: never
          received_at?: string
          sender?: string
          subject?: string
          username?: string
        }
        Relationships: []
      }
      mail_provider_domain_cache: {
        Row: {
          domains: string[]
          origin: string
          retry_after: string
          validated_at: string
        }
        ComputedFields: never
        Insert: {
          domains: string[]
          origin: string
          retry_after: string
          validated_at: string
        }
        Update: {
          domains?: string[]
          origin?: string
          retry_after?: string
          validated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_account_domain: {
        Args: { _domain: string; _user_id: string; _visibility: string }
        Returns: string
      }
      add_custom_domain: { Args: { _domain: string }; Returns: string }
      claim_inbound_mailbox: {
        Args: { _domain: string; _user_id: string; _username: string }
        Returns: boolean
      }
      consume_api_call: { Args: { _hash: string }; Returns: string }
      create_api_key: {
        Args: { _hash: string; _name: string; _prefix: string }
        Returns: string
      }
      revoke_api_key: { Args: { _id: string }; Returns: undefined }
      set_domain_visibility: {
        Args: { _id: string; _visibility: string }
        Returns: undefined
      }
      store_inbound_message: {
        Args: {
          _dedupe_key: string
          _domain: string
          _html: string
          _sender: string
          _subject: string
          _username: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
