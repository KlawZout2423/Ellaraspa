import { createBrowserClient } from "@supabase/ssr";

type BrowserClient = ReturnType<typeof createBrowserClient>;

let client: BrowserClient | null = null;

/**
 * The browser client shares the staff session cookies set by the server/proxy.
 * Created lazily so importing this module during server rendering is harmless.
 */
export function createBrowserSupabaseClient(): BrowserClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error(
        "Supabase is not configured. Copy .env.example to .env.local and fill in your project keys.",
      );
    }
    client = createBrowserClient(url, key);
  }
  return client;
}
