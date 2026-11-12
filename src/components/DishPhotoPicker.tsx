import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search, Upload, Loader2 } from "lucide-react";
import { searchDishPhotos, uploadDishPhoto, type WebPhoto } from "@/lib/menu-images.functions";

export function DishPhotoPicker({ restaurantId, dishName, onPick }: { restaurantId: string; dishName: string; onPick: (url: string) => void }) {
  const search = useServerFn(searchDishPhotos);
  const upload = useServerFn(uploadDishPhoto);
  const [query, setQuery] = useState(dishName);
  const [photos, setPhotos] = useState<WebPhoto[] | null>(null);
  const [busy, setBusy] = useState<"search" | "upload" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function runSearch() {
    setBusy("search"); setMsg(null);
    try {
      const r = await search({ data: { restaurantId, query } });
      setPhotos(r.photos);
      setMsg(r.error ?? (r.photos.length ? null : "No photos found — try a simpler name"));
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setMsg("Photo must be under 5 MB"); return; }
    setBusy("upload"); setMsg(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const r = await upload({ data: { restaurantId, contentType: file.type, base64: btoa(bin) } });
      onPick(r.url); setMsg("Uploaded — tap Save details to keep it");
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-2 rounded-lg border border-border p-2">
      <div className="flex flex-wrap gap-2">
        <input className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-sm" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Photo search" />
        <button type="button" onClick={runSearch} disabled={busy !== null} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {busy === "search" ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Find photos
        </button>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm font-medium">
          {busy === "upload" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Upload
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
      {photos && photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <button type="button" key={p.url} onClick={() => { onPick(p.url); setMsg("Selected — tap Save details to keep it"); }} className="group text-left" title={`Photo: ${p.credit}`}>
              <img src={p.thumb} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover ring-primary group-hover:ring-2" />
              <span className="line-clamp-1 text-[10px] text-muted-foreground">{p.credit}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
