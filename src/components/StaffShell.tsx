import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ReactNode } from "react";
import { ExternalLink, LogOut, PanelsTopLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/PublicChrome";

export function StaffShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-card/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3">
          <Link to="/home" aria-label="Staff screens"><BrandMark compact /></Link>
          <div className="col-span-3 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <h1 className="text-lg font-semibold">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="col-start-3 row-start-1 flex items-center gap-2">
            <div className="hidden items-center gap-1 md:flex">
              <Button asChild variant="ghost" size="sm"><Link to="/home"><PanelsTopLeft /> Screens</Link></Button>
              <Button asChild variant="ghost" size="sm"><Link to="/"><ExternalLink /> Public site</Link></Button>
            </div>
            {actions}
            <Button onClick={signOut} variant="ghost" size="sm" aria-label="Sign out"><LogOut /><span className="hidden sm:inline">Sign out</span></Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-border/70 bg-card px-4 py-4 text-center text-xs text-muted-foreground">
        TableQR staff operations · <Link to="/home" className="font-medium text-foreground hover:text-primary">All screens</Link>
      </footer>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-border/70 bg-card p-5 shadow-sm ${className}`}>
      {children}
    </div>
  );
}
