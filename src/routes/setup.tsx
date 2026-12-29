import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { takeMenuFiles } from "@/lib/pending-menu-files";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Camera, Check, FileUp, Loader2, PencilLine, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimMenuImport, extractMenu } from "@/lib/menu-import.functions";
import { clearScanParts, loadScanParts, saveScanParts } from "@/lib/scan-batch-store";
import { MENU_FILE_ACCEPT, isSupportedMenuFile, MAX_IMPORT_BYTES, MAX_IMPORT_FILES, MAX_REGION_DEPTH, MAX_SCAN_BATCHES, MAX_SCAN_PARTS, canRetryScan, lineEnergy, mergeMenus, planPdfBatches, quietestCut, stopsScanQueue, type ImportedMenu, type ImportedItem, type MenuScanFailure } from "@/lib/menu-import";

export const Route = createFileRoute("/setup")({
  head: () => ({ meta: [
    { title: "Create your restaurant in 30 seconds — TableQR" },
    { name: "description", content: "Upload a photo or PDF of your menu. TableQR's AI builds your digital menu, tables and QR codes instantly." },
    { property: "og:title", content: "Create your restaurant in 30 seconds — TableQR" },
    { property: "og:description", content: "Upload your menu; AI builds your QR ordering restaurant instantly." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SetupPage,
});

/** importId/claimToken are null for a menu typed by hand when scanning is unavailable. */
type Draft = { importId: string | null; claimToken: string | null; menu: ImportedMenu };
const blankDish = (): ImportedItem => ({ name: "", description: null, price: null, variants: [], is_veg: false, is_spicy: false, needs_review: true, review_reason: "price missing" });
const FAILURE_TITLE: Record<MenuScanFailure["kind"], string> = {
  busy: "The free scanner is busy", temporary: "The scan didn't finish", files: "We couldn't read these pages",
  unavailable: "Scanning is unavailable", limit: "Scan limit reached", empty: "We couldn't read these pages", dense: "This page is too detailed",
};
type Payload = { name: string; type: string; data: string; region?: boolean };
type Part = { label: string; payload: Payload; pages: [number, number] | null };
/** One small part of the upload (a photo, a couple of PDF pages, or a region of a dense page) that is scanned and saved on its own.
 *  payload is dropped once a part no longer needs scanning; depth counts how often a page was cut into regions. */
type Batch = { id: string; label: string; payload: Payload | null; pages: [number, number] | null; depth: number; status: "pending" | "reading" | "done" | "empty" | "failed"; failure: MenuScanFailure | null };
type SavedParts = { importId: string | null; partial: boolean; batches: Batch[] };
const SPLIT_NOTE = "A very detailed page was read in smaller pieces. Check the dishes where the pieces join.";
const INTERRUPTED: MenuScanFailure = { kind: "temporary", message: "This part wasn't finished before the page closed.", retryAfterSeconds: null };
const canRetryPart = (b: Batch) => b.status === "failed" && !!b.payload && !!b.failure && canRetryScan(b.failure.kind);
const OFFLINE: MenuScanFailure = { kind: "temporary", message: "We couldn't reach the menu scanner. Check your connection and try again.", retryAfterSeconds: null };
const TOO_LARGE: MenuScanFailure = { kind: "files", message: "This part is too large to scan. Try a smaller PDF or a photo.", retryAfterSeconds: null };
const waitLabel = (s: number) => (s >= 90 ? `${Math.ceil(s / 60)} min` : `${s}s`);
const DRAFT_KEY = "tableqr:menu-draft";

function isPdf(file: File) { return file.type === "application/pdf" || /\.pdf$/i.test(file.name); }
async function decodeImage(file: File): Promise<{ src: CanvasImageSource; w: number; h: number }> {
  try { const b = await createImageBitmap(file); return { src: b, w: b.width, h: b.height }; } catch { /* fall back */ }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("decode")); i.src = url; });
    return { src: img, w: img.naturalWidth, h: img.naturalHeight };
  } catch {
    throw new Error(`Could not read "${file.name}". Please take a clear photo or upload a JPG, PNG or PDF.`);
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function b64(buf: Uint8Array) {
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

function bytesOf(data: string) { const bin = atob(data); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

/** A photo is one part; a PDF is cut into parts of a few pages so a long menu is never one all-or-nothing scan. */
async function toParts(file: File, slots: number): Promise<Part[]> {
  if (!isPdf(file)) return [{ label: file.name, payload: await toPayload(file), pages: null }];
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const { PDFDocument } = await import("pdf-lib");
    const src = await PDFDocument.load(bytes);
    const ranges = planPdfBatches(src.getPageCount(), slots);
    if (ranges.length > 1) {
      const parts: Part[] = [];
      for (const [a, b] of ranges) {
        const out = await PDFDocument.create();
        const pages = await out.copyPages(src, Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
        pages.forEach((p) => out.addPage(p));
        parts.push({ label: `${file.name} · ${a === b ? `page ${a}` : `pages ${a}–${b}`}`, payload: { name: file.name, type: "application/pdf", data: b64(await out.save()) }, pages: [a, b] });
      }
      return parts;
    }
  } catch { /* protected or unusual PDF: scan it whole */ }
  return [{ label: file.name, payload: { name: file.name, type: "application/pdf", data: b64(bytes) }, pages: null }];
}

function blankCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  return { c, ctx };
}
const jpeg = (c: HTMLCanvasElement) => new Promise<string>((ok, bad) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(b64(new Uint8Array(a))), bad) : bad(new Error("encode"))), "image/jpeg", 0.92));

