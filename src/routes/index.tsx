import { useRef, useState } from "react";
import { handMenuFiles } from "@/lib/pending-menu-files";
import { MENU_FILE_ACCEPT, isSupportedMenuFile, MAX_IMPORT_FILES } from "@/lib/menu-import";
import { toast } from "sonner";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, ExternalLink, ChartNoAxesColumn, CircleCheck, Search, ChefHat, ClipboardList, QrCode, ShieldCheck, Star, Upload, Camera, FileText, ImageIcon, UtensilsCrossed } from "lucide-react";
import { getDemoTable } from "@/lib/customer.functions";
import { PublicShell } from "@/components/PublicChrome";
import { DUFOODIE_ORIGIN } from "@/lib/dufoodie-utm";
import { Button } from "@/components/ui/button";
import { TransitionLoading } from "@/components/TransitionLoading";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import browsePhoto from "@/assets/browse-editorial.jpg";
import orderPhoto from "@/assets/order-editorial.jpg";
import enjoyPhoto from "@/assets/enjoy-editorial.jpg";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "QRtab by Dufoodie — Browse. Order. Enjoy." },
    { name: "description", content: "Beautiful restaurant menus, thoughtful table ordering and staff-approved service. Free digital menus connected to Dufoodie restaurant discovery." },
    { property: "og:title", content: "QRtab by Dufoodie — Browse. Order. Enjoy." },
    { property: "og:description", content: "From the first look to the last bite. QR menus and table ordering, connected to Dufoodie creator reviews." },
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

const liveItems = [
  { icon: CircleCheck, title: "Live availability", copy: "No crossed-out paper, no awkward apologies when a dish runs out." },
  { icon: Search, title: "Found on Google & AI", copy: "Real dishes, prices, and stock stay readable instead of locked inside static PDFs." },
];

function LiveDiscoverable() {
  const [inStock, setInStock] = useState(true);
  const rows = [
    { where: "Table QR menus", status: inStock ? "Available to order" : "Marked Sold out · button disabled" },
    { where: "Public web menu", status: inStock ? "Listed as In stock" : "Listed as Sold out" },
    { where: "Google, ChatGPT, Claude, Perplexity & Gemini", status: inStock ? "Live status synced: In stock" : "Live status synced: Out of stock" },
  ];
  return <section className="mx-auto max-w-6xl px-5 pb-12 pt-4 sm:px-6">
    <div className="grid gap-8 md:grid-cols-2 md:items-center md:gap-12">
      <div>
        <p className="font-body text-sm font-semibold tracking-wide text-primary">LIVE &amp; DISCOVERABLE</p>
        <h2 className="mt-3 font-editorial text-3xl sm:text-4xl">One update. Every menu.</h2>
        <p className="mt-3 max-w-xl font-body text-base leading-6 text-editorial-ink/80">Mark a dish sold out once—every table QR, Google, ChatGPT, Claude, Perplexity, and Gemini stays accurate.</p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          {liveItems.map((item) => <div key={item.title}>
            <item.icon className="size-7 text-primary" strokeWidth={1.75} />
            <h3 className="mt-3 font-editorial text-xl font-semibold leading-tight sm:text-2xl">{item.title}</h3>
            <p className="mt-2 font-body text-base leading-6 text-editorial-ink/80">{item.copy}</p>
          </div>)}
        </div>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-body text-sm font-semibold tracking-wide text-primary">Try it live</p>
          <p className="font-body text-xs text-muted-foreground">Interactive preview</p>
        </div>
        <label className="mt-4 grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-editorial-paper p-4">
          <span className="min-w-0">
            <span className="block font-editorial text-xl font-semibold leading-tight">Charcoal Lamb Chops</span>
            <span className={`mt-1 block font-body text-sm font-semibold ${inStock ? "text-success" : "text-destructive"}`}>{inStock ? "In stock" : "Sold out"}</span>
          </span>
          <button type="button" role="switch" aria-checked={inStock} aria-label="Charcoal Lamb Chops in stock" onClick={() => setInStock((v) => !v)} className={`inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${inStock ? "bg-primary" : "bg-input"}`}>
            <span className={`pointer-events-none block size-6 rounded-full bg-background shadow-md transition-transform ${inStock ? "translate-x-5.5" : "translate-x-0.5"}`} />
          </button>
        </label>
        <ul className="mt-4 divide-y divide-border" aria-live="polite">
          {rows.map((row) => <li key={row.where} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3">
            <span className={`mt-1.5 size-2 rounded-full ${inStock ? "bg-success" : "bg-destructive"}`} />
            <span className="min-w-0">
              <span className="block font-body text-sm text-muted-foreground">{row.where}</span>
              <span className="block font-body text-base font-semibold">{row.status}</span>
            </span>
          </li>)}
        </ul>
      </div>
    </div>
  </section>;
}

