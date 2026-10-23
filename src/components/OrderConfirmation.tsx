import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Request = { title: string; description: string; run: () => Promise<unknown> | void; destructive?: boolean };

export function useOrderConfirmation() {
  const [request, setRequest] = useState<Request | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function confirm(value: Request) { setError(null); setConfirmed(false); setRequest(value); }
  const dialog = (
    <Dialog open={!!request} onOpenChange={(open) => { if (!open && !busy) setRequest(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{confirmed ? "Confirmed" : request?.title}</DialogTitle>
          <DialogDescription>{request?.description}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {confirmed ? <Button className="h-12" onClick={() => setRequest(null)}><Check /> Done</Button> : (
          <div className="flex justify-end gap-3">
            <Button variant="outline" className="h-12" disabled={busy} onClick={() => setRequest(null)}>Go back</Button>
            <Button variant={request?.destructive ? "destructive" : "default"} className="h-12" disabled={busy} onClick={async () => {
              if (!request) return;
              setBusy(true); setError(null);
              try { await request.run(); setConfirmed(true); }
              catch (cause) { setError(cause instanceof Error ? cause.message : "This action could not be saved. Try again."); }
              finally { setBusy(false); }
            }}>{busy ? "Saving…" : "Confirm"}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
  return { confirm, dialog };
}