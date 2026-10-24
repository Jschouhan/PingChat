import { createFileRoute } from "@tanstack/react-router";

// LibreTranslate's current Argos package index has English pivots for these
// languages. Keep this list explicit so unavailable models never look supported.
const ALLOWED_TARGETS = new Set(["en", "hi", "bn", "ur"]);
const MAX_TEXT_LENGTH = 5_000;

export const Route = createFileRoute("/api/translate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const supabaseUrl = process.env["SUPABASE_URL"];
        const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
        if (!supabaseUrl || !publishableKey) {
          return Response.json({ error: "service_unavailable" }, { status: 503 });
        }

        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
        if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });

        try {
          const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
            headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
          });
          if (!authResponse.ok) return Response.json({ error: "unauthorized" }, { status: 401 });
        } catch {
          return Response.json({ error: "service_unavailable" }, { status: 503 });
        }

        const serviceUrl = process.env["LIBRETRANSLATE_URL"];
        if (!serviceUrl) {
          return Response.json({ error: "translation_not_configured" }, { status: 503 });
        }
        if (Number(request.headers.get("content-length") ?? 0) > 24_000) {
          return Response.json({ error: "invalid_request" }, { status: 413 });
        }

        let payload: { text?: unknown; targetLanguage?: unknown };
        try {
          payload = (await request.json()) as { text?: unknown; targetLanguage?: unknown };
        } catch {
          return Response.json({ error: "invalid_request" }, { status: 400 });
        }
        const text = typeof payload.text === "string" ? payload.text.trim() : "";
        const targetLanguage = payload.targetLanguage;
        if (!text || text.length > MAX_TEXT_LENGTH || typeof targetLanguage !== "string") {
          return Response.json({ error: "invalid_request" }, { status: 400 });
        }
        if (!ALLOWED_TARGETS.has(targetLanguage)) {
          return Response.json({ error: "language_unsupported" }, { status: 422 });
        }

        try {
          const response = await fetch(`${serviceUrl.replace(/\/$/, "")}/translate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              q: text,
              source: "auto",
              target: targetLanguage,
              ...(process.env["LIBRETRANSLATE_API_KEY"]
                ? { api_key: process.env["LIBRETRANSLATE_API_KEY"] }
                : {}),
            }),
          });
          if (response.status === 400 || response.status === 422) {
            return Response.json({ error: "language_pair_unsupported" }, { status: 422 });
          }
          if (!response.ok) return Response.json({ error: "translation_failed" }, { status: 502 });
          const result = (await response.json()) as { translatedText?: unknown };
          if (typeof result.translatedText !== "string" || !result.translatedText.trim()) {
            return Response.json({ error: "translation_failed" }, { status: 502 });
          }
          return Response.json({ translation: result.translatedText });
        } catch {
          return Response.json({ error: "translation_unavailable" }, { status: 503 });
        }
      },
    },
  },
});
