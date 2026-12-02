export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      rooms: {
        Row: {
          code: string;
          host: string;
          game: string;
          teams: Json | null;
          bracket: Json | null;
          last: Json | null;
          created_at: string;
        };
        Insert: {
          code: string;
          host?: string;
          game: string;
          teams?: Json | null;
          bracket?: Json | null;
          last?: Json | null;
          created_at?: string;
        };
        Update: {
          code?: string;
          host?: string;
          game?: string;
          teams?: Json | null;
          bracket?: Json | null;
          last?: Json | null;
          created_at?: string;
        };
        Relationships: [];
      };
      slots: {
        Row: {
          id: string;
          room: string;
          label: string;
          n: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          room: string;
          label: string;
          n?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          room?: string;
          label?: string;
          n?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'slots_room_fkey';
            columns: ['room'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['code'];
          },
        ];
      };
      votes: {
        Row: {
          slot: string;
          user_id: string;
        };
        Insert: {
          slot: string;
          user_id?: string;
        };
        Update: {
          slot?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'votes_slot_fkey';
            columns: ['slot'];
            isOneToOne: false;
            referencedRelation: 'slots';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
};
