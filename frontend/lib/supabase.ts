"use client";
import { createClient } from "@supabase/supabase-js";
import { publishableKey, supabaseUrl } from "./config";
export const supabase = createClient(supabaseUrl, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: "implicit",
  },
});
