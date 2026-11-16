// In-memory handoff of homepage-selected menu files to /setup (same SPA session only).
let pending: File[] = [];
export const handMenuFiles = (files: File[]) => { pending = files; };
export const takeMenuFiles = () => { const f = pending; pending = []; return f; };
