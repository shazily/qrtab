import { useEffect, useState } from "react";
import { ConciergeBell, LoaderCircle } from "lucide-react";
import { loadingProgress } from "@/lib/loading-progress";

const messages = [
  "Setting a place for your appetite…",
  "Good taste is on its way…",
  "A little less waiting, a little more eating…",
];

export function TransitionLoading({ completed = 0, total = 1, compact = false, detail = "Opening your page" }: {
  completed?: number;
  total?: number;
  compact?: boolean;
  detail?: string;
}) {
  const [message, setMessage] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setMessage((value) => (value + 1) % messages.length), 3500);
    return () => window.clearInterval(timer);
  }, []);
  const percent = loadingProgress(completed, total);

  return <div className={compact ? "py-4 text-center" : "grid min-h-dvh place-items-center bg-background px-6 text-foreground"}>
    <div className="mx-auto w-full max-w-xs text-center" role="status" aria-live="polite" aria-busy="true">
      <div className="relative mx-auto mb-6 grid size-16 place-items-center rounded-full bg-accent text-primary">
        <ConciergeBell className="size-8 motion-safe:animate-pulse" strokeWidth={1.5} aria-hidden="true" />
        <LoaderCircle className="absolute -bottom-1 -right-1 size-5 motion-safe:animate-spin" aria-hidden="true" />
      </div>
      <h2 className="min-h-16 font-editorial text-2xl leading-8">{messages[message]}</h2>
      <p className="mt-3 text-xs text-muted-foreground">{detail}</p>
      <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground"><span>Setup complete</span><span className="font-semibold tabular-nums text-foreground">{percent}%</span></div>
      <progress aria-label="Setup progress" value={percent} max={100} className="mt-2 h-1.5 w-full appearance-none overflow-hidden rounded-full bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary" />
    </div>
  </div>;
}
/** Calm, information-first loader for staff workspaces (no whimsy, no fake progress). */
export function StaffLoading({ detail = "Loading your workspace" }: { detail?: string }) {
  return <div className="grid min-h-[60dvh] place-items-center bg-background px-6 text-foreground">
    <div className="flex items-center gap-3 text-sm text-muted-foreground" role="status" aria-live="polite" aria-busy="true">
      <LoaderCircle className="size-5 text-primary motion-safe:animate-spin" aria-hidden="true" />
      <span>{detail}…</span>
    </div>
  </div>;
}
