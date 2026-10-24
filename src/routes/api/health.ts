import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const baseUrl = process.env["SUPABASE_URL"];
        const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];

        if (!baseUrl || !publishableKey) {
          return Response.json({ status: "unavailable", service: "backend" }, { status: 503 });
        }

        try {
          const response = await fetch(`${baseUrl}/auth/v1/health`, {
            headers: { apikey: publishableKey },
          });
          if (!response.ok) {
            return Response.json({ status: "unavailable", service: "backend" }, { status: 503 });
          }
          return Response.json({
            status: "ready",
            service: "backend",
            checkedAt: new Date().toISOString(),
          });
        } catch {
          return Response.json({ status: "unavailable", service: "backend" }, { status: 503 });
        }
      },
    },
  },
});
