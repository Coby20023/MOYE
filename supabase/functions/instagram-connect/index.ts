import { getInstagramCredential, graphGet, jsonResponse, requireAdmin, safeErrorMessage, serviceClient, syncInstagram, updateInstagramStatus, type InstagramCredential } from "../_shared/instagram.ts";

type ConnectPayload = {
  action?: string;
  session_id?: string;
  encrypted_key?: string;
  iv?: string;
  ciphertext?: string;
};

function decodeBase64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length > 20000) {
    throw new Error("The encrypted credentials were not valid. Start the connection again.");
  }
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomHex(bytes: number): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, (value) => value.toString(16).padStart(2, "0")).join("");
}

async function exchangeToken(appId: string, appSecret: string, shortToken: string): Promise<{ token: string; expiresAt: string }> {
  const url = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", appSecret);
  url.searchParams.set("fb_exchange_token", shortToken);
  const response = await fetch(url);
  const result = await response.json().catch(() => ({})) as {
    access_token?: string;
    expires_in?: number;
    error?: { message?: string; code?: number };
  };
  if (!response.ok || !result.access_token || !Number.isFinite(result.expires_in) || Number(result.expires_in) <= 0) {
    let message = result.error?.message || "Meta could not exchange this token. Check its validity and permissions.";
    [appSecret, shortToken].forEach((secret) => { message = message.split(secret).join("[redacted]"); });
    const error = new Error(String(message).replace(/[\r\n\t]+/g, " ").slice(0, 400)) as Error & { code?: number };
    error.code = result.error?.code;
    throw error;
  }
  return {
    token: result.access_token,
    expiresAt: new Date(Date.now() + Number(result.expires_in) * 1000).toISOString()
  };
}

async function instagramPage(accessToken: string): Promise<{ pageId: string; accountId: string; username: string }> {
  const result = await graphGet<{
    data?: Array<{
      id: string;
      instagram_business_account?: { id: string; username?: string };
    }>;
  }>("me/accounts", {
    fields: "name,instagram_business_account{id,username}",
    access_token: accessToken
  });
  const page = (result.data || []).find((item) => item.instagram_business_account?.id);
  if (!page?.instagram_business_account) {
    throw new Error("No Instagram Business or Creator account was found. Link it to a Facebook Page and grant pages_show_list.");
  }
  return {
    pageId: page.id,
    accountId: page.instagram_business_account.id,
    username: (page.instagram_business_account.username || "").slice(0, 100)
  };
}

async function decryptCredentials(service: ReturnType<typeof serviceClient>, payload: ConnectPayload): Promise<{
  app_id: string;
  app_secret: string;
  short_token: string;
}> {
  if (!payload.session_id || !/^[0-9a-f-]{36}$/i.test(payload.session_id) ||
      !payload.encrypted_key || !payload.iv || !payload.ciphertext) {
    throw new Error("The secure connection expired. Start again and submit the credentials.");
  }
  const { data: session, error } = await service.from("instagram_connect_sessions")
    .select("id,private_jwk").eq("id", payload.session_id).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !session) throw new Error("The secure connection expired. Start again and submit the credentials.");
  const { error: deleteError } = await service.from("instagram_connect_sessions").delete().eq("id", payload.session_id);
  if (deleteError) throw new Error("The temporary secure connection could not be cleared. Try again.");

  const privateKey = await crypto.subtle.importKey(
    "jwk",
    session.private_jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["decrypt"]
  );
  const aesBytes = await crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    decodeBase64(payload.encrypted_key)
  );
  const aesKey = await crypto.subtle.importKey("raw", aesBytes, { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decodeBase64(payload.iv) },
    aesKey,
    decodeBase64(payload.ciphertext)
  );
  const values = JSON.parse(new TextDecoder().decode(plaintext)) as Record<string, unknown>;
  const appId = typeof values.app_id === "string" ? values.app_id : "";
  const appSecret = typeof values.app_secret === "string" ? values.app_secret.trim() : "";
  const shortToken = typeof values.short_token === "string" ? values.short_token.trim() : "";
  if (!/^[0-9]{5,30}$/.test(appId) || appSecret.length < 16 || appSecret.length > 256 ||
      shortToken.length < 20 || shortToken.length > 2048 || /\s/.test(shortToken)) {
    throw new Error("Meta App ID, App Secret, or short-lived token is missing or invalid.");
  }
  return { app_id: appId, app_secret: appSecret, short_token: shortToken };
}

