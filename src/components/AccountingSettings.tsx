import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getBillingSetup, saveBillingSetup, savePromo } from "@/lib/billing.functions";
import { defaultBilling, type BillingSettings } from "@/lib/billing";

export function AccountingSettings({restaurantId}:{restaurantId:string}) {
  const load=useServerFn(getBillingSetup); const save=useServerFn(saveBillingSetup); const promoSave=useServerFn(savePromo); const qc=useQueryClient();
  const query=useQuery({queryKey:["billing-setup",restaurantId],queryFn:()=>load({data:{restaurantId}})});
  const [settings,setSettings]=useState<BillingSettings|null>(null); const [code,setCode]=useState(""); const [kind,setKind]=useState<"percent"|"fixed">("percent"); const [value,setValue]=useState(10); const [message,setMessage]=useState("");
  const current=settings ?? query.data?.settings ?? defaultBilling;
  const mutation=useMutation({mutationFn:()=>save({data:{restaurantId,settings:current}}),onSuccess:()=>{setMessage("Accounting settings saved");void qc.invalidateQueries({queryKey:["billing-setup",restaurantId]});},onError:(e:Error)=>setMessage(e.message)});
  const promoMutation=useMutation({mutationFn:(active:boolean)=>promoSave({data:{restaurantId,code,kind,value,active}}),onSuccess:()=>{setMessage("Promo code saved");setCode("");void qc.invalidateQueries({queryKey:["billing-setup",restaurantId]});},onError:(e:Error)=>setMessage(e.message)});
  const set=(key:keyof BillingSettings,v:string|number)=>setSettings({...current,[key]:v});
  if(query.isPending) return <p>Loading accounting…</p>;
  if(query.error) return <p role="alert">{query.error.message}</p>;
  return <div className="max-w-2xl space-y-8">
    <form onSubmit={e=>{e.preventDefault();mutation.mutate();}} className="space-y-4">
      <h2 className="text-xl font-semibold">Accounting & bill charges</h2>
      <label className="block text-sm">Country<select className="mt-1 h-11 w-full rounded-md border border-input bg-background px-3" value={current.country} onChange={e=>setSettings({...current,country:e.target.value as "AE"|"OTHER",tax_rate:e.target.value==="AE"?5:current.tax_rate})}><option value="AE">United Arab Emirates</option><option value="OTHER">Other</option></select></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Tax label<Input value={current.tax_label} onChange={e=>set("tax_label",e.target.value)} /></label><label className="text-sm">{current.country==="AE"?"UAE VAT (%)":"Tax (%)"}<Input type="number" min={0} max={100} step="0.01" disabled={current.country==="AE"} value={current.tax_rate} onChange={e=>set("tax_rate",Number(e.target.value))} /></label><label className="text-sm">Service charge (%)<Input type="number" min={0} max={100} step="0.01" value={current.service_rate} onChange={e=>set("service_rate",Number(e.target.value))} /></label><label className="text-sm">Delivery charge (AED)<Input type="number" min={0} step="0.01" value={current.delivery_charge} onChange={e=>set("delivery_charge",Number(e.target.value))} /></label></div>
      <Button type="submit" disabled={mutation.isPending}>Save accounting</Button>
    </form>
    <section className="space-y-4 border-t border-border pt-6"><h2 className="text-xl font-semibold">Promo codes</h2>
      <form onSubmit={e=>{e.preventDefault();promoMutation.mutate(true);}} className="flex flex-wrap items-end gap-3"><label className="min-w-40 flex-1 text-sm">Code<Input required value={code} onChange={e=>setCode(e.target.value)} /></label><label className="text-sm">Discount<select className="mt-1 h-10 rounded-md border border-input bg-background px-3" value={kind} onChange={e=>setKind(e.target.value as "percent"|"fixed")}><option value="percent">Percentage</option><option value="fixed">Fixed AED</option></select></label><label className="w-24 text-sm">Value<Input type="number" required min="0.01" step="0.01" max={kind==="percent"?100:10000} value={value} onChange={e=>setValue(Number(e.target.value))} /></label><Button type="submit" disabled={promoMutation.isPending}>Save code</Button></form>
      {query.data?.promos.map(p=><div key={p.id} className="flex items-center justify-between gap-3 border-b border-border py-3"><span><strong>{p.code}</strong> · {p.value}{p.kind==="percent"?"%":" AED"} · {p.active?"Active":"Inactive"}</span><Button variant="outline" disabled={promoMutation.isPending} onClick={async()=>{try{await promoSave({data:{restaurantId,code:p.code,kind:p.kind as "percent"|"fixed",value:Number(p.value),active:!p.active}});void qc.invalidateQueries({queryKey:["billing-setup",restaurantId]});}catch(e){setMessage((e as Error).message);}}}>{p.active?"Disable":"Enable"}</Button></div>)}
    </section>{message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}