import saved from "@/config/supabase-public.json";
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || saved.url;
export const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || saved.publishableKey;
