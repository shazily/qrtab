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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      analytics_cache: {
        Row: {
          cache_key: string
          payload: NonNullable<Json>
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          payload: NonNullable<Json>
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          cache_key?: string
          payload?: NonNullable<Json>
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_cache_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booking_at: string
          branch_id: string | null
          created_at: string
          created_by: string | null
          guest_name: string
          id: string
          kind: string
          notes: string | null
          party_size: number
          phone: string | null
          restaurant_id: string
          status: string
          tables_note: string | null
        }
        ComputedFields: never
        Insert: {
          booking_at: string
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          guest_name: string
          id?: string
          kind?: string
          notes?: string | null
          party_size?: number
          phone?: string | null
          restaurant_id: string
          status?: string
          tables_note?: string | null
        }
        Update: {
          booking_at?: string
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          guest_name?: string
          id?: string
          kind?: string
          notes?: string | null
          party_size?: number
          phone?: string | null
          restaurant_id?: string
          status?: string
          tables_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          created_at: string
          id: string
          name: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          name: string
          restaurant_id: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          name?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_events: {
        Row: {
          checklist: NonNullable<Json>
          client_name: string
          created_at: string
          created_by: string | null
          deposit: number
          estimated_value: number
          event_at: string
          guests: number
          id: string
          menu_notes: string | null
          phone: string | null
          restaurant_id: string
          status: string
          venue: string
          venue_address: string | null
        }
        ComputedFields: never
        Insert: {
          checklist?: NonNullable<Json>
          client_name: string
          created_at?: string
          created_by?: string | null
          deposit?: number
          estimated_value?: number
          event_at: string
          guests?: number
          id?: string
          menu_notes?: string | null
          phone?: string | null
          restaurant_id: string
          status?: string
          venue?: string
          venue_address?: string | null
        }
        Update: {
          checklist?: NonNullable<Json>
          client_name?: string
          created_at?: string
          created_by?: string | null
          deposit?: number
          estimated_value?: number
          event_at?: string
          guests?: number
          id?: string
          menu_notes?: string | null
          phone?: string | null
          restaurant_id?: string
          status?: string
          venue?: string
          venue_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catering_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_specials: {
        Row: {
          day_of_week: number
          id: string
          menu_item_id: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          id?: string
          menu_item_id: string
          restaurant_id: string
        }
        Update: {
          day_of_week?: number
          id?: string
          menu_item_id?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_specials_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_specials_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_accounts: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_grants: {
        Row: {
          ends_at: string | null
          feature_key: string
          id: string
          restaurant_id: string
          revoked_at: string | null
          source: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          ends_at?: string | null
          feature_key: string
          id?: string
          restaurant_id: string
          revoked_at?: string | null
          source: string
          starts_at?: string
        }
        Update: {
          ends_at?: string | null
          feature_key?: string
          id?: string
          restaurant_id?: string
          revoked_at?: string | null
          source?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_grants_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_otps: {
        Row: {
          code: string
          consumed: boolean
          created_at: string
          expires_at: string
          id: string
          phone: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          consumed?: boolean
          created_at?: string
          expires_at: string
          id?: string
          phone: string
          restaurant_id: string
        }
        Update: {
          code?: string
          consumed?: boolean
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_otps_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string
          points: number
          restaurant_id: string
          visits: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone: string
          points?: number
          restaurant_id: string
          visits?: number
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string
          points?: number
          restaurant_id?: string
          visits?: number
        }
        Relationships: [
          {
            foreignKeyName: "guest_profiles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      impersonation_logs: {
        Row: {
          ended_at: string | null
          id: string
          mode: string
          platform_user_id: string
          restaurant_id: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          id?: string
          mode?: string
          platform_user_id: string
          restaurant_id: string
          started_at?: string
        }
        Update: {
          ended_at?: string | null
          id?: string
          mode?: string
          platform_user_id?: string
          restaurant_id?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "impersonation_logs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_events: {
        Row: {
          created_at: string
          guest_profile_id: string
          id: string
          order_id: string | null
          points: number
          reason: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_profile_id: string
          id?: string
          order_id?: string | null
          points?: number
          reason?: string
          restaurant_id: string
        }
        Update: {
          created_at?: string
          guest_profile_id?: string
          id?: string
          order_id?: string | null
          points?: number
          reason?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_events_guest_profile_id_fkey"
            columns: ["guest_profile_id"]
            isOneToOne: false
            referencedRelation: "guest_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          image_urls: string[]
          name: string
          restaurant_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          image_urls?: string[]
          name: string
          restaurant_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          image_urls?: string[]
          name?: string
          restaurant_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_daily_stats: {
        Row: {
          count: number
          day: string
          kind: string
          ref: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          kind: string
          ref?: string
          restaurant_id: string
        }
        Update: {
          count?: number
          day?: string
          kind?: string
          ref?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_daily_stats_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_discovery_daily: {
        Row: {
          day: string
          event_type: string
          hit_count: number
          platform: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          event_type: string
          hit_count?: number
          platform: string
          restaurant_id: string
        }
        Update: {
          day?: string
          event_type?: string
          hit_count?: number
          platform?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_discovery_daily_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_imports: {
        Row: {
          claim_token: string
          claimed_restaurant_id: string | null
          client_hash: string
          created_at: string
          error: string | null
          file_count: number
          id: string
          menu: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          claim_token?: string
          claimed_restaurant_id?: string | null
          client_hash: string
          created_at?: string
          error?: string | null
          file_count: number
          id?: string
          menu?: Json | null
          status?: string
        }
        Update: {
          claim_token?: string
          claimed_restaurant_id?: string | null
          client_hash?: string
          created_at?: string
          error?: string | null
          file_count?: number
          id?: string
          menu?: Json | null
          status?: string
        }
        Relationships: []
      }
      menu_item_variants: {
        Row: {
          id: string
          menu_item_id: string
          price: number
          restaurant_id: string
          sort_order: number
          variant_name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          menu_item_id: string
          price?: number
          restaurant_id: string
          sort_order?: number
          variant_name: string
        }
        Update: {
          id?: string
          menu_item_id?: string
          price?: number
          restaurant_id?: string
          sort_order?: number
          variant_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_variants_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_variants_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          allergens: string[]
          base_price: number
          category_id: string | null
          created_at: string
          day_tags: string[]
          diet_tags: string[]
          group_tag: string | null
          id: string
          image_url: string | null
          ingredients: string | null
          is_active: boolean
          is_available: boolean
          is_popular: boolean
          is_spicy: boolean
          is_veg: boolean
          meal_periods: string[]
          name: string
          notes: string | null
          prep_minutes: number | null
          preparation: string | null
          restaurant_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          base_price?: number
          category_id?: string | null
          created_at?: string
          day_tags?: string[]
          diet_tags?: string[]
          group_tag?: string | null
          id?: string
          image_url?: string | null
          ingredients?: string | null
          is_active?: boolean
          is_available?: boolean
          is_popular?: boolean
          is_spicy?: boolean
          is_veg?: boolean
          meal_periods?: string[]
          name: string
          notes?: string | null
          prep_minutes?: number | null
          preparation?: string | null
          restaurant_id: string
          sort_order?: number
        }
        Update: {
          allergens?: string[]
          base_price?: number
          category_id?: string | null
          created_at?: string
          day_tags?: string[]
          diet_tags?: string[]
          group_tag?: string | null
          id?: string
          image_url?: string | null
          ingredients?: string | null
          is_active?: boolean
          is_available?: boolean
          is_popular?: boolean
          is_spicy?: boolean
          is_veg?: boolean
          meal_periods?: string[]
          name?: string
          notes?: string | null
          prep_minutes?: number | null
          preparation?: string | null
          restaurant_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_label: string | null
          actor_user_id: string | null
          created_at: string
          id: string
          note: string | null
          order_id: string
          previous_status: string | null
          restaurant_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_label?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
          previous_status?: string | null
          restaurant_id: string
          status: string
        }
        Update: {
          actor_label?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
          previous_status?: string | null
          restaurant_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          added_by: string
          created_at: string
          id: string
          item_name: string
          menu_item_id: string | null
          order_id: string
          quantity: number
          restaurant_id: string
          status: Database["public"]["Enums"]["item_status"]
          unit_price: number
          variant_id: string | null
          variant_name: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string
          created_at?: string
          id?: string
          item_name: string
          menu_item_id?: string | null
          order_id: string
          quantity?: number
          restaurant_id: string
          status?: Database["public"]["Enums"]["item_status"]
          unit_price?: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Update: {
          added_by?: string
          created_at?: string
          id?: string
          item_name?: string
          menu_item_id?: string | null
          order_id?: string
          quantity?: number
          restaurant_id?: string
          status?: Database["public"]["Enums"]["item_status"]
          unit_price?: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "menu_item_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_ratings: {
        Row: {
          branch_id: string
          comment: string | null
          created_at: string
          id: string
          rating: number
          restaurant_id: string
          table_session_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          restaurant_id: string
          table_session_id: string
        }
        Update: {
          branch_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          restaurant_id?: string
          table_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_ratings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_ratings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_ratings_table_session_id_fkey"
            columns: ["table_session_id"]
            isOneToOne: true
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      ordering_audit_log: {
        Row: {
          actor_user_id: string | null
          created_at: string
          id: string
          new_value: boolean
          old_value: boolean
          restaurant_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          new_value: boolean
          old_value: boolean
          restaurant_id: string
          source: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          new_value?: boolean
          old_value?: boolean
          restaurant_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "ordering_audit_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          approval_status: string
          bill_snapshot: Json | null
          branch_id: string
          created_at: string
          delivery_platform: string | null
          external_order_number: string | null
          fulfillment_type: string
          id: string
          is_demo_order: boolean
          is_printed: boolean
          promo_code: string | null
          restaurant_id: string
          source: string
          status_note: string | null
          submitted_at: string | null
          table_session_id: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          bill_snapshot?: Json | null
          branch_id: string
          created_at?: string
          delivery_platform?: string | null
          external_order_number?: string | null
          fulfillment_type?: string
          id?: string
          is_demo_order?: boolean
          is_printed?: boolean
          promo_code?: string | null
          restaurant_id: string
          source?: string
          status_note?: string | null
          submitted_at?: string | null
          table_session_id: string
        }
        Update: {
          approval_status?: string
          bill_snapshot?: Json | null
          branch_id?: string
          created_at?: string
          delivery_platform?: string | null
          external_order_number?: string | null
          fulfillment_type?: string
          id?: string
          is_demo_order?: boolean
          is_printed?: boolean
          promo_code?: string | null
          restaurant_id?: string
          source?: string
          status_note?: string | null
          submitted_at?: string | null
          table_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_table_session_id_fkey"
            columns: ["table_session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pairing_rules: {
        Row: {
          created_at: string
          id: string
          reason: string
          restaurant_id: string
          source_group: string
          target_group: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string
          restaurant_id: string
          source_group: string
          target_group: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          restaurant_id?: string
          source_group?: string
          target_group?: string
        }
        Relationships: [
          {
            foreignKeyName: "pairing_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      pairing_stats: {
        Row: {
          co_orders: number
          id: string
          item_a: string
          item_b: string
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          co_orders?: number
          id?: string
          item_a: string
          item_b: string
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          co_orders?: number
          id?: string
          item_a?: string
          item_b?: string
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pairing_stats_item_a_fkey"
            columns: ["item_a"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pairing_stats_item_b_fkey"
            columns: ["item_b"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pairing_stats_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      restaurant_billing: {
        Row: {
          country: string
          delivery_charge: number
          restaurant_id: string
          service_rate: number
          tax_label: string
          tax_rate: number
        }
        ComputedFields: never
        Insert: {
          country?: string
          delivery_charge?: number
          restaurant_id: string
          service_rate?: number
          tax_label?: string
          tax_rate?: number
        }
        Update: {
          country?: string
          delivery_charge?: number
          restaurant_id?: string
          service_rate?: number
          tax_label?: string
          tax_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_billing_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_integrations: {
        Row: {
          contact_email: string | null
          created_at: string
          external_ref: string | null
          id: string
          kind: string
          notes: string | null
          provider: string
          restaurant_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          created_at?: string
          external_ref?: string | null
          id?: string
          kind: string
          notes?: string | null
          provider: string
          restaurant_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          external_ref?: string | null
          id?: string
          kind?: string
          notes?: string | null
          provider?: string
          restaurant_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_integrations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_offers: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_active: boolean
          kind: string
          restaurant_id: string
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          restaurant_id: string
          sort_order?: number
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          restaurant_id?: string
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_offers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_promos: {
        Row: {
          active: boolean
          audience: string
          code: string
          created_at: string
          deal_price: number | null
          deal_type: string
          description: string | null
          expires_at: string | null
          id: string
          kind: string
          min_order: number
          points_required: number | null
          restaurant_id: string
          starts_at: string | null
          target_item_id: string | null
          title: string
          value: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audience?: string
          code: string
          created_at?: string
          deal_price?: number | null
          deal_type?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          kind: string
          min_order?: number
          points_required?: number | null
          restaurant_id: string
          starts_at?: string | null
          target_item_id?: string | null
          title?: string
          value: number
        }
        Update: {
          active?: boolean
          audience?: string
          code?: string
          created_at?: string
          deal_price?: number | null
          deal_type?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          min_order?: number
          points_required?: number | null
          restaurant_id?: string
          starts_at?: string | null
          target_item_id?: string | null
          title?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_promos_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_promos_target_item_id_fkey"
            columns: ["target_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_tables: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          is_service_station: boolean
          qr_token: string
          restaurant_id: string
          table_number: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          is_service_station?: boolean
          qr_token?: string
          restaurant_id: string
          table_number: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          is_service_station?: boolean
          qr_token?: string
          restaurant_id?: string
          table_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_tables_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          accent_color: string
          ai_profile: NonNullable<Json>
          allergen_settings: NonNullable<Json>
          auto_send_to_kitchen: boolean
          created_at: string
          default_prep_minutes: number
          description: string | null
          dessert_nudge_threshold: number
          dufoodie_link_status: string | null
          dufoodie_slug: string | null
          google_listing_url: string | null
          google_place_id: string | null
          guest_status_message: string | null
          guest_wizard: NonNullable<Json>
          id: string
          is_demo: boolean
          is_test_restaurant: boolean
          logo_url: string | null
          loyalty_points_per_currency: number
          loyalty_redeem_points: number
          loyalty_redeem_value: number
          max_branches: number
          max_tables: number
          name: string
          ordering_enabled: boolean
          plan: string
          primary_color: string
          review_reward: NonNullable<Json>
          slug: string
          social_links: NonNullable<Json>
          wifi_password: string | null
          wifi_ssid: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          ai_profile?: NonNullable<Json>
          allergen_settings?: NonNullable<Json>
          auto_send_to_kitchen?: boolean
          created_at?: string
          default_prep_minutes?: number
          description?: string | null
          dessert_nudge_threshold?: number
          dufoodie_link_status?: string | null
          dufoodie_slug?: string | null
          google_listing_url?: string | null
          google_place_id?: string | null
          guest_status_message?: string | null
          guest_wizard?: NonNullable<Json>
          id?: string
          is_demo?: boolean
          is_test_restaurant?: boolean
          logo_url?: string | null
          loyalty_points_per_currency?: number
          loyalty_redeem_points?: number
          loyalty_redeem_value?: number
          max_branches?: number
          max_tables?: number
          name: string
          ordering_enabled?: boolean
          plan?: string
          primary_color?: string
          review_reward?: NonNullable<Json>
          slug: string
          social_links?: NonNullable<Json>
          wifi_password?: string | null
          wifi_ssid?: string | null
        }
        Update: {
          accent_color?: string
          ai_profile?: NonNullable<Json>
          allergen_settings?: NonNullable<Json>
          auto_send_to_kitchen?: boolean
          created_at?: string
          default_prep_minutes?: number
          description?: string | null
          dessert_nudge_threshold?: number
          dufoodie_link_status?: string | null
          dufoodie_slug?: string | null
          google_listing_url?: string | null
          google_place_id?: string | null
          guest_status_message?: string | null
          guest_wizard?: NonNullable<Json>
          id?: string
          is_demo?: boolean
          is_test_restaurant?: boolean
          logo_url?: string | null
          loyalty_points_per_currency?: number
          loyalty_redeem_points?: number
          loyalty_redeem_value?: number
          max_branches?: number
          max_tables?: number
          name?: string
          ordering_enabled?: boolean
          plan?: string
          primary_color?: string
          review_reward?: NonNullable<Json>
          slug?: string
          social_links?: NonNullable<Json>
          wifi_password?: string | null
          wifi_ssid?: string | null
        }
        Relationships: []
      }
      reward_claim_limits: {
        Row: {
          attempts: number
          table_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          table_id: string
          window_start?: string
        }
        Update: {
          attempts?: number
          table_id?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_claim_limits_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: true
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_codes: {
        Row: {
          channel: string
          code: string
          created_at: string
          expires_at: string
          id: string
          issued_by: string
          issued_label: string
          menu_item_id: string | null
          redeemed_at: string | null
          restaurant_id: string
          reward_title: string
          table_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          code: string
          created_at?: string
          expires_at: string
          id?: string
          issued_by: string
          issued_label?: string
          menu_item_id?: string | null
          redeemed_at?: string | null
          restaurant_id: string
          reward_title: string
          table_id: string
        }
        Update: {
          channel?: string
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          issued_by?: string
          issued_label?: string
          menu_item_id?: string | null
          redeemed_at?: string | null
          restaurant_id?: string
          reward_title?: string
          table_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_codes_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_codes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_codes_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_users: {
        Row: {
          branch_id: string | null
          created_at: string
          email: string | null
          id: string
          restaurant_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          restaurant_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          restaurant_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_users_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_users_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      table_sessions: {
        Row: {
          allergies: string[]
          appetite: string | null
          branch_id: string
          closed_at: string | null
          created_at: string
          demo_visit_id: string | null
          diet_preferences: string[]
          guest_profile_id: string | null
          id: string
          party_size: number | null
          restaurant_id: string
          status: Database["public"]["Enums"]["session_status"]
          table_id: string
          token: string
          waiter_called_at: string | null
          waiter_id: string | null
        }
        ComputedFields: never
        Insert: {
          allergies?: string[]
          appetite?: string | null
          branch_id: string
          closed_at?: string | null
          created_at?: string
          demo_visit_id?: string | null
          diet_preferences?: string[]
          guest_profile_id?: string | null
          id?: string
          party_size?: number | null
          restaurant_id: string
          status?: Database["public"]["Enums"]["session_status"]
          table_id: string
          token: string
          waiter_called_at?: string | null
          waiter_id?: string | null
        }
        Update: {
          allergies?: string[]
          appetite?: string | null
          branch_id?: string
          closed_at?: string | null
          created_at?: string
          demo_visit_id?: string | null
          diet_preferences?: string[]
          guest_profile_id?: string | null
          id?: string
          party_size?: number | null
          restaurant_id?: string
          status?: Database["public"]["Enums"]["session_status"]
          table_id?: string
          token?: string
          waiter_called_at?: string | null
          waiter_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "table_sessions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_sessions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_sessions_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_sessions_waiter_id_fkey"
            columns: ["waiter_id"]
            isOneToOne: false
            referencedRelation: "staff_users"
            referencedColumns: ["id"]
          },
        ]
      }
      upgrade_requests: {
        Row: {
          contact_name: string
          created_at: string
          id: string
          notes: string | null
          phone_e164: string
          requested_by_user_id: string
          restaurant_id: string
          status: string
          table_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          created_at?: string
          id?: string
          notes?: string | null
          phone_e164: string
          requested_by_user_id: string
          restaurant_id: string
          status?: string
          table_count: number
          updated_at?: string
        }
        Update: {
          contact_name?: string
          created_at?: string
          id?: string
          notes?: string | null
          phone_e164?: string
          requested_by_user_id?: string
          restaurant_id?: string
          status?: string
          table_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "upgrade_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_order_action: {
        Args: {
          _action: string
          _note?: string
          _order_id: string
          _restaurant_id: string
        }
        Returns: undefined
      }
      bump_menu_stat: {
        Args: { _kind: string; _ref: string; _restaurant_id: string }
        Returns: undefined
      }
      can_assign_role: {
        Args: { _restaurant_id: string; _role: string; _uid: string }
        Returns: boolean
      }
      claim_platform_owner: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      claim_review_reward: {
        Args: { _code: string; _restaurant_id: string; _table_id: string }
        Returns: Json
      }
      close_paid_table: {
        Args: { _restaurant_id: string; _session_id: string }
        Returns: undefined
      }
      create_offpremise_session: {
        Args: { _branch_id: string; _restaurant_id: string }
        Returns: string
      }
      has_feature: {
        Args: { _at?: string; _feature_key: string; _restaurant_id: string }
        Returns: boolean
      }
      has_restaurant_role: {
        Args: {
          _restaurant_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _uid: string
        }
        Returns: boolean
      }
      increment_menu_discovery: {
        Args: {
          p_event_type: string
          p_platform: string
          p_restaurant_id: string
        }
        Returns: undefined
      }
      is_demo_account: { Args: { _uid: string }; Returns: boolean }
      is_platform_admin: { Args: { _uid: string }; Returns: boolean }
      is_restaurant_staff: {
        Args: { _restaurant_id: string; _uid: string }
        Returns: boolean
      }
      issue_review_reward: {
        Args: {
          _channel: string
          _code: string
          _label: string
          _restaurant_id: string
          _table_id: string
          _user_id: string
        }
        Returns: Json
      }
      purge_demo_sandbox: { Args: Record<PropertyKey, never>; Returns: number }
      record_order_pairings: {
        Args: { p_order_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "platform_admin"
        | "manager"
        | "waiter"
        | "kitchen"
        | "cashier"
        | "owner"
      item_status: "queued" | "preparing" | "ready" | "served"
      session_status: "active" | "closed"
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
    Enums: {
      app_role: [
        "platform_admin",
        "manager",
        "waiter",
        "kitchen",
        "cashier",
        "owner",
      ],
      item_status: ["queued", "preparing", "ready", "served"],
      session_status: ["active", "closed"],
    },
  },
} as const
