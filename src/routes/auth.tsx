import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, MailCheck, Monitor, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/PublicChrome";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Staff sign in · TableQR" },
      { name: "description", content: "Sign in to your restaurant's kitchen, floor, front desk or admin screens." },
      { property: "og:title", content: "Staff sign in · TableQR" },
      { property: "og:description", content: "Sign in to manage your QR menu, tables and live orders." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/home", replace: true });
    });
  }, [navigate]);

  async function resendConfirmation() {
    if (!confirmationEmail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: confirmationEmail,
        options: { emailRedirectTo: `${window.location.origin}/auth/confirmed` },
      });
      if (error) throw error;
      setNotice("Confirmation email sent again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/home", replace: true });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirmed`, data: { full_name: fullName } },
        });
        if (error) throw error;
        if (data.session) {
          navigate({ to: "/home", replace: true });
        }
        else setConfirmationEmail(email);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicShell current="auth">
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-12 sm:py-16">
        <div className="w-full max-w-md">
<p className="mx-auto mb-6 flex w-fit max-w-full items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-brand" role="note"><Monitor className="size-4 shrink-0" aria-hidden="true" />Staff screens are best viewed on a desktop or tablet.</p>
        <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-7 shadow-xl sm:p-10">
          <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-lg bg-primary/10 text-primary">{confirmationEmail ? <MailCheck aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}</div>
          <h1 className="text-3xl font-bold text-foreground">
            {confirmationEmail ? "Check your email" : mode === "signin" ? "Staff sign in" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {confirmationEmail ? <>We sent a confirmation link to <span className="font-semibold break-words text-foreground">{confirmationEmail}</span>.</> : "Open your restaurant setup, floor, kitchen or front desk."}
          </p>
        </div>
        {confirmationEmail ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">Click the link in the email to confirm your account. If it doesn't arrive, check your spam or junk folder.</p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {notice && <p className="text-sm text-success">{notice}</p>}
            <Button type="button" variant="outline" className="h-11 w-full" disabled={busy} onClick={() => void resendConfirmation()}>
              {busy ? "Sending…" : "Resend confirmation email"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full text-muted-foreground"
              onClick={() => { setConfirmationEmail(null); setMode("signin"); setError(null); setNotice(null); }}
            >
              Back to sign in
            </Button>
          </div>
        ) : (
          <>
            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="name">Full name</Label>
                  <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              {notice && <p className="text-sm text-success">{notice}</p>}
              <Button type="submit" disabled={busy} className="h-11 w-full">
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>
            <Button
              type="button"
              variant="ghost"
              className="mt-4 w-full text-muted-foreground"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            >
              {mode === "signin" ? "Need an account? Create one" : "Already have an account? Sign in"}
            </Button>
          </>
        )}
        <div className="mt-6 border-t border-border pt-6 text-center">
          <p className="text-xs text-muted-foreground">Want to look around first?</p>
          <Link to="/demo" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            Enter the staff demo <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        </div>
      </div>
      </main>
    </PublicShell>
  );
}
