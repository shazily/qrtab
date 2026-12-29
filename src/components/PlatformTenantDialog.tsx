import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { addTenantOwner, getTenantDetail, saveTenantBranch } from "@/lib/platform-tenant.functions";

type Tenant = { id: string; name: string; is_demo: boolean };
type BranchDraft = { branchId: string | null; name: string; address: string; addTables: number };

export function PlatformTenantDialog({
  tenant,
  status,
  onClose,
}: {
  tenant: Tenant;
  status: string;
  onClose: () => void;
}) {
  const load = useServerFn(getTenantDetail);
  const saveBranch = useServerFn(saveTenantBranch);
  const addOwner = useServerFn(addTenantOwner);
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["tenant", tenant.id],
    queryFn: () => load({ data: { restaurantId: tenant.id } }),
  });
  const [draft, setDraft] = useState<BranchDraft | null>(null);
  const [owner, setOwner] = useState({ email: "", password: "" });
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["tenant", tenant.id] });
    void queryClient.invalidateQueries({ queryKey: ["tenants"] });
  };
  const branch = useMutation({
    mutationFn: (value: BranchDraft) => saveBranch({ data: { ...value, restaurantId: tenant.id } }),
    onSuccess: () => {
      setDraft(null);
      setNotice("Branch saved.");
      refresh();
    },
  });
  const ownerSave = useMutation({
    mutationFn: () => addOwner({ data: { ...owner, restaurantId: tenant.id } }),
    onSuccess: ({ existingAccount }) => {
      setNotice(
        existingAccount
          ? "Owner added. They sign in with their existing password."
          : "Owner account created. Share the password with them privately.",
      );
      setOwner({ email: "", password: "" });
      refresh();
    },
  });

  const failure = detail.error ?? branch.error ?? ownerSave.error;
  const staff = detail.data?.staff ?? [];
  const owners = staff.filter((s) => s.role === "owner");
  const others = staff.filter((s) => s.role !== "owner");

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-2xl">
        <DialogTitle className="pe-5">{tenant.name}</DialogTitle>
        <DialogDescription>
          Table ordering: {status}
          {tenant.is_demo ? " · demo restaurant" : ""}
        </DialogDescription>
        {notice && (
          <p role="status" className="text-sm text-emerald-700">
            {notice}
          </p>
        )}
        {failure && (
          <p role="alert" className="text-sm text-red-600">
            {(failure as Error).message}
          </p>
        )}
        {detail.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

        {detail.data && (
          <div className="space-y-6">
            <section className="space-y-2">
              <h3 className="font-semibold">Owners</h3>
              {owners.length === 0 && <p className="text-sm text-amber-700">No owner yet.</p>}
              {owners.map((s) => (
                <p key={s.id} className="break-all text-sm">
                  {s.email ?? "No email"}{" "}
                  <span className="text-muted-foreground">
                    · {s.verified ? "verified" : "not verified"}
                  </span>
                </p>
              ))}
              {!tenant.is_demo && (
                <form
                  className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setNotice(null);
                    ownerSave.mutate();
                  }}
                >
                  <div className="space-y-1">
                    <Label htmlFor="owner-email">Owner email</Label>
                    <Input
                      id="owner-email"
                      type="email"
                      required
                      value={owner.email}
                      onChange={(e) => setOwner({ ...owner, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="owner-password">Password (new accounts only)</Label>
                    <Input
                      id="owner-password"
                      type="password"
                      autoComplete="new-password"
                      value={owner.password}
                      onChange={(e) => setOwner({ ...owner, password: e.target.value })}
                    />
                  </div>
                  <Button type="submit" variant="outline" disabled={ownerSave.isPending}>
                    Add owner
                  </Button>
                </form>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold">Branches</h3>
              {detail.data.branches.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{b.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.address || "No address"} · {b.tables} tables
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setDraft({
                        branchId: b.id,
                        name: b.name,
                        address: b.address ?? "",
                        addTables: 0,
                      })
                    }
                  >
                    Edit
                  </Button>
                </div>
              ))}
              {!draft && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDraft({ branchId: null, name: "", address: "", addTables: 0 })}
                >
                  Add branch
                </Button>
              )}
              {draft && (
                <form
                  className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setNotice(null);
                    branch.mutate(draft);
                  }}
                >
                  <div className="space-y-1">
                    <Label htmlFor="branch-name">Branch name</Label>
                    <Input
                      id="branch-name"
                      required
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="branch-address">Address</Label>
                    <Input
                      id="branch-address"
                      value={draft.address}
                      onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="branch-tables">Tables to add</Label>
                    <Input
                      id="branch-tables"
                      type="number"
                      min={0}
                      max={50}
                      value={draft.addTables}
                      onChange={(e) => setDraft({ ...draft, addTables: Number(e.target.value) })}
                    />
                  </div>
                  <div className="flex gap-2 sm:col-span-3">
                    <Button type="submit" size="sm" disabled={branch.isPending}>
                      Save branch
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </section>

            <section className="space-y-1">
              <h3 className="font-semibold">Staff</h3>
              {others.length === 0 && (
                <p className="text-sm text-muted-foreground">No other staff.</p>
              )}
              {others.map((s) => (
                <p key={s.id} className="break-all text-sm">
                  {s.email ?? "No email"} <span className="text-muted-foreground">· {s.role}</span>
                </p>
              ))}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