/** Draw a single-page PDF as a picture so it can be cut into regions. */
async function pdfPageCanvas(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const task = pdfjs.getDocument({ data: bytes });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, 3000 / Math.max(base.width, base.height)) });
    const { c, ctx } = blankCanvas(viewport.width, viewport.height);
    await page.render({ canvas: c, canvasContext: ctx, viewport }).promise;
    return c;
  } finally { void task.destroy(); }
}

/** Cut a page picture in two across its longer side, along the emptiest line near the middle so no row is sliced. */
async function cutInTwo(c: HTMLCanvasElement): Promise<{ name: string; data: string }[]> {
  const tall = c.height >= c.width;
  const k = Math.min(1, 600 / Math.max(c.width, c.height));
  const small = blankCanvas(c.width * k, c.height * k);
  small.ctx.drawImage(c, 0, 0, small.c.width, small.c.height);
  const energy = lineEnergy(small.ctx.getImageData(0, 0, small.c.width, small.c.height).data, small.c.width, small.c.height, tall);
  const length = tall ? c.height : c.width;
  const cut = Math.min(length - 1, Math.max(1, Math.round(quietestCut(energy) / k)));
  const boxes: [string, number, number, number, number][] = tall
    ? [["top half", 0, 0, c.width, cut], ["bottom half", 0, cut, c.width, c.height - cut]]
    : [["left half", 0, 0, cut, c.height], ["right half", cut, 0, c.width - cut, c.height]];
  const out: { name: string; data: string }[] = [];
  for (const [name, x, y, w, h] of boxes) {
    const piece = blankCanvas(w, h);
    piece.ctx.drawImage(c, x, y, w, h, 0, 0, w, h);
    out.push({ name, data: await jpeg(piece.c) });
  }
  return out;
}

/** A page too detailed for one scan becomes smaller parts: a multi-page PDF part goes page by page, a single page is cut into regions.
 *  Returns null when it cannot be made smaller (already cut twice, or the upload has reached its part budget). */
async function splitDense(b: Batch, total: number): Promise<Batch[] | null> {
  const p = b.payload;
  if (!p) return null;
  const child = (label: string, payload: Payload, pages: [number, number] | null, depth: number): Batch => ({ id: crypto.randomUUID(), label, payload, pages, depth, status: "pending", failure: null });
  let canvas: HTMLCanvasElement;
  if (p.type === "application/pdf") {
    const bytes = bytesOf(p.data);
    const { PDFDocument } = await import("pdf-lib");
    const src = await PDFDocument.load(bytes);
    const n = src.getPageCount();
    if (n > 1) {
      if (total - 1 + n > MAX_SCAN_PARTS) return null;
      const kids: Batch[] = [];
      for (let i = 0; i < n; i++) {
        const out = await PDFDocument.create();
        const [page] = await out.copyPages(src, [i]);
        if (page) out.addPage(page);
        const no = (b.pages?.[0] ?? 1) + i;
        kids.push(child(`${p.name} · page ${no}`, { name: p.name, type: "application/pdf", data: b64(await out.save()) }, [no, no], b.depth));
      }
      return kids;
    }
    if (b.depth >= MAX_REGION_DEPTH || total + 1 > MAX_SCAN_PARTS) return null;
    canvas = await pdfPageCanvas(bytes);
  } else {
    if (b.depth >= MAX_REGION_DEPTH || total + 1 > MAX_SCAN_PARTS) return null;
    const { src, w, h } = await decodeImage(new File([bytesOf(p.data)], p.name, { type: p.type }));
    const drawn = blankCanvas(w, h);
    drawn.ctx.drawImage(src, 0, 0, w, h);
    if (src instanceof ImageBitmap) src.close();
    canvas = drawn.c;
  }
  return (await cutInTwo(canvas)).map((piece) => child(`${b.label} · ${piece.name}`, { name: p.name, type: "image/jpeg", data: piece.data, region: true }, b.pages, b.depth + 1));
}

