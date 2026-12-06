import type { SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? "";

let cachedClient: SupabaseClient | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables are not configured.");
  }
  if (!cachedClient) {
    const { createClient } = await import("@supabase/supabase-js");
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

export interface WebsiteFormPayload {
  name: string;
  email: string;
  phone?: string;
  location?: string;
  field_of_work?: string;
  purpose?: string;
  field_of_interest: string[];
  notes?: string;
}

function shouldSimulateError(email: string): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("simulate") === "error") return true;
  return email.trim().toLowerCase().endsWith("@error.test");
}

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export async function submitDemoRequest(payload: WebsiteFormPayload): Promise<void> {
  if (shouldSimulateError(payload.email)) {
    await new Promise((resolve) => window.setTimeout(resolve, 350));
    throw new Error("Simulated QA submission error.");
  }

  const client = await getSupabaseClient();
  const { error } = await client.from("demo_requests").insert({
    name: payload.name.trim(),
    email: payload.email.trim(),
    phone: cleanOptional(payload.phone),
    location: cleanOptional(payload.location),
    field_of_work: cleanOptional(payload.field_of_work),
    purpose: payload.purpose?.trim() ?? "",
    field_of_interest: payload.field_of_interest,
    notes: cleanOptional(payload.notes),
    source: "website",
    user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : null,
  });

  if (error) {
    throw new Error(error.message || "Could not submit demo request.");
  }
}

export async function submitWaitlistSignup(payload: WebsiteFormPayload): Promise<void> {
  if (shouldSimulateError(payload.email)) {
    await new Promise((resolve) => window.setTimeout(resolve, 350));
    throw new Error("Simulated QA submission error.");
  }

  const client = await getSupabaseClient();
  const { error } = await client.from("waitlist_signups").insert({
    name: payload.name.trim(),
    email: payload.email.trim(),
    phone: cleanOptional(payload.phone),
    location: cleanOptional(payload.location),
    field_of_work: cleanOptional(payload.field_of_work),
    purpose: cleanOptional(payload.purpose),
    field_of_interest: payload.field_of_interest,
    notes: cleanOptional(payload.notes),
    source: "website",
    user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : null,
  });

  if (error) {
    throw new Error(error.message || "Could not join waitlist.");
  }
}
