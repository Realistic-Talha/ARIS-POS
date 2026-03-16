import { Injectable } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  private supabase: SupabaseClient;

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing Supabase credentials in environment variables');
    }

    this.supabase = createClient(supabaseUrl, supabaseServiceKey);
  }

  getClient(): SupabaseClient {
    return this.supabase;
  }

  // Test connectivity
  async testConnection(): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.from('users').select('count');
      if (error) {
        console.error('Supabase connection error:', error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Supabase test connection failed:', err);
      return false;
    }
  }
}
