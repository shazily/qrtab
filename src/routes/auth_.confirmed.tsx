import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { MailCheck, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMyWorkspace } from "@/lib/staff.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PublicShell } from "@/components/PublicChrome";

export const Route = createFileRoute("/auth_/confirmed")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Email confirmation · QRtab" },
      { name: "description", content: "Confirm your QRtab account and continue to your restaurant workspace." },
      { property: "og:title", content: "Email confirmation · QRtab" },
      { property: "og:description", content: "Confirm your QRtab account and continue to your restaurant workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AuthConfirmedPage,
});

type LinkState = "loading" | "confirmed" | "invalid";

function AuthConfirmedPage() {
  const fetchWorkspace = useServerFn(getMyWorkspace);
  const [linkState, setLinkState] = useState<LinkState>("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const query = new URLSearchParams(window.location.search);
      const linkError = hash.get("error") ?? query.get("error") ?? hash.get("error_code") ?? query.get("error_code");
      if (linkError) {
        if (active) setLinkState("invalid");
        return;
      }

      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionError || !data.session?.user) {
          setLinkState("invalid");
          return;
        }
        setUserId(data.session.user.id);
        setLinkState("confirmed");
      } catch {
        if (active) setLinkState("invalid");
      }
    }

    void loadSession();
    return () => { active = false; };
  }, []);

  const workspaceQuery = useQuery({
    queryKey: ["confirmed-workspace", userId],
    queryFn: () => fetchWorkspace(),
    enabled: linkState === "confirmed" && userId !== null,
  });

  async function resendConfirmation(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/confirmed` },
      });
      if (error) throw error;
      setNotice("Confirmation email sent. Check your inbox and spam folder.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const workspace = workspaceQuery.data;
  const hasRestaurant = (workspace?.staff ?? []).length > 0;

  return (
    <PublicShell current="auth">
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-12 sm:py-16">
        <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-7 shadow-xl sm:p-10">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-lg bg-primary/10 text-primary">
              {linkState === "invalid" ? <ShieldCheck aria-hidden="true" /> : <MailCheck aria-hidden="true" />}
            </div>
            <h1 className="text-3xl font-bold text-foreground">
              {linkState === "confirmed" ? "Email confirmed. Welcome to QRtab." : linkState === "invalid" ? "Confirmation link unavailable" : "Confirming your email…"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {linkState === "confirmed" ? "Your email is verified. Continue to your QRtab workspace." : linkState === "invalid" ? "This confirmation link has expired or has already been used." : "Loading your session…"}
            </p>
          </div>

          {linkState === "loading" && <p className="text-center text-sm text-muted-foreground" role="status">Please wait while we confirm your email.</p>}

          {linkState === "confirmed" && (
            <div>
              {workspaceQuery.isPending ? (
                <Button className="h-11 w-full" disabled>Loading your workspace…</Button>
              ) : workspaceQuery.isError ? (
                <div className="space-y-4 text-center">
                  <p className="text-sm text-destructive">We couldn't load your account. Please try again.</p>
                  <Button className="h-11 w-full" onClick={() => void workspaceQuery.refetch()}>Try again</Button>
                </div>
              ) : workspace?.isPlatformAdmin ? (
                <Button asChild className="h-11 w-full"><Link to="/platform-admin">Open platform admin</Link></Button>
              ) : hasRestaurant ? (
                <Button asChild className="h-11 w-full"><Link to="/home">Go to dashboard</Link></Button>
              ) : (
                <Button asChild className="h-11 w-full"><Link to="/setup">Set up your restaurant</Link></Button>
              )}
            </div>
          )}

          {linkState === "invalid" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Sign in if you already confirmed your email, or request a new confirmation link.</p>
              {error && <p className="text-sm text-destructive">{error}</p>}
              {notice && <p className="text-sm text-success">{notice}</p>}
              <Button asChild variant="outline" className="h-11 w-full"><Link to="/auth">Sign in</Link></Button>
              <form onSubmit={resendConfirmation} className="space-y-4 border-t border-border pt-4">
                <div className="space-y-1.5">
                  <Label htmlFor="resend-email">Email</Label>
                  <Input id="resend-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <Button type="submit" className="h-11 w-full" disabled={busy}>
                  {busy ? "Sending…" : "Resend confirmation email"}
                </Button>
              </form>
            </div>
          )}
        </div>
      </main>
    </PublicShell>
  );
}