async function connectInstagram(
  service: ReturnType<typeof serviceClient>,
  request: Request,
  payload: ConnectPayload
): Promise<Response> {
  const values = await decryptCredentials(service, payload);
  const exchanged = await exchangeToken(values.app_id, values.app_secret, values.short_token);
  const account = await instagramPage(exchanged.token);
  if (!account.username) throw new Error("Meta did not return an Instagram username for the linked account.");
  const cronSecret = randomHex(32);
  const syncUrl = new URL(request.url);
  const syncFunctionUrl = `${syncUrl.origin}/functions/v1/instagram-sync`;
  const credential: InstagramCredential = {
    id: true,
    app_id: values.app_id,
    app_secret: values.app_secret,
    access_token: exchanged.token,
    token_expires_at: exchanged.expiresAt,
    page_id: account.pageId,
    ig_account_id: account.accountId,
    account_username: account.username,
    cron_secret: cronSecret,
    sync_function_url: syncFunctionUrl
  };
  const { error } = await service.from("instagram_credentials").upsert(credential, { onConflict: "id" });
  if (error) throw new Error("The Instagram connection could not be stored securely.");
  await updateInstagramStatus(service, {
    token_status: "ok",
    token_expires_at: credential.token_expires_at,
    account_username: credential.account_username,
    ig_account_id: credential.ig_account_id,
    page_id: credential.page_id,
    last_error: null,
    last_error_code: null
  });
  try {
    const synced = await syncInstagram(service, credential);
    return jsonResponse({ connected: true, username: credential.account_username, posts_saved: synced.postsSaved });
  } catch (error) {
    return jsonResponse({
      error: "Instagram was connected, but its first sync failed. " + safeErrorMessage(error, credential)
    }, 502);
  }
}

async function refreshInstagram(service: ReturnType<typeof serviceClient>): Promise<Response> {
  const credential = await getInstagramCredential(service);
  if (!credential) return jsonResponse({ error: "Instagram is not connected. Connect it with a new short-lived token first." }, 409);
  let exchanged: { token: string; expiresAt: string };
  try {
    exchanged = await exchangeToken(credential.app_id, credential.app_secret, credential.access_token);
  } catch (error) {
    if ((error as Error & { code?: number }).code === 190) {
      await updateInstagramStatus(service, {
        token_status: "expired",
        last_error: "The long-lived token expired. Reconnect using a new short-lived token.",
        last_error_code: 190,
        token_expires_at: credential.token_expires_at
      });
      throw new Error("The long-lived token expired. Reconnect using a new short-lived token.");
    }
    throw error;
  }
  const refreshed: InstagramCredential = { ...credential, access_token: exchanged.token, token_expires_at: exchanged.expiresAt };
  const { error } = await service.from("instagram_credentials").upsert(refreshed, { onConflict: "id" });
  if (error) throw new Error("The refreshed Instagram token could not be stored securely.");
  const synced = await syncInstagram(service, refreshed);
  return jsonResponse({ refreshed: true, posts_saved: synced.postsSaved });
}

async function disconnectInstagram(service: ReturnType<typeof serviceClient>): Promise<Response> {
  const { error } = await service.from("instagram_credentials").delete().eq("id", true);
  if (error) throw new Error("The saved Instagram credentials could not be removed.");
  const { error: sessionError } = await service.from("instagram_connect_sessions").delete().not("id", "is", null);
  if (sessionError) throw new Error("Instagram credentials were removed, but a temporary secure session could not be cleared.");
  const { error: mediaError } = await service.from("instagram_media").delete().not("id", "is", null);
  if (mediaError) throw new Error("Credentials were removed, but cached Instagram posts could not be cleared.");
  await updateInstagramStatus(service, {
    token_status: "unknown",
    token_expires_at: null,
    account_username: null,
    ig_account_id: null,
    page_id: null,
    last_attempt_at: null,
    last_success_at: null,
    last_synced_at: null,
    last_error: null,
    last_error_code: null,
    posts_stored: 0
  });
  return jsonResponse({ disconnected: true });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "Use POST for Instagram admin actions." }, 405);

  let service: ReturnType<typeof serviceClient>;
  try {
    service = serviceClient();
    await requireAdmin(request, service);
    const payload = await request.json() as ConnectPayload;
    if (payload.action === "prepare") {
      const { error: cleanupError } = await service.from("instagram_connect_sessions").delete().lt("expires_at", new Date().toISOString());
      if (cleanupError) throw new Error("Could not prepare a secure credential form.");
      const pair = await crypto.subtle.generateKey(
        { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
        true,
        ["encrypt", "decrypt"]
      );
      const sessionId = crypto.randomUUID();
      const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
      const publicKey = await crypto.subtle.exportKey("jwk", pair.publicKey);
      const { error } = await service.from("instagram_connect_sessions").insert({
        id: sessionId,
        private_jwk: privateJwk,
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString()
      });
      if (error) throw new Error("Could not prepare a secure credential form.");
      return jsonResponse({ session_id: sessionId, public_key: publicKey });
    }
    if (payload.action === "connect") return await connectInstagram(service, request, payload);
    if (payload.action === "refresh") return await refreshInstagram(service);
    if (payload.action === "disconnect") return await disconnectInstagram(service);
    return jsonResponse({ error: "Choose connect, refresh, disconnect, or prepare." }, 400);
  } catch (error) {
    return jsonResponse({ error: safeErrorMessage(error) }, 400);
  }
});
