/**
 * Junior AI — Cloudflare Worker Secure API Proxy
 *
 * Keeps OPENROUTER_API_KEY strictly on the server side (Cloudflare Secrets)
 * and resolves browser CORS restrictions for static GitHub Pages deployments.
 */

const ALLOWED_ORIGINS = [
  "https://aaka18sh.github.io",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
];

function buildCorsHeaders(origin) {
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : "*";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Content-Type": "application/json",
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const corsHeaders = buildCorsHeaders(origin);

    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response(
        JSON.stringify({ error: "Method Not Allowed. Use POST." }),
        { status: 405, headers: corsHeaders }
      );
    }

    if (!env.OPENROUTER_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Server misconfiguration: OPENROUTER_API_KEY secret is missing." }),
        { status: 500, headers: corsHeaders }
      );
    }

    try {
      const body = await request.json();
      const model = typeof body.model === "string" && body.model.trim()
        ? body.model.trim()
        : "openrouter/auto";

      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        return new Response(
          JSON.stringify({ error: "Invalid request: 'messages' must be a non-empty array." }),
          { status: 400, headers: corsHeaders }
        );
      }

      const upstreamResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://aaka18sh.github.io/junior.github.io/",
          "X-Title": "Junior Multi-Model AI Assistant",
        },
        body: JSON.stringify({
          model,
          messages: body.messages,
        }),
      });

      const upstreamText = await upstreamResponse.text();
      return new Response(upstreamText, {
        status: upstreamResponse.status,
        headers: corsHeaders,
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: `Worker proxy error: ${err.message}` }),
        { status: 502, headers: corsHeaders }
      );
    }
  },
};
