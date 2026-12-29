import { useState } from "react";
import { ArrowRight, Check, ExternalLink, FileSearch, RefreshCw } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/StaffShell";
import { PROGRESS_STEPS, canRequestAgain, progressFor, type AiVisibilityCardData, type AiVisibilityReport } from "@/lib/ai-visibility-bridge";
import { getAiVisibilityStatus, startAiVisibilityCheck } from "@/lib/ai-visibility-bridge.functions";
import { buildAiVisibilityUrl } from "@/lib/dufoodie-utm";

const INTRO = "Who does AI recommend in your area — you or your rivals?";
const PITCH = "Find out where you rank, who gets recommended ahead of you, and what AI is getting wrong about your restaurant.";

function PlainLink({ variant = "default" }: { variant?: "default" | "outline" }) {
  return (
    <Button asChild variant={variant} className="mt-4 min-h-11"><a href={buildAiVisibilityUrl("admin_discovery")} target="_blank" rel="noopener noreferrer">See Your AI Visibility Report<ArrowRight className="size-4" /></a></Button>
  );
}

function FixList({ title, fixes }: { title: string; fixes: string[] }) {
  if (!fixes.length) return null;
  return (
    <div className="min-w-0 rounded-lg border border-border p-4">
      <h4 className="text-sm font-semibold">{title}</h4>
      <ol className="mt-3 space-y-2 text-sm">
        {fixes.map((fix, i) => (
          <li key={fix} className="flex gap-2"><span className="shrink-0 font-semibold tabular-nums text-primary">{i + 1}.</span><span className="min-w-0 break-words">{fix}</span></li>
        ))}
      </ol>
    </div>
  );
}

