import { authorizeSync, getInstagramCredential, jsonResponse, safeErrorMessage, serviceClient, syncInstagram } from "../_shared/instagram.ts";

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS"
      }
    });
  }
  if (request.method !== "POST") return jsonResponse({ error: "Use POST to synchronize Instagram." }, 405);

  try {
    const service = serviceClient();
    await authorizeSync(request, service);
    const credential = await getInstagramCredential(service);
    if (!credential) return jsonResponse({ error: "Instagram is not connected. Connect it from the admin page first." }, 409);
    const result = await syncInstagram(service, credential);
    return jsonResponse({ posts_saved: result.postsSaved });
  } catch (error) {
    return jsonResponse({ error: safeErrorMessage(error) }, 502);
  }
});