async function toPayload(file: File): Promise<Payload> {
  let blob: Blob = file;
  if (!isPdf(file)) {
    const { src, w, h } = await decodeImage(file);
    const scale = Math.min(1, 3000 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error(`Could not process "${file.name}".`);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    if (src instanceof ImageBitmap) src.close();
    blob = await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error(`Could not process "${file.name}".`))), "image/jpeg", 0.92));
  }
  return { name: file.name, type: isPdf(file) ? "application/pdf" : "image/jpeg", data: b64(new Uint8Array(await blob.arrayBuffer())) };
}

type Stage = "menu" | "details" | "account";
const STEPS: { id: Stage; label: string }[] = [{ id: "menu", label: "Your menu" }, { id: "details", label: "Restaurant" }, { id: "account", label: "Go live" }];
const SUGGESTED = ["Café", "Levantine", "Indian", "Italian", "Grill", "Fast casual", "Bakery", "Fine dining"];

function SetupPage() {
  const extract = useServerFn(extractMenu);
  const claim = useServerFn(claimMenuImport);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"" | "reading" | "creating">("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [stage, setStage] = useState<Stage>("menu");
  const [name, setName] = useState("");
  const [cuisine, setCuisine] = useState<string[]>([]);
  const [customCuisine, setCustomCuisine] = useState("");
  const [tables, setTables] = useState(10);
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [previews, setPreviews] = useState<{ name: string; url: string }[]>([]);
  const [failure, setFailure] = useState<MenuScanFailure | null>(null);
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [batches, setBatches] = useState<Batch[]>([]);
  // True when the menu on screen was built from the current parts, so retried parts are added to it.
  const [partial, setPartial] = useState(false);
  // Saved failed parts are loaded before anything is written back, so a reload never wipes them.
  const [restored, setRestored] = useState(false);

  const adopt = (d: Draft) => { setDraft(d); setName(d.menu.restaurant_name ?? ""); setCuisine(d.menu.cuisine ?? []); setStage("menu"); };

  useEffect(() => {
    const handed = takeMenuFiles();
    if (handed.length) {
      // New upload wins: never flash an older saved menu over it.
      localStorage.removeItem(DRAFT_KEY);
      setFiles(handed); setRestored(true); void read(handed);
    } else {
      let savedDraft: Draft | null = null;
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) try { savedDraft = JSON.parse(saved) as Draft; adopt(savedDraft); } catch { /* ignore */ }
      // Parts that failed before the reload come back with their page data, so they can still be retried.
      void loadScanParts<SavedParts>().then((s) => {
        if (!s || !Array.isArray(s.batches) || s.importId !== (savedDraft?.importId ?? null)) return;
        const parts = s.batches.map((b): Batch => (b.status === "pending" || b.status === "reading" ? { ...b, status: "failed", failure: INTERRUPTED } : b));
        if (!parts.some(canRetryPart)) return;
        setBatches(parts); setPartial(!!savedDraft && s.partial);
        if (!savedDraft) setFailure(overallFailure(parts));
      }).finally(() => setRestored(true));
    }
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);
  useEffect(() => { if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }, [draft]);
  const draftImportId = draft?.importId ?? null;
  useEffect(() => {
    if (!restored || busy === "reading") return;
    if (!batches.some(canRetryPart)) { void clearScanParts(); return; }
    // Only parts that can still be retried keep their page data.
    const saved: SavedParts = { importId: draftImportId, partial, batches: batches.map((b) => (canRetryPart(b) ? b : { ...b, payload: null })) };
    void saveScanParts(saved);
  }, [batches, partial, busy, draftImportId, restored]);
  useEffect(() => {
    const photos = files.filter((f) => !isPdf(f)).map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
    setPreviews(photos);
    return () => photos.forEach((p) => URL.revokeObjectURL(p.url));
  }, [files]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [stage]);
  useEffect(() => {
    if (!retryAt) return;
    setNow(Date.now());
    const t = setInterval(() => { const n = Date.now(); setNow(n); if (n >= retryAt) { setRetryAt(null); clearInterval(t); } }, 1000);
    return () => clearInterval(t);
  }, [retryAt]);
  const waitSecs = retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;

  const addFiles = (list: FileList | null) => {
    const all = Array.from(list ?? []);
    const ok = all.filter(isSupportedMenuFile);
    if (all.length && !ok.length) { setError("Please choose a menu photo (JPG, PNG, WebP, HEIC) or a PDF."); return; }
    if (!ok.length) return;
    setError(""); setFailure(null); setRetryAt(null); setBatches([]); setPartial(false);
    if (draft) {
      const next = ok.slice(0, MAX_IMPORT_FILES);
      setFiles(next); void read(next); return;
    }
    setFiles((p) => [...p, ...ok].slice(0, MAX_IMPORT_FILES));
  };

  const fail = (f: MenuScanFailure) => { setFailure(f); setRetryAt(f.retryAfterSeconds ? Date.now() + f.retryAfterSeconds * 1000 : null); };

  async function read(list: File[] = files) {
    if (!list.length) return;
    // Keep the menu being reviewed: a failed rescan must never wipe earlier work.
    const previous = draft;
    setError(""); setFailure(null); setRetryAt(null); setDraft(null); setBatches([]); setPartial(false); setStage("menu"); setBusy("reading");
    const restore = () => { if (previous) adopt(previous); };
    const planned: Batch[] = [];
    try {
      for (const [i, file] of list.entries()) {
        const slots = Math.max(1, MAX_SCAN_BATCHES - planned.length - (list.length - i - 1));
        for (const part of await toParts(file, slots)) {
          const tooLarge = part.payload.data.length * 0.75 > MAX_IMPORT_BYTES;
          planned.push({ ...part, id: crypto.randomUUID(), depth: 0, status: tooLarge ? "failed" : "pending", failure: tooLarge ? TOO_LARGE : null });
        }
      }
    } catch (e) {
      fail({ kind: "files", message: e instanceof Error ? e.message : "These files couldn't be read.", retryAfterSeconds: null });
      restore(); setBusy(""); return;
    }
    try {
      const { work, read: done, split } = await runBatches(planned, planned.filter((b) => b.status === "pending").map((b) => b.id));
      const first = done[0];
      if (first) {
        localStorage.removeItem(DRAFT_KEY);
        adopt({ importId: first.importId, claimToken: first.claimToken, menu: withSplitNote(mergeMenus(done.map((d) => d.menu)), split) });
        setPartial(true); waitFor(work);
      } else { fail(overallFailure(work)); restore(); }
    } finally { setBusy(""); }
  }

  const withSplitNote = (menu: ImportedMenu, split: boolean): ImportedMenu =>
    split && !menu.warnings.includes(SPLIT_NOTE) ? { ...menu, warnings: [SPLIT_NOTE, ...menu.warnings].slice(0, 10) } : menu;

  /** Scan the given parts two at a time; every part keeps its own result, so one failure never discards the others.
   *  A part that is too detailed for one scan is replaced in place by smaller parts, which are scanned next. */
  async function runBatches(all: Batch[], ids: string[]) {
    const work = all.map((b) => ({ ...b }));
    const queue = work.filter((b) => ids.includes(b.id));
    const results = new Map<string, { importId: string; claimToken: string; menu: ImportedMenu }>();
    let stop: MenuScanFailure | null = null;
    let split = false;
    let active = 0;
    const publish = () => setBatches(work.map((b) => ({ ...b })));
    const worker = async () => {
      for (;;) {
        const b = queue.shift();
        // Another worker may be cutting a dense page into parts: wait for them instead of leaving.
        if (!b) { if (!active) return; await new Promise((r) => setTimeout(r, 200)); continue; }
        if (stop || !b.payload) { b.status = "failed"; b.failure = stop ?? b.failure ?? OFFLINE; continue; }
        const payload = b.payload;
        active++;
        try {
          b.status = "reading"; publish();
          type Res = Awaited<ReturnType<typeof extract>> | { ok: false; failure: MenuScanFailure };
          const scan = async (): Promise<Res> => { try { return await extract({ data: { files: [payload] } }); } catch { return { ok: false, failure: OFFLINE }; } };
          let res = await scan();
          // A brief scanner hiccup usually clears within seconds: try this part once more before reporting it.
          if (!res.ok && res.failure.kind === "temporary") { await new Promise((r) => setTimeout(r, 2500)); res = await scan(); }
          if (res.ok) { b.status = "done"; b.failure = null; results.set(b.id, { importId: res.importId, claimToken: res.claimToken, menu: res.menu }); }
          else if (res.failure.kind === "empty") { b.status = "empty"; b.failure = res.failure; }
          else if (res.failure.kind === "dense") {
            const kids = await splitDense(b, work.length).catch(() => null);
            if (kids && kids.length > 1) { work.splice(work.indexOf(b), 1, ...kids); queue.unshift(...kids); split = true; }
            else { b.status = "failed"; b.failure = { ...res.failure, kind: "files" }; }
          }
          else { b.status = "failed"; b.failure = res.failure; if (stopsScanQueue(res.failure.kind)) stop = res.failure; }
        } finally { active--; }
        publish();
      }
    };
    publish();
    await Promise.all([worker(), worker()]);
    publish();
    return { work, read: work.flatMap((b) => results.get(b.id) ?? []), split };
  }

  const overallFailure = (work: Batch[]): MenuScanFailure =>
    work.find((b) => b.status === "failed")?.failure ?? work.find((b) => b.failure)?.failure
      ?? { kind: "empty", message: "No dishes could be read. Try clearer, straight-on photos.", retryAfterSeconds: null };
  const waitFor = (work: Batch[]) => {
    const secs = Math.max(0, ...work.filter((b) => b.status === "failed").map((b) => b.failure?.retryAfterSeconds ?? 0));
    setRetryAt(secs ? Date.now() + secs * 1000 : null);
  };

  /** Re-scan only the parts that failed; parts already read are untouched and edits to the menu are kept. */
  async function retryFailed() {
    const ids = batches.filter(canRetryPart).map((b) => b.id);
    if (!ids.length || busy) return;
    setError(""); setRetryAt(null); setBusy("reading");
    try {
      const { work, read: done, split } = await runBatches(batches, ids);
      const first = done[0];
      // Join the retried parts to each other first, so heading-less rows never land in an unrelated category of the edited menu.
      const added = done.length ? [withSplitNote(mergeMenus(done.map((d) => d.menu)), split)] : [];
      if (first && partial) { setDraft((d) => (d ? { ...d, menu: mergeMenus([d.menu, ...added]) } : d)); waitFor(work); }
      else if (first) {
        localStorage.removeItem(DRAFT_KEY); setFailure(null);
        adopt({ importId: first.importId, claimToken: first.claimToken, menu: mergeMenus(added) });
        setPartial(true); waitFor(work);
      } else if (partial) waitFor(work);
      else fail(overallFailure(work));
    } finally { setBusy(""); }
  }

  const startManual = () => {
    setFailure(null); setRetryAt(null); setError(""); setFiles([]); setBatches([]); setPartial(false);
    adopt({ importId: null, claimToken: null, menu: { restaurant_name: null, cuisine: [], currency: "AED", warnings: [], categories: [{ name: "Menu", items: [blankDish()] }] } });
  };

  const edit = (fn: (m: ImportedMenu) => void) => setDraft((d) => { if (!d) return d; const m = structuredClone(d.menu); fn(m); return { ...d, menu: m }; });

  async function create() {
    if (!draft) return;
    setError(""); setNotice(""); setBusy("creating");
    try {
      if (!signedIn) {
        const up = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/setup` } });
        if (up.error && /registered|exists/i.test(up.error.message)) {
          const si = await supabase.auth.signInWithPassword({ email, password });
          if (si.error) throw si.error;
        } else if (up.error) throw up.error;
        else if (!up.data.session) { setNotice("Check your email to confirm your account, then come back here — your menu is saved."); return; }
        setSignedIn(true);
      }
      const res = await claim({ data: { importId: draft.importId, claimToken: draft.claimToken, restaurantName: name, menu: draft.menu, cuisine, tableCount: tables } });
      localStorage.removeItem(DRAFT_KEY); void clearScanParts();
      navigate({ to: "/admin/$restaurantId/setup", params: { restaurantId: res.restaurantId } });
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(""); }
  }

  const dishes = draft?.menu.categories.reduce((n, c) => n + c.items.filter((i) => i.name.trim()).length, 0) ?? 0;
  const manual = !!draft && !draft.importId;
  const failedParts = batches.filter((b) => b.status === "failed");
  const retryable = failedParts.filter(canRetryPart).length;
  const settled = batches.filter((b) => b.status !== "pending" && b.status !== "reading").length;
  const retrying = busy === "reading" && settled < batches.length;
  const partialCard = partial && draft && (failedParts.length > 0 || retrying) && (
    <section role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
      <p className="flex items-center gap-2 font-semibold">{retrying ? <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none text-primary" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />}{retrying ? "Reading the missing parts…" : `${failedParts.length} of ${batches.length} parts weren't read`}</p>
      <p className="mt-1 text-sm text-muted-foreground">Everything that was read is saved below. No paid scan was used.</p>
      <ul className="mt-2 space-y-1 text-sm">
        {failedParts.map((b) => <li key={b.id} className="min-w-0 break-words"><span className="font-medium">{b.label}</span><span className="text-muted-foreground"> — {b.failure?.message}</span></li>)}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {retryable > 0 && <Button onClick={() => void retryFailed()} disabled={waitSecs > 0 || !!busy}>
          {busy === "reading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" /> : <RotateCcw className="mr-2 h-4 w-4" />}
          {busy === "reading" ? "Reading…" : waitSecs > 0 ? `Retry in ${waitLabel(waitSecs)}` : `Retry ${retryable === 1 ? "failed part" : `${retryable} failed parts`}`}</Button>}
        <Button variant="ghost" disabled={!!busy} onClick={() => { setBatches([]); setRetryAt(null); }}>Continue without {failedParts.length === 1 ? "it" : "them"}</Button>
      </div>
    </section>
  );
  const failureCard = failure && (
    <section role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
      <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />{FAILURE_TITLE[failure.kind]}</p>
      <p className="mt-1 text-sm text-muted-foreground">{failure.message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canRetryScan(failure.kind) && retryable > 0 && <Button onClick={() => void retryFailed()} disabled={waitSecs > 0 || !!busy}>
          {busy === "reading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" /> : <RotateCcw className="mr-2 h-4 w-4" />}{busy === "reading" ? "Reading…" : waitSecs > 0 ? `Try again in ${waitLabel(waitSecs)}` : "Try again"}</Button>}
        {(failure.kind === "files" || failure.kind === "empty") && <>
          <Button onClick={() => camera.current?.click()}><Camera className="mr-2 h-4 w-4" /> Retake photo</Button>
          <Button variant="outline" onClick={() => input.current?.click()}><FileUp className="mr-2 h-4 w-4" /> Choose other files</Button>
        </>}
        {!draft && <Button variant="outline" onClick={startManual}><PencilLine className="mr-2 h-4 w-4" /> Type menu instead</Button>}
        {draft && <Button variant="ghost" onClick={() => { setFailure(null); setRetryAt(null); }}>Keep current menu</Button>}
      </div>
    </section>
  );
  const flagged = draft?.menu.categories.reduce((n, c) => n + c.items.filter((i) => i.needs_review).length, 0) ?? 0;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "your-restaurant";
  const toggleCuisine = (c: string) => setCuisine((p) => p.includes(c) ? p.filter((x) => x !== c) : [...p, c].slice(0, 5));
  const stageIdx = STEPS.findIndex((s) => s.id === stage);

  return (
    <PublicShell>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-4 sm:py-6">
        <input ref={input} aria-label="Upload menu files" type="file" multiple accept={MENU_FILE_ACCEPT} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <input ref={camera} aria-label="Capture menu photo" type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        {!draft && busy === "reading" ? (
          <section className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center" aria-live="polite">
            <Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none text-primary" />
            <h1 className="font-serif text-2xl font-semibold">Reading your menu…</h1>
            <p className="text-sm text-muted-foreground">{batches.length > 1 ? `${settled} of ${batches.length} parts read` : `${files.length} file${files.length === 1 ? "" : "s"}`}</p>
            <div className="flex flex-wrap justify-center gap-2">{previews.map((p) => <img key={p.url} src={p.url} alt={p.name} className="h-28 w-20 rounded border border-border object-contain" />)}</div>
          </section>
        ) : !draft ? (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="h-4 w-4" /> AI menu setup</p>
            <h1 className="mt-2 font-serif text-2xl font-semibold">Scan your menu</h1>
            <section className="mt-4 rounded-lg border-2 border-dashed border-border bg-card p-4 text-center"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
              <div className="flex flex-wrap justify-center gap-3">
                <Button size="lg" onClick={() => camera.current?.click()}><Camera className="mr-2 h-5 w-5" /> Take photo</Button>
                <Button size="lg" variant="outline" onClick={() => input.current?.click()}><FileUp className="mr-2 h-5 w-5" /> Photos / PDF</Button>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Up to {MAX_IMPORT_FILES} pages · JPG, PNG, WebP or PDF</p>
              {files.length > 0 && (
                <ul className="mx-auto mt-5 max-w-md space-y-2 text-left">
                  {files.map((f, i) => (
                    <li key={i} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                      <span className="truncate">{f.name}</span>
                      <Button variant="ghost" size="icon" aria-label="Remove file" onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button>
                    </li>
                  ))}
                </ul>
              )}
              {files.length > 0 && !failure && <Button size="lg" className="mt-5" onClick={() => void read()}><Sparkles className="mr-2 h-5 w-5" /> Build my menu</Button>}
            </section>
            {failureCard}
            {!failure && <p className="mt-3 text-center text-sm text-muted-foreground">No photo handy? <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={startManual}>Type your menu instead</button></p>}
          </>
        ) : (
          <>
            <ol className="mb-4 flex items-center gap-2 text-xs">
              {STEPS.map((s, i) => (
                <li key={s.id} className="flex flex-1 items-center gap-2">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i < stageIdx ? "bg-primary text-primary-foreground" : i === stageIdx ? "bg-primary/15 text-primary ring-2 ring-primary" : "bg-muted text-muted-foreground"}`}>
                    {i < stageIdx ? <Check className="h-4 w-4" /> : i + 1}</span>
                  <span className={i === stageIdx ? "font-semibold" : "text-muted-foreground"}>{s.label}</span>
                  {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
                </li>
              ))}
            </ol>

            {stage === "menu" && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h1 className="font-serif text-2xl font-semibold">{manual ? "Add your menu" : "Review menu"}</h1>
                    <p className="text-xs text-muted-foreground">{manual ? "Type dishes and prices, or skip and add them later." : `${dishes} dishes · ${draft.menu.categories.length} categories · ${draft.menu.currency}`}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="outline" size="icon" title="Scan another menu" aria-label="Scan another menu" onClick={() => camera.current?.click()}><Camera className="h-4 w-4" /></Button>
                    <Button variant="outline" size="icon" title="Upload another menu" aria-label="Upload another menu" onClick={() => input.current?.click()}><FileUp className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" title="Start over" aria-label="Start over" onClick={() => { localStorage.removeItem(DRAFT_KEY); setDraft(null); setFiles([]); setBatches([]); setPartial(false); }}><RotateCcw className="h-4 w-4" /></Button>
                  </div>
                </div>
                {failureCard}
                {partialCard}
                {!manual && (draft.menu.warnings.length > 0 || flagged > 0) && <details className="text-xs text-muted-foreground">
                  <summary className="flex cursor-pointer items-center gap-1 py-1"><AlertTriangle className="h-3.5 w-3.5 text-destructive" />{flagged > 0 ? `${flagged} dishes to check` : `${draft.menu.warnings.length} scan notes`}</summary>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{draft.menu.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </details>}
                {previews.length > 0 && <details className="text-xs text-muted-foreground"><summary className="cursor-pointer py-1">Source photos ({previews.length})</summary><div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">{previews.map((p) => <img key={p.url} src={p.url} alt={p.name} className="max-h-[70vh] w-full rounded border border-border object-contain" />)}</div></details>}
                {draft.menu.categories.map((c, ci) => (
                  <div key={ci} className="border-t border-border py-3">
                    <div className="mb-3 flex items-center gap-2">
                      <Input aria-label="Category name" placeholder="Category name" className="font-serif text-lg font-semibold" value={c.name} onChange={(e) => edit((m) => { const cat = m.categories[ci]; if (cat) cat.name = e.target.value; })} />
                      <Button variant="ghost" size="icon" aria-label="Remove category" onClick={() => edit((m) => { m.categories.splice(ci, 1); })}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button>
                    </div>
                    <div className="space-y-2">
                      {c.items.map((it, ii) => (
                        <div key={ii} className={`grid grid-cols-[minmax(0,1fr)_4.5rem_2.25rem] items-center gap-1 rounded-lg p-1 sm:grid-cols-[minmax(0,1fr)_6rem_2.25rem] ${it.needs_review ? "bg-destructive/10" : ""}`}>
                          <div className="min-w-0">
                            <Input aria-label="Dish name" placeholder="Dish name" value={it.name} onChange={(e) => edit((m) => { const item = m.categories[ci]?.items[ii]; if (item) item.name = e.target.value; })} />
                            {(it.variants.length > 0 || (it.review_reason && !(manual && it.price == null))) && <p className="mt-1 px-1 text-xs text-muted-foreground">
                              {it.variants.map((v) => `${v.name} ${v.price ?? "?"}`).join(" · ")}{it.review_reason && <span className="text-destructive"> {it.review_reason}</span>}</p>}
                          </div>
                          <Input inputMode="decimal" aria-label="Price" value={it.price ?? ""} placeholder="Price"
                            onChange={(e) => edit((m) => { const n = Number(e.target.value); const x = m.categories[ci]?.items[ii]; if (!x) return; x.price = e.target.value && Number.isFinite(n) ? n : null; x.needs_review = x.price == null; x.review_reason = x.price == null ? "price missing" : null; })} />
                          <Button variant="ghost" size="icon" aria-label="Remove dish" onClick={() => edit((m) => { m.categories[ci]?.items.splice(ii, 1); })}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button>
                        </div>
                      ))}
                      <Button variant="ghost" size="sm" onClick={() => edit((m) => { m.categories[ci]?.items.push(manual ? blankDish() : { ...blankDish(), name: "New dish" }); })}><Plus className="mr-1 h-4 w-4" /> Add dish</Button>
                    </div>
                  </div>
                ))}
                <Button variant="outline" onClick={() => edit((m) => { m.categories.push({ name: "New category", items: [] }); })}><Plus className="mr-1 h-4 w-4" /> Add category</Button>
                <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-border bg-background py-2">
                  <Button className="w-full gap-2 sm:w-auto" disabled={!dishes} onClick={() => setStage("details")}>Confirm menu <ArrowRight className="h-4 w-4" /></Button>
                  {manual && <Button variant="ghost" className="w-full sm:w-auto" onClick={() => setStage("details")}>Skip, add dishes later</Button>}
                </div>
              </section>
            )}

            {stage === "details" && (
              <section className="space-y-6">
                <h1 className="font-serif text-3xl font-semibold">Tell us about your restaurant</h1>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-5">
                  <label htmlFor="rname" className="font-semibold">Restaurant name</label>
                  <Input id="rname" placeholder="e.g. Zaatar House" value={name} onChange={(e) => setName(e.target.value)} />
                  <p className="text-sm text-muted-foreground">Your menu link: …/r/<b>{slug}</b></p>
                </div>
                <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
                  <p className="font-semibold">Cuisine</p>
                  <div className="flex flex-wrap gap-2">
                    {[...new Set([...cuisine, ...SUGGESTED])].map((c) => (
                      <button key={c} onClick={() => toggleCuisine(c)} aria-pressed={cuisine.includes(c)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm ${cuisine.includes(c) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}>
                        {cuisine.includes(c) && <Check className="h-3.5 w-3.5" />}{c}</button>
                    ))}
                  </div>
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = customCuisine.trim(); if (v && !cuisine.includes(v)) toggleCuisine(v); setCustomCuisine(""); }}>
                    <Input placeholder="Add your own" value={customCuisine} onChange={(e) => setCustomCuisine(e.target.value)} />
                    <Button type="submit" variant="outline">Add</Button>
                  </form>
                  {cuisine.length > 0 && <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">Selected: {cuisine.map((c) => <span key={c} className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5">{c}<button aria-label={`Remove ${c}`} onClick={() => toggleCuisine(c)}><X className="h-3 w-3" /></button></span>)}</p>}
                </div>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-5">
                  <label htmlFor="tables" className="font-semibold">How many tables? <span className="text-primary">{tables}</span></label>
                  <input id="tables" type="range" min={1} max={20} value={tables} onChange={(e) => setTables(Number(e.target.value))} className="w-full accent-primary" />
                  <p className="text-sm text-muted-foreground">We'll create a QR code for each table. You can add more later. Prices in {draft.menu.currency} with 5% UAE VAT.</p>
                </div>
                <div className="flex justify-between gap-3">
                  <Button variant="ghost" onClick={() => setStage("menu")}><ArrowLeft className="mr-1 h-4 w-4" /> Back to menu</Button>
                  <Button size="lg" disabled={!name.trim()} onClick={() => setStage("account")}>Next: go live →</Button>
                </div>
              </section>
            )}

            {stage === "account" && (
              <section className="mx-auto max-w-lg space-y-6">
                <div className="rounded-2xl bg-primary/10 p-5">
                  <p className="text-sm font-semibold text-primary">Ready to launch</p>
                  <p className="mt-1 text-lg"><b>{name}</b> {dishes ? <>with <b>{dishes}</b> dishes in <b>{draft.menu.categories.filter((c) => c.items.some((i) => i.name.trim())).length}</b> categories</> : <>with your menu to add later</>} and <b>{tables}</b> table QR codes.</p>
                </div>
                <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
                  <h1 className="font-serif text-2xl font-semibold">{signedIn ? "Launch your restaurant" : "Create your account to save it"}</h1>
                  {!signedIn && <>
                    <Input type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Input type="password" autoComplete="new-password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
                    <p className="text-xs text-muted-foreground">Already have an account? Enter your details and we'll sign you in.</p>
                  </>}
                  <Button size="lg" className="w-full" disabled={!!busy || !name.trim() || (!signedIn && (!email.includes("@") || password.length < 8))} onClick={create}>
                    {busy === "creating" ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Creating your restaurant…</> : "Launch restaurant"}
                  </Button>
                  {notice && <p className="text-sm font-medium text-primary">{notice}</p>}
                </div>
                <Button variant="ghost" onClick={() => setStage("details")}><ArrowLeft className="mr-1 h-4 w-4" /> Back</Button>
              </section>
            )}
          </>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
      </main>
    </PublicShell>
  );
}
