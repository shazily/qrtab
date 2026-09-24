import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { getDemoTable } from "@/lib/customer.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TableQR — QR menus and table ordering for restaurants" },
      {
        name: "description",
        content:
          "Give every table a QR code. Guests browse your menu, order together and the kitchen sees it instantly. Free to start.",
      },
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

  const demoPath = demo
    ? `/order/${demo.slug}/${demo.branchId}/${demo.tableId}?token=${demo.token}`
    : null;
  const demoUrl =
    demoPath && typeof window !== "undefined" ? `${window.location.origin}${demoPath}` : demoPath ?? "";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <span className="text-sm font-semibold uppercase tracking-[0.24em] text-indigo-700">TableQR</span>
        <nav className="flex items-center gap-2">
          <Link to="/demo" className="rounded-xl px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-white">
            Try staff demo
          </Link>
          <Link to="/auth" className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white">
            Staff sign in
          </Link>
          <Link
            to="/auth"
            className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800"
          >
            Start free
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-10 md:grid-cols-2 md:items-center md:py-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">Free to start</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
            Your menu on every table, orders straight to the kitchen.
          </h1>
          <p className="mt-4 text-base text-slate-600">
            Put a QR code on each table. Guests browse your menu, everyone at the table adds to one shared order, and
            your kitchen, floor and front desk each see exactly what they need.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/auth"
              className="rounded-xl bg-indigo-700 px-5 py-3 text-sm font-medium text-white hover:bg-indigo-800"
            >
              Create your restaurant
            </Link>
            {demoPath && (
              <a
                href={demoPath}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Try a live table
              </a>
            )}
            <Link
              to="/demo"
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
            >
              Explore staff screens
            </Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">No card needed. No till or payment hardware to change.</p>
        </div>

        <div className="rounded-3xl bg-white p-8 text-center shadow-[0_20px_60px_-30px_rgba(15,23,42,0.5)]">
          <h2 className="text-lg font-semibold">Scan to see the guest view</h2>
          <p className="mt-1 text-sm text-slate-500">
            {demo ? `${demo.restaurantName} · ${demo.branchName} · Table ${demo.tableNumber}` : "Loading demo table…"}
          </p>
          <div className="mt-6 flex justify-center">
            <div className="rounded-2xl border border-slate-200 p-4">
              {demoUrl ? (
                <QRCodeSVG value={demoUrl} size={196} level="M" />
              ) : (
                <div className="h-[196px] w-[196px] animate-pulse rounded-xl bg-slate-100" />
              )}
            </div>
          </div>
          {demoPath && (
            <a href={demoPath} className="mt-5 inline-flex text-sm font-medium text-indigo-700 hover:underline">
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
            <div key={f.title} className="rounded-2xl bg-white p-6 shadow-[0_8px_30px_-16px_rgba(15,23,42,0.35)]">
              <h3 className="text-base font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="rounded-3xl bg-slate-900 px-6 py-12 text-center text-white md:px-16">
          <h2 className="text-2xl font-semibold md:text-3xl">Ready in an afternoon</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300">
            Add your branches and tables, build your menu, print the QR codes and start taking orders. Works with the
            printer and till you already have.
          </p>
          <Link
            to="/auth"
            className="mt-6 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-medium text-slate-900 hover:bg-slate-100"
          >
            Get started free
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500">
        TableQR · QR menus and table ordering for restaurants and cafes
      </footer>
    </div>
  );
}
