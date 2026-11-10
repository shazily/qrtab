import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, ChartNoAxesColumn, ChefHat, ClipboardList, QrCode, ShieldCheck, Star, UtensilsCrossed } from "lucide-react";
import { getDemoTable } from "@/lib/customer.functions";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";
import { TransitionLoading } from "@/components/TransitionLoading";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

const features = [
  { icon: QrCode, title: "QR menus", copy: "Guests scan, browse and order from their own phone. No app, no waiting." },
  { icon: ShieldCheck, title: "Staff approval", copy: "Every guest order passes your team before it reaches the kitchen." },
  { icon: ChefHat, title: "Kitchen boards", copy: "Live tickets, timers and status lanes keep the pass moving." },
  { icon: ClipboardList, title: "Table service", copy: "Waiters see every table, course and correction at a glance." },
  { icon: ChartNoAxesColumn, title: "Sales analytics", copy: "Daily revenue, dish performance and voice of customer in one view." },
  { icon: Star, title: "Guest loyalty", copy: "Rewards, promotions and feedback that bring diners back." },
];

function Landing() {
  const fetchDemo = useServerFn(getDemoTable);
  const { data: demo, isError: demoError, refetch: retryDemo } = useQuery({ queryKey: ["demo-table"], queryFn: () => fetchDemo() });
  const [qrOpen, setQrOpen] = useState(false);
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
            {story.number === "01" && <div className="mb-4 text-center"><Button type="button" onClick={() => setQrOpen(true)} className="h-12 w-full max-w-72 gap-2 rounded-lg px-4 text-sm font-semibold shadow-brand">Browse the demo menu <ArrowRight className="size-4 shrink-0" /></Button></div>}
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
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
          <p className="text-xs text-muted-foreground">MADE FOR HOSPITALITY</p>
          <h2 className="mt-3 font-editorial text-3xl sm:text-4xl">Everything a table needs.</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3">
            {features.map((feature) => <div key={feature.title}>
              <feature.icon className="size-5 text-primary" strokeWidth={1.75} />
              <h3 className="mt-3 font-editorial text-lg leading-tight">{feature.title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">{feature.copy}</p>
            </div>)}
          </div>
        </div>
      </section>
    </main>
    <Dialog open={qrOpen} onOpenChange={setQrOpen}>
      <DialogContent className="max-w-xs bg-editorial-paper text-editorial-ink">
        <DialogHeader>
          <DialogTitle className="font-editorial text-2xl">Take a seat</DialogTitle>
          <DialogDescription>Scan to open the Daily Restaurant demo menu, or enter directly.</DialogDescription>
        </DialogHeader>
        {demoError ? <div className="py-4 text-center"><p className="mb-3 text-sm text-muted-foreground">The demo couldn't load. Let's try again.</p><Button variant="outline" onClick={() => void retryDemo()}>Try again</Button></div> : !demo ? <TransitionLoading compact detail="Finding your demo table" /> : <div className="mx-auto bg-card p-3"><QRCodeSVG value={demoUrl} size={180} level="M" /></div>}
        {demo && <Button asChild className="h-12 w-full bg-editorial-ink text-editorial-paper hover:bg-editorial-ink/90"><Link to="/order/$slug/$branchId/$tableId" params={{ slug: demo.slug, branchId: demo.branchId, tableId: demo.tableId }} search={{ token: demo.token }}>Enter without QR <ArrowRight /></Link></Button>}
      </DialogContent>
    </Dialog>
  </PublicShell>;
}
