import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, QrCode } from "lucide-react";
import { getDemoTable } from "@/lib/customer.functions";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";
import browsePhoto from "@/assets/browse-editorial.jpg";
import orderPhoto from "@/assets/order-editorial.jpg";
import enjoyPhoto from "@/assets/enjoy-editorial.jpg";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "TableQR — Browse. Order. Enjoy." },
    { name: "description", content: "Beautiful restaurant menus, thoughtful table ordering and staff-approved service. Discover TableQR for your restaurant." },
    { property: "og:title", content: "TableQR — Browse. Order. Enjoy." },
    { property: "og:description", content: "From the first look to the last bite. QR menus and table ordering, made for hospitality." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Landing,
});

function Landing() {
  const fetchDemo = useServerFn(getDemoTable);
  const { data: demo } = useQuery({ queryKey: ["demo-table"], queryFn: () => fetchDemo() });
  const demoUrl = demo && typeof window !== "undefined" ? `${window.location.origin}/order/${demo.slug}/${demo.branchId}/${demo.tableId}?token=${demo.token}` : "";
  const stories = [
    { title: "Browse", number: "01", photo: browsePhoto, alt: "French toast with pear on a porcelain plate", copy: "A menu worth lingering over. Discover the dishes, the details and your next favourite." },
    { title: "Order", number: "02", photo: orderPhoto, alt: "Fresh garlic, rosemary and olive oil on white linen", copy: "Choose together, at your own pace. Your waiter confirms every order before the kitchen begins." },
    { title: "Enjoy", number: "03", photo: enjoyPhoto, alt: "Golden waffles with berries and maple syrup", copy: "Follow your meal from kitchen to table. Less waiting, more time for good company." },
  ];
  return <PublicShell current="home">
    <main className="flex-1 bg-editorial-paper text-editorial-ink">
      <section className="mx-auto max-w-6xl px-5 pb-8 pt-8 sm:px-6 md:pt-12">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 border-b border-border pb-6">
          <div className="min-w-0"><p className="text-xs text-muted-foreground">A little more hospitality.</p><h1 className="mt-2 font-editorial text-4xl sm:text-5xl">TableQR</h1></div>
          <p className="max-w-40 text-right text-xs leading-5 text-muted-foreground sm:max-w-none sm:text-sm">From the first look<br />to the last bite.</p>
        </div>
        <div className="flex snap-x snap-mandatory divide-x divide-border overflow-x-auto [scrollbar-width:none] md:grid md:grid-cols-3">
          {stories.map((story) => <section key={story.title} className="relative w-[88%] shrink-0 snap-start px-3 py-6 sm:px-6 md:w-auto">
            <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{story.number} / THE TABLE EXPERIENCE</span><ArrowRight className="size-4" /></div>
            <img src={story.photo} alt={story.alt} width={1024} height={1024} loading={story.number === "01" ? "eager" : "lazy"} className="mx-auto my-3 aspect-square w-full max-w-72 object-contain mix-blend-multiply" />
            {story.number === "01" && demo && <div className="mb-2 text-center"><Link to="/order/$slug/$branchId/$tableId" params={{ slug: demo.slug, branchId: demo.branchId, tableId: demo.tableId }} search={{ token: demo.token }} className="inline-flex items-center gap-1.5 border-b border-editorial-ink pb-0.5 font-editorial text-lg leading-none transition-colors hover:text-primary hover:border-primary">Browse the demo menu <ArrowRight className="size-4" /></Link></div>}
            <h2 className="text-center font-editorial text-4xl">{story.title}</h2>
            <p className="mx-auto mt-3 max-w-64 text-center text-sm leading-6 text-muted-foreground">{story.copy}</p>
          </section>)}
        </div>
        <div className="flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
          <p className="text-sm text-muted-foreground">Good food. Great company. Everything else, simplified.</p>
          <Button asChild className="h-12 bg-editorial-ink px-6 text-editorial-paper hover:bg-editorial-ink/90"><Link to="/auth">Create your restaurant <ArrowRight /></Link></Button>
        </div>
      </section>
      <section className="border-y border-border bg-card">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-12 sm:px-6 md:grid-cols-[1fr_auto]">
          <div><p className="text-xs text-muted-foreground">TAKE A SEAT</p><h2 className="mt-3 font-editorial text-3xl sm:text-4xl">Experience a TableQR table.</h2><p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">Explore the Daily Restaurant demonstration menu, or step behind the scenes with the manager, waiter and kitchen.</p><div className="mt-5 flex flex-wrap gap-3">{demo && <Button asChild variant="outline" className="h-11"><Link to="/order/$slug/$branchId/$tableId" params={{ slug: demo.slug, branchId: demo.branchId, tableId: demo.tableId }} search={{ token: demo.token }}>Browse the demo menu <ArrowRight /></Link></Button>}<Button asChild variant="ghost" className="h-11"><Link to="/demo">Explore staff demo <ArrowRight /></Link></Button></div></div>
          <div className="flex items-center gap-5"><div className="shrink-0 bg-card p-3">{demoUrl ? <QRCodeSVG value={demoUrl} size={132} level="M" /> : <QrCode className="size-32 text-muted-foreground" />}</div><div className="max-w-32"><p className="font-editorial text-xl">Scan. Sit. Savour.</p><p className="mt-2 text-xs leading-5 text-muted-foreground">Daily Restaurant<br />Al Barsha · Guest demo</p></div></div>
        </div>
      </section>
    </main>
  </PublicShell>;
}