function Report({ report, consultUrl }: { report: AiVisibilityReport; consultUrl: string | null }) {
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        {report.score !== null && (
          <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-center">
            <p className="text-3xl font-semibold tabular-nums">{report.score}</p>
            <p className="text-xs text-muted-foreground">AI visibility score</p>
          </div>
        )}
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="text-lg font-semibold">Your AI Visibility report is ready</h3>
          <p className="mt-1 text-sm text-muted-foreground">See where AI recommends you, who it names instead, and what to fix.</p>
        </div>
      </div>
      {(report.dufoodieFixes.length > 0 || report.restaurantFixes.length > 0) && (
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          <FixList title="What Dufoodie does" fixes={report.dufoodieFixes} />
          <FixList title="What you do" fixes={report.restaurantFixes} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild className="min-h-11"><a href={report.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Open full report</a></Button>
        {consultUrl && <Button asChild variant="outline" className="min-h-11"><a href={consultUrl} target="_blank" rel="noopener noreferrer">Book a partner consult<ArrowRight className="size-4" /></a></Button>}
      </div>
    </>
  );
}

export function AiVisibilityCard({ restaurantId, isDemo, availableDishes, onEditMenu }: { restaurantId: string; isDemo: boolean; availableDishes: number; onEditMenu?: (() => void) | undefined }) {
  const load = useServerFn(getAiVisibilityStatus);
  const start = useServerFn(startAiVisibilityCheck);
  const [branchId, setBranchId] = useState<string | null>(null);
  const qc = useQueryClient();
  const [menuMissing, setMenuMissing] = useState(false);

  const query = useQuery({
    queryKey: ["ai-visibility", restaurantId, branchId],
    enabled: !isDemo,
    retry: 1,
    refetchOnWindowFocus: "always",
    queryFn: () => load({ data: { restaurantId, branchId } }),
  });
  const data = query.data;
  const active = data?.enabled ? data : null;
  // Keep the branch picker visible while another branch loads.
  const first = qc.getQueryData<AiVisibilityCardData>(["ai-visibility", restaurantId, null]);
  const branches = active?.branches ?? (first?.enabled ? first.branches : []);

  const mutation = useMutation({
    mutationFn: async ({ tab, branch }: { tab: Window | null; branch: string | null }) => {
      const result = await start({ data: { restaurantId, branchId: branch } });
      if (result.ok) {
        if (tab && !tab.closed) tab.location.replace(result.url);
        else window.location.assign(result.url);
        return;
      }
      tab?.close();
      if (result.reason === "menu") setMenuMissing(true);
      else toast.error(result.reason === "busy" ? "Too many attempts. Please try again later." : "We couldn't reach Dufoodie. Please try again.");
    },
    onError: (_error, { tab }) => {
      tab?.close();
      toast.error("We couldn't start your check. Please try again.");
    },
  });

  function begin() {
    // Opened during the click so popup blockers allow it.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    mutation.mutate({ tab, branch: active?.branchId ?? null });
  }

  const needsMenu = availableDishes === 0 || menuMissing;
  const state = active?.state;
  const progress = state && !state.report ? progressFor(state.status) : null;
  const startButton = (label: string, variant: "default" | "outline" = "default") => (
    <Button variant={variant} className="mt-4 min-h-11" disabled={mutation.isPending} onClick={begin}>{mutation.isPending ? "Opening Dufoodie…" : label}<ArrowRight className="size-4" /></Button>
  );

  return (
    <Card>
      <div data-testid="ai-visibility-card">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-primary"><FileSearch className="size-4 shrink-0" aria-hidden="true" />AI VISIBILITY REPORT BY DUFOODIE</p>

        {!isDemo && branches.length > 1 && (
          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm font-medium">
            Branch
            <select className="min-h-11 max-w-full rounded-md border border-input bg-background px-3 text-sm" value={branchId ?? active?.branchId ?? branches[0]?.id} onChange={(e) => setBranchId(e.target.value)}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}

        {!isDemo && query.isPending ? (
          <>
            <h3 className="mt-2 text-lg font-semibold">{INTRO}</h3>
            <p role="status" className="mt-1 text-sm text-muted-foreground">Loading…</p>
          </>
        ) : !isDemo && query.isError && !data ? (
          <>
            <h3 className="mt-2 text-lg font-semibold">{INTRO}</h3>
            <p className="mt-1 text-sm text-muted-foreground">We couldn't load your AI Visibility check.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="mt-4 min-h-11" onClick={() => void query.refetch()}>Try again</Button>
              <PlainLink variant="outline" />
            </div>
          </>
        ) : !state ? (
          <>
            <h3 className="mt-2 text-lg font-semibold">{INTRO}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{PITCH}</p>
            <PlainLink />
          </>
        ) : state.report ? (
          <>
            <Report report={state.report} consultUrl={state.consultUrl} />
            {canRequestAgain(state) && !needsMenu && startButton("Run a new check", "outline")}
          </>
        ) : progress ? (
          <div role="status">
            <h3 className="mt-2 text-lg font-semibold">{progress.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{progress.detail}</p>
            <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PROGRESS_STEPS.map((label, i) => (
                <li key={label} aria-current={i === progress.step ? "step" : undefined} className="min-w-0">
                  <div className={`h-1.5 rounded-full ${i <= progress.step ? "bg-primary" : "bg-muted"}`} />
                  <p className={`mt-2 flex items-center gap-1 text-xs ${i <= progress.step ? "font-medium" : "text-muted-foreground"}`}>{i < progress.step && <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}{label}</p>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button variant="outline" className="min-h-11" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="size-4" />Check for updates</Button>
              {state.submittedAt && <p className="text-sm text-muted-foreground">Requested {new Date(state.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>}
            </div>
          </div>
        ) : state.status === "sent" ? (
          <>
            <h3 className="mt-2 text-lg font-semibold">Your report was sent</h3>
            <p className="mt-1 text-sm text-muted-foreground">The link is no longer available here. Contact Dufoodie if you need it again.</p>
          </>
        ) : needsMenu ? (
          <>
            <h3 className="mt-2 text-lg font-semibold">Update your menu first</h3>
            <p className="mt-1 text-sm text-muted-foreground">Your free AI Visibility check uses the dishes you serve. Add a dish or mark one as available, then come back.</p>
            {onEditMenu && <Button className="mt-4 min-h-11" onClick={onEditMenu}>Open menu builder<ArrowRight className="size-4" /></Button>}
          </>
        ) : (
          <>
            <h3 className="mt-2 text-lg font-semibold">{INTRO}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{PITCH}</p>
            {startButton("Get my free AI check")}
            <p className="mt-3 text-xs text-muted-foreground">We'll share your restaurant details, menu, name and email with Dufoodie so the form is filled in. You confirm before anything is submitted.</p>
          </>
        )}
      </div>
    </Card>
  );
}
