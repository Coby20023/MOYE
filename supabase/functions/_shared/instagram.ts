import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export type InstagramCredential = {
  id: boolean;
  app_id: string;
  app_secret: string;
  access_token: string;
  token_expires_at: string;
  page_id: string;
  ig_account_id: string;
  account_username: string;
  cron_secret: string;
  sync_function_url: string;
};

export type InstagramGraphError = Error & { code?: number };

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase Edge Function service configuration is unavailable.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function bearerToken(request: Request): string {
  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") || "");
  return match ? match[1].trim() : "";
}

export async function requireAdmin(request: Request, service: SupabaseClient): Promise<{ userId: string; role: string }> {
  const token = bearerToken(request);
  if (!token) throw new Error("Sign in as an admin owner or editor to continue.");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !anonKey) throw new Error("Supabase Edge Function authentication is unavailable.");
  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) throw new Error("Your admin session is invalid or expired. Sign in again.");
  const { data: admin, error: adminError } = await service.from("admin_users")
    .select("role").eq("user_id", authData.user.id).maybeSingle();
  if (adminError) throw new Error("Could not verify the admin role.");
  if (!admin || !["owner", "editor"].includes(admin.role)) {
    throw new Error("Only signed-in admin owners and editors can manage Instagram.");
  }
  return { userId: authData.user.id, role: admin.role };
}

async function constantTimeEqual(left: string, right: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right))
  ]);
  const aa = new Uint8Array(a);
  const bb = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < aa.length; i++) difference |= aa[i] ^ bb[i];
  return difference === 0;
}

export async function authorizeSync(request: Request, service: SupabaseClient): Promise<"admin" | "cron"> {
  const token = bearerToken(request);
  if (!token) throw new Error("Sign in as an admin owner or editor to sync Instagram.");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (url && anonKey) {
    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData } = await authClient.auth.getUser(token);
    if (authData.user) {
      const { data: admin, error } = await service.from("admin_users")
        .select("role").eq("user_id", authData.user.id).maybeSingle();
      if (error) throw new Error("Could not verify the admin role.");
      if (!admin || !["owner", "editor"].includes(admin.role)) {
        throw new Error("Only signed-in admin owners and editors can sync Instagram.");
      }
      return "admin";
    }
  }
  const { data: credentials, error } = await service.from("instagram_credentials")
    .select("cron_secret").eq("id", true).maybeSingle();
  if (error) throw new Error("Could not verify the scheduled sync request.");
  if (!credentials || !(await constantTimeEqual(token, credentials.cron_secret))) {
    throw new Error("A valid admin session is required to sync Instagram.");
  }
  return "cron";
}

function sanitizedGraphMessage(message: string, credential: InstagramCredential): string {
  let result = String(message || "The Instagram Graph API request failed.");
  [credential.access_token, credential.app_secret].forEach((secret) => {
    if (secret) result = result.split(secret).join("[redacted]");
  });
  return result.replace(/[\r\n\t]+/g, " ").slice(0, 450);
}

export async function graphGet<T>(
  path: string,
  parameters: Record<string, string>,
  credential?: InstagramCredential
): Promise<T> {
  const url = new URL(`https://graph.facebook.com/v21.0/${path.replace(/^\/+/, "")}`);
  Object.entries(parameters).forEach(([key, value]) => url.searchParams.set(key, value));
  const response = await fetch(url);
  const data = await response.json().catch(() => ({})) as {
    error?: { message?: string; code?: number };
  } & T;
  if (!response.ok || data.error) {
    let message = data.error?.message || "The Instagram Graph API request failed.";
    const graphToken = parameters.access_token;
    if (graphToken) message = message.split(graphToken).join("[redacted]");
    const error = new Error(credential
      ? sanitizedGraphMessage(message, credential)
      : String(message).replace(/[\r\n\t]+/g, " ").slice(0, 450)) as InstagramGraphError;
    error.code = data.error?.code;
    throw error;
  }
  return data;
}

export function safeErrorMessage(error: unknown, credential?: InstagramCredential): string {
  const message = error instanceof Error ? error.message : "The Instagram request failed.";
  if (!credential) return message.replace(/[\r\n\t]+/g, " ").slice(0, 450);
  return sanitizedGraphMessage(message, credential);
}

export async function updateInstagramStatus(
  service: SupabaseClient,
  patch: Record<string, unknown>
): Promise<void> {
  const { error } = await service.from("instagram_sync_status").upsert(
    { id: 1, ...patch },
    { onConflict: "id" }
  );
  if (error) throw new Error("Could not update Instagram sync status.");
}

export async function syncInstagram(
  service: SupabaseClient,
  credential: InstagramCredential
): Promise<{ postsSaved: number }> {
  const attemptedAt = new Date().toISOString();
  await updateInstagramStatus(service, {
    last_attempt_at: attemptedAt,
    token_status: "ok",
    last_error: null,
    last_error_code: null,
    token_expires_at: credential.token_expires_at,
    account_username: credential.account_username,
    ig_account_id: credential.ig_account_id,
    page_id: credential.page_id
  });

  try {
    const result = await graphGet<{
      data?: Array<{
        id: string;
        caption?: string;
        media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
        media_url?: string;
        thumbnail_url?: string;
        permalink: string;
        timestamp: string;
      }>;
    }>(`${encodeURIComponent(credential.ig_account_id)}/media`, {
      fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp",
      limit: "25",
      access_token: credential.access_token
    }, credential);
    const rows = (result.data || []).map((item) => ({
      id: item.id,
      caption: item.caption ? item.caption.slice(0, 5000) : null,
      media_type: item.media_type,
      media_url: item.media_url || null,
      thumbnail_url: item.thumbnail_url || null,
      permalink: item.permalink,
      posted_at: item.timestamp,
      synced_at: new Date().toISOString()
    }));
    if (rows.length) {
      const { error } = await service.from("instagram_media").upsert(rows, { onConflict: "id" });
      if (error) throw new Error("Instagram posts could not be saved to Supabase.");
    }
    const { count, error: countError } = await service.from("instagram_media")
      .select("id", { count: "exact", head: true });
    if (countError) throw new Error("Could not count the saved Instagram posts.");
    const syncedAt = new Date().toISOString();
    await updateInstagramStatus(service, {
      last_attempt_at: attemptedAt,
      last_success_at: syncedAt,
      last_synced_at: syncedAt,
      last_error: null,
      last_error_code: null,
      posts_stored: count || 0,
      token_status: "ok",
      token_expires_at: credential.token_expires_at,
      account_username: credential.account_username,
      ig_account_id: credential.ig_account_id,
      page_id: credential.page_id
    });
    return { postsSaved: rows.length };
  } catch (error) {
    const graphError = error as InstagramGraphError;
    const tokenExpired = graphError.code === 190;
    await updateInstagramStatus(service, {
      last_attempt_at: attemptedAt,
      last_error: safeErrorMessage(error, credential),
      last_error_code: graphError.code || null,
      token_status: tokenExpired ? "expired" : "error",
      token_expires_at: credential.token_expires_at,
      account_username: credential.account_username,
      ig_account_id: credential.ig_account_id,
      page_id: credential.page_id
    });
    throw error;
  }
}

export async function getInstagramCredential(service: SupabaseClient): Promise<InstagramCredential | null> {
  const { data, error } = await service.from("instagram_credentials").select("*").eq("id", true).maybeSingle();
  if (error) throw new Error("Could not read the private Instagram connection.");
  return data as InstagramCredential | null;
}

export function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };
}

export function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders() });
}
