import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/admin/$restaurantId/live",
      params: { restaurantId: params.restaurantId },
      replace: true,
    });
  },
  head: () => ({
    meta: [
      { title: "Live orders · TableQR manager" },
      { name: "description", content: "Open the restaurant manager live order workspace." },
      { property: "og:title", content: "Live orders · TableQR manager" },
      { property: "og:description", content: "Open the restaurant manager live order workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
