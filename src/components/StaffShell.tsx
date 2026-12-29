import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState, type ReactNode } from "react";
import { ExternalLink, GraduationCap, History, LogOut, Menu, PanelLeftClose, PanelLeftOpen, PanelsTopLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BrandMark } from "@/components/PublicChrome";
import { ManagerTour } from "@/components/ManagerTour";
import { ManagerNav, useManagerRestaurant } from "@/components/ManagerNav";
import { SupportBanner } from "@/components/SupportBanner";

export function StaffShell({
  title,
  subtitle,
  actions,
  children,
  managerRestaurantId,
  history,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  managerRestaurantId?: string;
  history?: { restaurantId: string; branchId: string };
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const ctxRestaurant = useManagerRestaurant();
  const navRestaurant = managerRestaurantId ?? ctxRestaurant;
  const embed = useRouterState({ select: (s) => s.location.searchStr.includes("embed=1") });
  const [open, setOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [tourSignal, setTourSignal] = useState(0);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (embed) {
    return <div className="min-h-screen bg-background p-3 text-foreground">{children}</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-card/95 backdrop-blur-md">
        <div className={`mx-auto grid w-full min-w-0 ${navRestaurant ? "max-w-[1600px]" : "max-w-6xl"} grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3`}>
          <div className="flex items-center gap-2">
            {navRestaurant && (
              <Button variant="outline" className="h-12 gap-2 px-3 lg:hidden" aria-label="Open manager menu" aria-expanded={open} aria-controls="manager-drawer" onClick={() => setOpen(true)}>
                <Menu /> Menu
              </Button>
            )}
            {navRestaurant && (
              <Button variant="outline" size="icon" className="hidden size-12 lg:inline-flex" title={sidebarOpen ? "Close manager menu" : "Open manager menu"} aria-label={sidebarOpen ? "Close manager menu" : "Open manager menu"} aria-expanded={sidebarOpen} aria-controls="manager-sidebar" onClick={() => setSidebarOpen((value) => !value)}>
                {sidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
              </Button>
            )}
            <Link to="/home" aria-label="Staff screens"><BrandMark compact /></Link>
          </div>
          <div className="col-span-3 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="col-start-3 row-start-1 flex items-center gap-2">
            <div className="hidden items-center gap-1 md:flex">
              {history && (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/orders/$restaurantId/$branchId" params={history}><History /> Order history</Link>
                </Button>
              )}
              <Button asChild variant="ghost" size="sm"><Link to="/home"><PanelsTopLeft /> Screens</Link></Button>
              <Button asChild variant="ghost" size="sm"><Link to="/"><ExternalLink /> Public site</Link></Button>
            </div>
            {navRestaurant && <Button variant="outline" size="sm" className="h-10" onClick={() => setTourSignal((n) => n + 1)}><GraduationCap /><span className="hidden sm:inline">Tour</span></Button>}
            <div className="hidden min-w-0 items-center gap-2 lg:flex">{actions}</div>
            <Button onClick={signOut} variant="ghost" size="sm" aria-label="Sign out"><LogOut /><span className="hidden sm:inline">Sign out</span></Button>
          </div>
          {actions && <div className="col-span-3 flex min-w-0 flex-wrap items-center gap-2 [&>*]:max-w-full lg:hidden">{actions}</div>}
        </div>
      </header>
      <SupportBanner fallbackId={navRestaurant ?? undefined} />
      {navRestaurant && <ManagerTour openSignal={tourSignal} />}
      {navRestaurant ? (
        <div className="mx-auto flex w-full max-w-[1600px] flex-1">
          <aside id="manager-sidebar" className={`sticky top-[65px] hidden h-[calc(100vh-65px)] w-60 shrink-0 overflow-y-auto border-r border-border/70 bg-card/60 p-3 ${sidebarOpen ? "lg:block" : ""}`}>
            <div className="mb-2 flex items-center justify-between px-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Manager menu</p>
              <Button variant="ghost" size="icon" className="size-10" title="Close manager menu" aria-label="Collapse manager sidebar" onClick={() => setSidebarOpen(false)}><PanelLeftClose /></Button>
            </div>
            <ManagerNav restaurantId={navRestaurant} />
          </aside>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent id="manager-drawer" side="left" className="w-72 p-4">
              <SheetHeader><SheetTitle>Manager menu</SheetTitle></SheetHeader>
              <div className="mt-4"><ManagerNav restaurantId={navRestaurant} onNavigate={() => setOpen(false)} /></div>
            </SheetContent>
          </Sheet>
          <main className="min-w-0 flex-1 px-4 py-6">{children}</main>
        </div>
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      )}
      <footer className="border-t border-border/70 bg-card px-4 py-4 text-center text-xs text-muted-foreground">
        TableQR staff operations · <Link to="/home" className="font-medium text-foreground hover:text-primary">All screens</Link>
      </footer>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 rounded-lg border border-border/70 bg-card p-5 shadow-sm ${className}`}>
      {children}
    </div>
  );
}