function Landing() {
  const fetchDemo = useServerFn(getDemoTable);
  const { data: demo, isError: demoError, refetch: retryDemo } = useQuery({ queryKey: ["demo-table"], queryFn: () => fetchDemo() });
  const [qrOpen, setQrOpen] = useState(false);
  const navigate = useNavigate();
  const pickRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const sendFiles = (list: FileList | null) => {
    const all = Array.from(list ?? []);
    const ok = all.filter(isSupportedMenuFile).slice(0, MAX_IMPORT_FILES);
    if (!ok.length) { if (all.length) toast.error("Please choose a menu photo (JPG, PNG, WebP, HEIC) or a PDF."); return; }
    localStorage.removeItem("tableqr:menu-draft");
    handMenuFiles(ok);
    void navigate({ to: "/setup" });
  };
  const demoUrl = demo && typeof window !== "undefined" ? `${window.location.origin}/order/${demo.slug}/${demo.branchId}/${demo.tableId}?token=${demo.token}` : "";
  const stories = [
    { title: "Browse", number: "01", photo: browsePhoto, alt: "French toast with pear on a porcelain plate", copy: "A menu worth lingering over." },
    { title: "Order", number: "02", photo: orderPhoto, alt: "Fresh garlic, rosemary and olive oil on white linen", copy: "Let everyone on the table choose. The order appears as one." },
    { title: "Enjoy", number: "03", photo: enjoyPhoto, alt: "Golden waffles with berries and maple syrup", copy: "Good food. Great company. Everything else, simplified." },
  ];
  return <PublicShell current="home">
    <main className="flex-1 bg-editorial-paper text-editorial-ink">
      <section className="mx-auto max-w-6xl px-5 pb-8 pt-8 sm:px-6 md:pt-12">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 border-b border-border pb-6">
          <h1 className="col-span-2 font-editorial text-4xl sm:text-5xl">Stop serving like it’s the 90s. Get QR.</h1>
          <p className="col-span-2 font-body text-lg text-editorial-ink/80 sm:text-xl">Be ready when diners ask AI where to eat.</p>
        </div>
        <div className="flex snap-x snap-mandatory divide-x divide-border overflow-x-auto [scrollbar-width:none] md:grid md:grid-cols-3">
          {stories.map((story) => <section key={story.title} className="relative w-[88%] shrink-0 snap-start px-3 py-6 sm:px-6 md:w-auto">
                        <img src={story.photo} alt={story.alt} width={1024} height={1024} loading={story.number === "01" ? "eager" : "lazy"} className="mx-auto my-3 aspect-square w-full max-w-72 object-contain mix-blend-multiply" />
            {story.number === "01" && <div className="mb-4 text-center"><Button type="button" onClick={() => setQrOpen(true)} className="h-12 w-full max-w-72 gap-2 rounded-lg px-4 text-sm font-semibold shadow-brand">Browse the demo menu <ArrowRight className="size-4 shrink-0" /></Button></div>}
            <h2 className="text-center font-editorial text-4xl">{story.title}</h2>
            <p className="mx-auto mt-3 max-w-64 text-center font-body text-lg leading-7 text-editorial-ink">{story.copy}</p>
          </section>)}
        </div>
        <div className="mt-2 grid items-center gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8 md:grid-cols-[1fr_auto]">
          <div>
            <p className="font-body text-sm font-semibold tracking-wide text-primary">AI MENU SETUP</p>
            <h2 className="mt-2 font-editorial text-3xl sm:text-4xl">Create your restaurant in 30 seconds.</h2>
            <p className="mt-2 max-w-xl font-body text-base text-muted-foreground">Scan your menu. Review it. Go live for tables, Google, and AI.</p>
          </div>
          <div role="button" tabIndex={0} aria-label="Upload your menu" onClick={() => pickRef.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickRef.current?.click(); } }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); sendFiles(e.dataTransfer.files); }}
            className={`flex w-full cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors md:w-80 ${dragging ? "border-primary bg-primary/10" : "border-primary/40 bg-editorial-paper hover:border-primary"}`}>
            <input ref={pickRef} type="file" multiple accept={MENU_FILE_ACCEPT} className="hidden" onChange={(e) => { sendFiles(e.target.files); e.target.value = ""; }} />
            <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { sendFiles(e.target.files); e.target.value = ""; }} />
            <Upload className="size-7 text-primary" />
            <p className="font-body text-base font-semibold">Drop menu photos or a PDF</p>
            <p className="flex items-center gap-3 font-body text-sm text-editorial-ink/70"><span className="flex items-center gap-1"><ImageIcon className="size-4" />Photos</span><span className="flex items-center gap-1"><FileText className="size-4" />PDF</span></p>
            <div className="grid w-full grid-cols-2 gap-2">
              <Button type="button" className="h-12 gap-2 font-semibold shadow-brand" onClick={(e) => { e.stopPropagation(); camRef.current?.click(); }}><Camera className="size-4" />Scan menu</Button>
              <Button type="button" variant="outline" className="h-12 gap-2 font-semibold" onClick={(e) => { e.stopPropagation(); pickRef.current?.click(); }}><Upload className="size-4" />Upload</Button>
            </div>
          </div>
        </div>
      </section>
      <LiveDiscoverable />
      <section className="border-y border-border bg-card">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
          <p className="font-body text-sm font-semibold tracking-wide text-primary">MADE FOR HOSPITALITY</p>
          <h2 className="mt-3 font-editorial text-3xl sm:text-4xl">Everything a table needs.</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3">
            {features.map((feature) => <div key={feature.title}>
              <feature.icon className="size-7 text-primary" strokeWidth={1.75} />
              <h3 className="mt-3 font-editorial text-xl font-semibold leading-tight sm:text-2xl">{feature.title}</h3>
              <p className="mt-2 font-body text-base leading-6 text-editorial-ink/80">{feature.copy}</p>
            </div>)}
          </div>
        </div>
      </section>
      <section className="bg-editorial-paper">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
            <p className="font-body text-sm font-semibold tracking-wide text-primary">CONNECTED TO DUFOODIE</p>
            <h2 className="mt-2 font-editorial text-2xl sm:text-3xl">Your menu. Discovered by food lovers.</h2>
            <p className="mt-3 max-w-2xl font-body text-base text-editorial-ink/80">
              Host your free digital menu on QRtab by Dufoodie. When your restaurant is featured on
              Dufoodie&apos;s creator-driven discovery platform, guests can browse your full menu, see real dishes
              and prices, and find you through authentic reviews — all without leaving their feed.
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" />Free digital menu</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" />Connected to Dufoodie reviews</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" />Search-indexed for discovery</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="h-12 bg-editorial-ink px-5 text-editorial-paper hover:bg-editorial-ink/90"><Link to="/setup">Create your free menu <ArrowRight /></Link></Button>
              <Button asChild variant="outline" className="h-12 px-5"><a href={`${DUFOODIE_ORIGIN}/?utm_source=qrtab&utm_medium=homepage`} target="_blank" rel="noopener noreferrer">Explore Dufoodie <ExternalLink /></a></Button>
            </div>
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
