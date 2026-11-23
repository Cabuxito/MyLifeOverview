// Generated from the Supabase schema (project "mylife"). Regenerate after each migration:
//   npx supabase gen types typescript --project-id mhpjzhwgpkbvpciwooka > src/lib/database.types.ts
// The generic helpers at the bottom are simplified versions of the generated ones.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.18'
  }
  public: {
    Tables: {
      achievements: {
        Row: { code: string; unlocked_at: string; user_id: string }
        Insert: { code: string; unlocked_at?: string; user_id?: string }
        Update: { code?: string; unlocked_at?: string; user_id?: string }
        Relationships: []
      }
      bank_accounts: {
        Row: {
          api_uid: string | null
          balance: number | null
          balance_at: string | null
          connection_id: string
          created_at: string
          currency: string
          external_uid: string
          iban_last4: string | null
          id: string
          name: string | null
          user_id: string
        }
        Insert: {
          balance?: number | null
          balance_at?: string | null
          connection_id: string
          created_at?: string
          currency?: string
          external_uid: string
          iban_last4?: string | null
          id?: string
          name?: string | null
          user_id: string
        }
        Update: {
          balance?: number | null
          balance_at?: string | null
          connection_id?: string
          created_at?: string
          currency?: string
          external_uid?: string
          iban_last4?: string | null
          id?: string
          name?: string | null
          user_id?: string
        }
        Relationships: []
      }
      bank_connections: {
        Row: {
          aspsp_country: string
          aspsp_name: string
          connected_at: string
          created_at: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          renewal_reminder_id: string | null
          status: string
          user_id: string
          valid_until: string | null
        }
        Insert: {
          aspsp_country: string
          aspsp_name: string
          connected_at?: string
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          status?: string
          user_id: string
          valid_until?: string | null
        }
        Update: {
          aspsp_country?: string
          aspsp_name?: string
          connected_at?: string
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          status?: string
          user_id?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      budgets: {
        Row: { category_id: string; created_at: string; id: string; monthly_amount: number; user_id: string }
        Insert: { category_id: string; created_at?: string; id?: string; monthly_amount: number; user_id?: string }
        Update: { category_id?: string; created_at?: string; id?: string; monthly_amount?: number; user_id?: string }
        Relationships: []
      }
      categories: {
        Row: {
          code: string | null
          created_at: string
          icon: string
          id: string
          kind: string
          name: string
          sort_order: number
          user_id: string | null
        }
        Insert: {
          code?: string | null
          created_at?: string
          icon?: string
          id?: string
          kind?: string
          name: string
          sort_order?: number
          user_id?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          icon?: string
          id?: string
          kind?: string
          name?: string
          sort_order?: number
          user_id?: string | null
        }
        Relationships: []
      }
      category_rules: {
        Row: { category_id: string; created_at: string; id: string; pattern: string; priority: number; user_id: string | null }
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          pattern: string
          priority?: number
          user_id?: string | null
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          pattern?: string
          priority?: number
          user_id?: string | null
        }
        Relationships: []
      }
      exercises: {
        Row: {
          created_at: string
          id: string
          muscle_group: string
          name: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          muscle_group: string
          name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          muscle_group?: string
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          active: boolean
          body: string | null
          created_at: string
          day_of_month: number | null
          days_of_week: number[]
          fire_at: string | null
          id: string
          kind: string
          last_fired_at: string | null
          next_fire_at: string | null
          time_of_day: string | null
          timezone: string
          title: string
          url: string
          user_id: string
        }
        Insert: {
          active?: boolean
          body?: string | null
          created_at?: string
          day_of_month?: number | null
          days_of_week?: number[]
          fire_at?: string | null
          id?: string
          kind: string
          last_fired_at?: string | null
          next_fire_at?: string | null
          time_of_day?: string | null
          timezone?: string
          title: string
          url?: string
          user_id?: string
        }
        Update: {
          active?: boolean
          body?: string | null
          created_at?: string
          day_of_month?: number | null
          days_of_week?: number[]
          fire_at?: string | null
          id?: string
          kind?: string
          last_fired_at?: string | null
          next_fire_at?: string | null
          time_of_day?: string | null
          timezone?: string
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          created_at: string
          expires_on: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          file_type: string | null
          id: string
          kind: string
          name: string
          notes: string | null
          remind_days_before: number | null
          reminder_id: string | null
          user_id: string
        }
        Insert: {
          expires_on?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          kind?: string
          name: string
          notes?: string | null
          remind_days_before?: number | null
        }
        Update: {
          expires_on?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          file_type?: string | null
          kind?: string
          name?: string
          notes?: string | null
          remind_days_before?: number | null
        }
        Relationships: []
      }
      meals: {
        Row: {
          amount_g: number | null
          barcode: string | null
          brand: string | null
          carbs_100g: number | null
          carbs_g: number | null
          created_at: string
          date: string
          fat_100g: number | null
          fat_g: number | null
          id: string
          kcal: number | null
          kcal_100g: number | null
          name: string
          protein_100g: number | null
          protein_g: number
          slot: string
          user_id: string
        }
        Insert: {
          amount_g?: number | null
          barcode?: string | null
          brand?: string | null
          carbs_100g?: number | null
          carbs_g?: number | null
          created_at?: string
          date: string
          fat_100g?: number | null
          fat_g?: number | null
          id?: string
          kcal?: number | null
          kcal_100g?: number | null
          name: string
          protein_100g?: number | null
          protein_g?: number
          slot: string
          user_id?: string
        }
        Update: {
          amount_g?: number | null
          barcode?: string | null
          brand?: string | null
          carbs_100g?: number | null
          carbs_g?: number | null
          date?: string
          fat_100g?: number | null
          fat_g?: number | null
          kcal?: number | null
          kcal_100g?: number | null
          name?: string
          protein_100g?: number | null
          protein_g?: number
          slot?: string
        }
        Relationships: []
      }
      people: {
        Row: {
          birth_day: number | null
          birth_month: number | null
          birth_year: number | null
          circle: string
          contact_every_days: number | null
          created_at: string
          icon: string
          id: string
          name: string
          notes: string | null
          user_id: string
        }
        Insert: {
          birth_day?: number | null
          birth_month?: number | null
          birth_year?: number | null
          circle?: string
          contact_every_days?: number | null
          created_at?: string
          icon?: string
          id?: string
          name: string
          notes?: string | null
          user_id?: string
        }
        Update: {
          birth_day?: number | null
          birth_month?: number | null
          birth_year?: number | null
          circle?: string
          contact_every_days?: number | null
          icon?: string
          name?: string
          notes?: string | null
        }
        Relationships: []
      }
      people_contacts: {
        Row: {
          created_at: string
          date: string
          id: string
          kind: string
          note: string | null
          person_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date?: string
          id?: string
          kind?: string
          note?: string | null
          person_id: string
          user_id?: string
        }
        Update: {
          date?: string
          kind?: string
          note?: string | null
          person_id?: string
        }
        Relationships: []
      }
      savings_goals: {
        Row: {
          account_id: string | null
          achieved_at: string | null
          archived_at: string | null
          created_at: string
          icon: string
          id: string
          name: string
          start_balance: number
          target_amount: number
          target_date: string | null
          user_id: string
        }
        Insert: {
          account_id?: string | null
          icon?: string
          id?: string
          name: string
          start_balance?: number
          target_amount: number
          target_date?: string | null
        }
        Update: {
          account_id?: string | null
          archived_at?: string | null
          icon?: string
          name?: string
          start_balance?: number
          target_amount?: number
          target_date?: string | null
        }
        Relationships: []
      }
      savings_contributions: {
        Row: {
          amount: number
          created_at: string
          date: string
          goal_id: string
          id: string
          note: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          date?: string
          goal_id: string
          id?: string
          note?: string | null
          user_id?: string
        }
        Update: {
          amount?: number
          date?: string
          goal_id?: string
          note?: string | null
        }
        Relationships: []
      }
      mail_accounts: {
        Row: {
          connected_at: string
          email: string
          id: string
          last_error: string | null
          provider: string
          status: string
          user_id: string
        }
        Insert: { [_ in never]: never }
        Update: { [_ in never]: never }
        Relationships: []
      }
      subscriptions: {
        Row: {
          amount: number
          created_at: string
          currency: string
          cycle: string
          id: string
          last_charge_date: string | null
          merchant_key: string | null
          name: string
          next_charge_date: string
          remind_days_before: number | null
          reminded_for: string | null
          reminder_id: string | null
          status: string
          user_id: string
        }
        Insert: {
          amount: number
          currency?: string
          cycle?: string
          id?: string
          name: string
          next_charge_date: string
          remind_days_before?: number | null
          status?: string
        }
        Update: {
          amount?: number
          cycle?: string
          name?: string
          next_charge_date?: string
          remind_days_before?: number | null
          status?: string
        }
        Relationships: []
      }
      routines: {
        Row: {
          archived_at: string | null
          created_at: string
          days_of_week: number[]
          id: string
          items: Json
          name: string
          sort_order: number
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          days_of_week?: number[]
          id?: string
          items?: Json
          name: string
          sort_order?: number
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          days_of_week?: number[]
          id?: string
          items?: Json
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      workout_sets: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          reps: number
          set_no: number
          user_id: string
          weight_kg: number
          workout_id: string
        }
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          reps: number
          set_no: number
          user_id?: string
          weight_kg?: number
          workout_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          reps?: number
          set_no?: number
          user_id?: string
          weight_kg?: number
          workout_id?: string
        }
        Relationships: []
      }
      workouts: {
        Row: {
          created_at: string
          ended_at: string | null
          exercise_ids: string[]
          id: string
          name: string
          notes: string | null
          routine_id: string | null
          started_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ended_at?: string | null
          exercise_ids?: string[]
          id?: string
          name?: string
          notes?: string | null
          routine_id?: string | null
          started_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          exercise_ids?: string[]
          id?: string
          name?: string
          notes?: string | null
          routine_id?: string | null
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      habit_logs: {
        Row: { count: number; date: string; habit_id: string; id: string; updated_at: string; user_id: string }
        Insert: { count?: number; date: string; habit_id: string; id?: string; updated_at?: string; user_id?: string }
        Update: {
          count?: number
          date?: string
          habit_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'habit_logs_habit_id_fkey'
            columns: ['habit_id']
            isOneToOne: false
            referencedRelation: 'habits'
            referencedColumns: ['id']
          },
        ]
      }
      habits: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          days_of_week: number[]
          icon: string
          id: string
          name: string
          sort_order: number
          target_per_day: number
          user_id: string
          xp_reward: number
        }
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          days_of_week?: number[]
          icon?: string
          id?: string
          name: string
          sort_order?: number
          target_per_day?: number
          user_id?: string
          xp_reward?: number
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          days_of_week?: number[]
          icon?: string
          id?: string
          name?: string
          sort_order?: number
          target_per_day?: number
          user_id?: string
          xp_reward?: number
        }
        Relationships: []
      }
      health_logs: {
        Row: {
          active_kcal: number | null
          date: string
          energy: number | null
          hrv_ms: number | null
          id: string
          mood: number | null
          note: string | null
          resting_hr: number | null
          sleep_hours: number | null
          sleep_quality: number | null
          sleep_source: 'manual' | 'watch' | null
          steps: number | null
          updated_at: string
          user_id: string
          water_glasses: number | null
          weight_kg: number | null
        }
        Insert: {
          date: string
          energy?: number | null
          id?: string
          mood?: number | null
          note?: string | null
          sleep_hours?: number | null
          sleep_quality?: number | null
          steps?: number | null
          updated_at?: string
          user_id?: string
          water_glasses?: number | null
          weight_kg?: number | null
        }
        Update: {
          date?: string
          energy?: number | null
          id?: string
          mood?: number | null
          note?: string | null
          sleep_hours?: number | null
          sleep_quality?: number | null
          steps?: number | null
          updated_at?: string
          user_id?: string
          water_glasses?: number | null
          weight_kg?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          level: number
          main_goal: string | null
          protein_goal_g: number | null
          timezone: string
          xp_total: number
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          level?: number
          main_goal?: string | null
          protein_goal_g?: number | null
          timezone?: string
          xp_total?: number
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          level?: number
          main_goal?: string | null
          protein_goal_g?: number | null
          timezone?: string
          xp_total?: number
        }
        Relationships: []
      }
      tasks: {
        Row: {
          created_at: string
          done_at: string | null
          due_date: string | null
          id: string
          notes: string | null
          priority: number
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          done_at?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          priority?: number
          title: string
          user_id?: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          priority?: number
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          booking_date: string
          category_id: string | null
          category_source: string
          counterparty: string | null
          created_at: string
          currency: string
          description: string | null
          external_id: string
          id: string
          status: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount: number
          booking_date: string
          category_id?: string | null
          category_source?: string
          counterparty?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          booking_date?: string
          category_id?: string | null
          category_source?: string
          counterparty?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      xp_events: {
        Row: { amount: number; created_at: string; id: number; source: string; source_id: string; user_id: string }
        Insert: {
          amount: number
          created_at?: string
          id?: never
          source: string
          source_id: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: never
          source?: string
          source_id?: string
          user_id?: string
        }
        Relationships: []
      }
      game_stats: {
        Row: { code: string; description: string; icon: string; name: string; sort_order: number; sources: string[] }
        Insert: never
        Update: never
        Relationships: []
      }
      game_slots: {
        Row: { code: string; icon: string; min_level: number; name: string }
        Insert: never
        Update: never
        Relationships: []
      }
      game_classes: {
        Row: {
          bonus_pct: number
          code: string
          description: string
          icon: string
          min_level: number
          name: string
          stat: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      game_items: {
        Row: {
          bonus_pct: number
          code: string
          icon: string
          name: string
          rarity: 'common' | 'rare' | 'epic' | 'legendary'
          slot: string
          stat: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      game_bosses: {
        Row: {
          code: string
          icon: string
          loot_rarity: 'common' | 'rare' | 'epic' | 'legendary'
          max_hp: number
          min_level: number
          name: string
          tier: number
          weak_bonus_pct: number
          weak_stat: string
          xp_reward: number
        }
        Insert: never
        Update: never
        Relationships: []
      }
      game_cosmetics: {
        Row: { code: string; kind: 'avatar' | 'aura'; min_level: number; name: string; value: string }
        Insert: never
        Update: never
        Relationships: []
      }
      heroes: {
        Row: {
          accessory_code: string | null
          armor_code: string | null
          aura_code: string
          avatar_code: string
          chest_opened_at: string
          chest_push: boolean
          class_code: string | null
          created_at: string
          dungeon_claimed: number
          dungeon_damage: number
          dungeon_started_at: string
          dungeon_taps_used: number
          name: string
          shards: number
          tower_claimed: number
          user_id: string
          weapon_code: string | null
        }
        Insert: { aura_code: string; avatar_code: string; name: string }
        Update: {
          accessory_code?: string | null
          armor_code?: string | null
          aura_code?: string
          avatar_code?: string
          chest_push?: boolean
          class_code?: string | null
          name?: string
          weapon_code?: string | null
        }
        Relationships: []
      }
      hero_items: {
        Row: { acquired_at: string; item_code: string; upgrade_level: number; user_id: string }
        Insert: never
        Update: never
        Relationships: []
      }
      boss_encounters: {
        Row: {
          boss_code: string
          claimed_at: string | null
          id: string
          loot_item_code: string | null
          max_hp: number
          user_id: string
          week_start: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      boss_hits: {
        Row: { created_at: string; damage: number; encounter_id: string; stat: string; user_id: string; xp_event_id: number }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: {
      boss_progress: {
        Row: {
          boss_code: string
          claimed_at: string | null
          damage: number
          id: string
          loot_item_code: string | null
          max_hp: number
          week_start: string
        }
        Relationships: []
      }
    }
    Functions: {
      capture: { Args: { p_text: string }; Returns: Json }
      capture_token_status: { Args: never; Returns: Json }
      check_achievements: { Args: never; Returns: string[] }
      claim_boss_loot: { Args: { p_encounter: string }; Returns: string | null }
      ensure_week_boss: { Args: never; Returns: string }
      hero_chest: {
        Args: never
        Returns: {
          cap_hours: number
          energy_until: string | null
          opened_at: string
          ready: number
          shards: number
          shards_per_hour: number
        }[]
      }
      open_hero_chest: { Args: never; Returns: number }
      hero_tower: {
        Args: never
        Returns: {
          claimable: number
          damage: number
          floor_damage: number
          floor_hp: number
          floor_reward: number
          floors_claimed: number
          floors_cleared: number
        }[]
      }
      claim_tower_rewards: { Args: never; Returns: number }
      hero_dungeon: {
        Args: never
        Returns: {
          claimable: number
          damage: number
          idle_per_hour: number
          power: number
          stage: number
          stage_damage: number
          stage_hp: number
          stage_reward: number
          stages_claimed: number
          stages_cleared: number
          taps_left: number
          taps_used: number
        }[]
      }
      dungeon_attack: {
        Args: { p_taps: number }
        Returns: {
          claimable: number
          damage: number
          idle_per_hour: number
          power: number
          stage: number
          stage_damage: number
          stage_hp: number
          stage_reward: number
          stages_claimed: number
          stages_cleared: number
          taps_left: number
          taps_used: number
        }[]
      }
      claim_dungeon_rewards: { Args: never; Returns: number }
      hero_trophies: {
        Args: never
        Returns: { bonus_pct: number; boss_code: string; stat: string; wins: number }[]
      }
      upgrade_hero_item: { Args: { p_item: string }; Returns: number }
      hero_stats: {
        Args: never
        Returns: { bonus_pct: number; level: number; stat: string; xp: number }[]
      }
      estimated_1rm: { Args: { reps: number; weight_kg: number }; Returns: number }
      ingest_steps: { Args: { p_steps: number; p_token: string }; Returns: Json }
      level_for_xp: { Args: { xp: number }; Returns: number }
      merchant_key: { Args: { p_counterparty: string; p_description: string }; Returns: string }
      normalize_bank_text: { Args: { p_text: string }; Returns: string }
      quick_capture: { Args: { p_text: string; p_token: string }; Returns: Json }
      refresh_my_subscriptions: { Args: never; Returns: undefined }
      rotate_capture_token: { Args: never; Returns: string }
      rotate_steps_token: { Args: never; Returns: string }
      set_transaction_category: {
        Args: { p_apply_to_merchant: boolean; p_category: string; p_transaction: string }
        Returns: number
      }
      steps_sync_status: { Args: never; Returns: Json }
      strip_bank_noise: { Args: { p_text: string }; Returns: string }
      subscribe_transaction: { Args: { p_cycle?: string; p_transaction: string }; Returns: string }
      weekly_summary: { Args: { p_days?: number; p_week_start?: string }; Returns: Json }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicTables = Database['public']['Tables']

export type Tables<T extends keyof PublicTables> = PublicTables[T]['Row']
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]['Insert']
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]['Update']
export type Views<T extends keyof Database['public']['Views']> = Database['public']['Views'][T]['Row']
