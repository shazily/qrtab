import { useRef, useState } from "react";
import { handMenuFiles } from "@/lib/pending-menu-files";
import { MENU_FILE_ACCEPT, isSupportedMenuFile, MAX_IMPORT_FILES } from "@/lib/menu-import";
import { toast } from "sonner";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, ExternalLink, ChartNoAxesColumn, Radio, Sparkles, FileSearch, ChefHat, ClipboardList, QrCode, ShieldCheck, Star, Upload, Camera, FileText, ImageIcon, UtensilsCrossed } from "lucide-react";
import { getDemoTable } from "@/lib/customer.functions";
import { PublicShell } from "@/components/PublicChrome";
import { DUFOODIE_ORIGIN, buildAiVisibilityUrl } from "@/lib/dufoodie-utm";
import { SITE_ORIGIN } from "@/lib/menu-json-ld";
import { Button } from "@/components/ui/button";
import { TransitionLoading } from "@/components/TransitionLoading";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import browsePhoto from "@/assets/browse-editorial.jpg";
import orderPhoto from "@/assets/order-editorial.jpg";
import enjoyPhoto from "@/assets/enjoy-editorial.jpg";
import dufoodieFeed from "@/assets/dufoodie-feed.jpg.asset.json";
import dufoodieProfile from "@/assets/dufoodie-profile.jpg.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "QRtab by Dufoodie — Browse. Order. Enjoy." },
    { name: "description", content: "Beautiful restaurant menus, thoughtful table ordering and staff-approved service. Free digital menus connected to Dufoodie restaurant discovery." },
    { property: "og:title", content: "QRtab by Dufoodie — Browse. Order. Enjoy." },
    { property: "og:description", content: "From the first look to the last bite. QR menus and table ordering, connected to Dufoodie creator reviews." },
    { property: "og:type", content: "website" },
    { property: "og:url", content: `${SITE_ORIGIN}/` },
    { name: "twitter:card", content: "summary_large_image" },
  ], links: [{ rel: "canonical", href: `${SITE_ORIGIN}/` }] }),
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
  { icon: Radio, title: "Live availability", copy: "No crossed-out paper or awkward apologies when a dish runs out." },
  { icon: Sparkles, title: "Found when diners ask AI", copy: "Real dishes and prices stay readable instead of locked inside static PDFs." },
];

