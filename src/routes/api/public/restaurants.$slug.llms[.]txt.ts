import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/restaurants/$slug/llms.txt")({
  server: { handlers: { GET: async ({ params }) => {
    const { serveAiMenu } = await import("@/lib/menu-ai-profile.server");
    return serveAiMenu(params.slug);
  } } },
});
