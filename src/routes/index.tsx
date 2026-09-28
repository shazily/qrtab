import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { getDemoTable } from "@/lib/customer.functions";
import { ArrowRight } from "lucide-react";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TableQR — QR menus and table ordering for restaurants" },
      {
        name: "description",
        content:
          "Give every table a QR code. Guests browse your menu, order together and the kitchen sees it instantly. Free to start.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "TableQR — QR menus and table ordering for restaurants" },
      {
        property: "og:description",
        content: "QR menus, shared table carts, kitchen queue and printable tickets. Set up in minutes.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const fetchDemo = useServerFn(getDemoTable);
  const { data: demo } = useQuery({ queryKey: ["demo-table"], queryFn: () => fetchDemo() });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = demo?.tables.find((t) => t.id === pickedId) ?? (demo ? { id: demo.tableId, number: demo.tableNumber, token: demo.token } : null);

  const demoPath = demo && picked
    ? `/order/${demo.slug}/${demo.branchId}/${picked.id}?token=${picked.token}`
    : null;
  const demoUrl =
    demoPath && typeof window !== "undefined" ? `${window.location.origin}${demoPath}` : demoPath ?? "";

  return (
    <PublicShell current="home">
      <main className="flex-1">
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 md:grid-cols-2 md:items-center md:py-16">
        <div>
          <p className="text-xs font-bold uppercase text-primary">Free to start</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight md:text-5xl">
            Your menu on every table, orders straight to the kitchen.
          </h1>
          <p className="mt-4 text-base text-muted-foreground">
            Put a QR code on each table. Guests browse your menu, everyone at the table adds to one shared order, and
            your kitchen, floor and front desk each see exactly what they need.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/auth">Create your restaurant <ArrowRight /></Link></Button>
            {demoPath && (
              <a
                href={demoPath}
                className="inline-flex items-center rounded-md border border-border bg-card px-5 py-3 text-sm font-medium hover:bg-accent"
              >
                Try a live table
              </a>
            )}
            <Link
              to="/demo"
              className="inline-flex items-center rounded-md border border-primary/25 bg-primary/5 px-5 py-3 text-sm font-medium text-primary hover:bg-primary/10"
            >
              Explore staff screens
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">No card needed. No till or payment hardware to change.</p>
        </div>

        <div className="rounded-lg border border-border bg-card p-8 text-center shadow-lg">
          <h2 className="text-lg font-semibold">Scan to see the guest view</h2>
           <p className="mt-1 text-sm text-muted-foreground">
            {demo && picked ? `${demo.restaurantName} · ${demo.branchName} · Table ${picked.number}` : "Loading demo table…"}
          </p>
          {demo && demo.tables.length > 1 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Choose a table">
              {demo.tables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPickedId(t.id)}
                  className={`h-11 min-w-11 rounded-md border px-3 text-sm font-semibold ${picked?.id === t.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-accent"}`}
                >
                  {t.number}
                </button>
              ))}
            </div>
          )}
          <div className="mt-6 flex justify-center">
            <div className="rounded-lg border border-border p-4">
              {demoUrl ? (
                <QRCodeSVG value={demoUrl} size={196} level="M" />
              ) : (
                <div className="h-[196px] w-[196px] animate-pulse rounded-md bg-muted" />
              )}
            </div>
          </div>
          {demoPath && (
            <a href={demoPath} className="mt-5 inline-flex text-sm font-medium text-primary hover:underline">
              Or open it on this device
            </a>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              title: "One shared order per table",
              body: "Every phone that scans the same table adds to the same order — no duplicated dishes, no confusion.",
            },
            {
              title: "A screen for every station",
              body: "Kitchen queue, waiter floor grid and a front-desk view with printable tickets for your existing till.",
            },
            {
              title: "Your menu, your brand",
              body: "Logo, colours, categories, variants, day-of-week specials and smart pairing suggestions you control.",
            },
          ].map((f) => (
            <div key={f.title} className="rounded-lg border border-border bg-card p-6 shadow-sm">
              <h3 className="text-base font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="rounded-lg bg-foreground px-6 py-12 text-center text-background md:px-16">
          <h2 className="text-2xl font-semibold md:text-3xl">Ready in an afternoon</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-background/70">
            Add your branches and tables, build your menu, print the QR codes and start taking orders. Works with the
            printer and till you already have.
          </p>
          <Link
            to="/auth"
            className="mt-6 inline-flex rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            Get started free
          </Link>
        </div>
      </section>

      </main>
    </PublicShell>
  );
}