function LiveDiscoverable() {
  return <section className="border-y border-primary/20 bg-primary/5" aria-labelledby="every-menu-heading">
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-6 sm:py-16 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-16">
      <div>
        <p className="font-body text-sm font-semibold tracking-wide text-primary">LIVE &amp; DISCOVERABLE</p>
        <h2 id="every-menu-heading" className="mt-4 max-w-xl font-editorial text-5xl leading-tight sm:text-6xl">One update.<br /><span className="text-primary">Every menu.</span></h2>
        <p className="mt-5 max-w-xl font-body text-lg leading-7 text-editorial-ink/80">Mark a dish sold out once — your table QRs and AI search stay accurate.</p>
      </div>
      <div className="grid gap-6">
        {liveItems.map((item) => <div key={item.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-2xl border border-primary/15 bg-card p-5 sm:p-6">
          <item.icon className="mt-1 size-7 text-primary" strokeWidth={1.75} />
          <div className="min-w-0">
            <h3 className="font-editorial text-2xl font-semibold leading-tight">{item.title}</h3>
            <p className="mt-2 font-body text-base leading-6 text-editorial-ink/80">{item.copy}</p>
          </div>
        </div>)}
      </div>
      <div className="grid gap-5 rounded-2xl bg-editorial-ink p-6 text-editorial-paper sm:p-8 md:col-span-2 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-10">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-body text-sm font-semibold tracking-wide text-editorial-paper/70"><FileSearch className="size-4 shrink-0" aria-hidden="true" />AI VISIBILITY REPORT BY DUFOODIE</p>
          <h3 className="mt-3 font-editorial text-3xl leading-tight sm:text-4xl">Who does AI recommend in your area — you or your rivals?</h3>
          <p className="mt-3 max-w-2xl font-body text-base leading-6 text-editorial-paper/80">Find out where you rank, who gets recommended ahead of you, and what AI is getting wrong about your restaurant.</p>
        </div>
        <Button asChild className="h-12 bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary/90"><a href={buildAiVisibilityUrl("homepage")} target="_blank" rel="noopener noreferrer">See Your AI Visibility Report <ArrowRight /></a></Button>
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
    { title: "Browse", number: "01", photo: browsePhoto, alt: "French toast with pear on a porcelain plate", copy: "Diners scan with no app. AI finds your dishes when people ask where to eat." },
    { title: "Order", number: "02", photo: orderPhoto, alt: "Fresh garlic, rosemary and olive oil on white linen", copy: "Everyone adds from their phone. Staff approves before the kitchen cooks." },
    { title: "Enjoy", number: "03", photo: enjoyPhoto, alt: "Golden waffles with berries and maple syrup", copy: "Good food. Great company. Everything else, simplified." },
  ];
  return <PublicShell current="home">
    <main className="flex-1 bg-editorial-paper text-editorial-ink">
      <section className="mx-auto max-w-6xl px-5 pb-8 pt-8 sm:px-6 md:pt-12">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 border-b border-border pb-6">
          <h1 className="col-span-2 font-editorial text-4xl sm:text-5xl">A live QR menu for your tables.</h1>
          <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="font-body text-lg text-editorial-ink/80 sm:text-xl">Recommended when people ask AI where to eat.</p>
            <a href={buildAiVisibilityUrl("homepage")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-body text-xs font-semibold text-primary transition-colors hover:bg-primary/20">
              <Sparkles aria-hidden="true" className="size-3.5 shrink-0" />
              Free AI Visibility Report
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
            </a>
          </div>
        </div>
        <div className="flex snap-x snap-mandatory divide-x divide-border overflow-x-auto [scrollbar-width:none] md:grid md:grid-cols-3">
          {stories.map((story) => <section key={story.title} className="relative w-[88%] shrink-0 snap-start px-3 py-6 sm:px-6 md:w-auto">
                        <img src={story.photo} alt={story.alt} width={1024} height={1024} loading={story.number === "01" ? "eager" : "lazy"} className="mx-auto my-3 aspect-square w-full max-w-72 object-contain mix-blend-multiply" />
            <h2 className="text-center font-editorial text-4xl">{story.title}</h2>
            <p className="mx-auto mt-3 max-w-64 text-center font-body text-lg leading-7 text-editorial-ink">{story.copy}</p>
            {story.number === "01" && <div className="mt-5 text-center"><Button type="button" onClick={() => setQrOpen(true)} className="h-12 w-full max-w-72 gap-2 rounded-lg px-4 text-sm font-semibold shadow-brand">Browse the demo menu <ArrowRight className="size-4 shrink-0" /></Button></div>}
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
          <div className="grid gap-8 rounded-2xl border border-primary/20 bg-primary/5 p-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-12">
            <div className="min-w-0">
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
            <div className="flex justify-center gap-4 md:justify-end">
              {[
                { shot: dufoodieFeed, alt: "Dufoodie on a phone: food creators and fresh restaurant picks", tilt: "md:-rotate-2" },
                { shot: dufoodieProfile, alt: "A restaurant page on Dufoodie with its rating, directions and creator review", tilt: "mt-8 md:rotate-2" },
              ].map((phone) => <div key={phone.shot.url} className={`aspect-[9/19] w-36 shrink-0 overflow-hidden rounded-[1.75rem] border-[5px] border-editorial-ink bg-card shadow-brand sm:w-44 ${phone.tilt}`}>
                <img src={phone.shot.url} alt={phone.alt} width={780} height={1688} loading="lazy" className="size-full object-cover object-top" />
              </div>)}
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
