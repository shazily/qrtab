import { Link } from "@tanstack/react-router";
import { ArrowRight, QrCode } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="QRtab by Dufoodie">
      <span className={`${compact ? "h-8 w-8 rounded-md" : "h-10 w-10 rounded-lg"} grid place-items-center bg-primary text-primary-foreground shadow-brand`}>
        <QrCode className={compact ? "h-4 w-4" : "h-5 w-5"} aria-hidden="true" />
      </span>
      <span className={`${compact ? "text-base" : "text-xl"} font-bold text-foreground`}>
        QR<span className="text-primary">tab</span>
      </span>
    </span>
  );
}

export function PublicHeader({ current }: { current?: "home" | "demo" | "auth" | undefined }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" aria-label="TableQR home"><BrandMark /></Link>
        <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-3">
          <Button asChild variant="ghost" size="sm" className={`hidden sm:inline-flex ${current === "home" ? "bg-accent text-accent-foreground" : ""}`}>
            <Link to="/">Home</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-primary/25 bg-primary/5 text-primary hover:bg-primary/10">
            <Link to="/demo">Staff demo <ArrowRight /></Link>
          </Button>
          {current !== "auth" && (
            <Button asChild size="sm"><Link to="/auth">Staff sign in</Link></Button>
          )}
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-border/70 bg-card">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-center sm:flex-row sm:px-6 sm:text-left">
        <BrandMark compact />
        <p className="text-xs text-muted-foreground">QR menus and table ordering, powered by Dufoodie.</p>
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
          Ready to serve
        </div>
      </div>
    </footer>
  );
}

export function PublicShell({ children, current }: { children: ReactNode; current?: "home" | "demo" | "auth" }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader current={current} />
      {children}
      <PublicFooter />
    </div>
  );
}

export function RestaurantCredit() {
  return (
    <footer className="px-4 py-8 text-center text-xs opacity-55">
      <Link to="/" className="inline-flex items-center gap-1.5 font-medium hover:opacity-100">
        QRtab by Dufoodie <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </footer>
  );
}