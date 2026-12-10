export type CarpetSite = "haram" | "plazas" | "roof";
export interface CarpetPlan {
  id: string; site: CarpetSite; name: string; mimeType: string; size: number;
  revision: string; uploadedAt: number; sourceFormat: string; blob: Blob;
}
export type CarpetOperationAction={type:"hide"|"show"|"delete"|"show-all";elementIds:string[];at:number};
export type CarpetEditSnapshot={hiddenIds:string[];deletedIds:string[];actionLog?:CarpetOperationAction[]};
export interface CarpetSession {
  id: string; planId: string; site: CarpetSite; startedAt: number; updatedAt: number; endedAt?: number;
  hiddenIds: string[]; deletedIds: string[]; elementLabels?: Record<string, string>; actionLog?: CarpetOperationAction[]; history: CarpetEditSnapshot[];
  redo: CarpetEditSnapshot[]; notes: string;
}
export interface CarpetExport {
  id: string; site: CarpetSite | "all"; fileName: string; createdAt: number;
  revision: string; sessionIds: string[]; blob: Blob; kind?: "drawing" | "report";
}
const DB = "mimar-carpet-operations";
const VERSION = 1;
let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, VERSION);
    request.onupgradeneeded = () => {
      const d = request.result;
      if (!d.objectStoreNames.contains("plans")) d.createObjectStore("plans", { keyPath: "id" });
      if (!d.objectStoreNames.contains("sessions")) d.createObjectStore("sessions", { keyPath: "id" });
      if (!d.objectStoreNames.contains("exports")) d.createObjectStore("exports", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { dbPromise = null; reject(request.error); };
  });
  return dbPromise;
}
function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}
async function all<T>(store: string): Promise<T[]> { const d = await db(); return requestResult(d.transaction(store, "readonly").objectStore(store).getAll()); }
async function put(store: string, value: unknown): Promise<void> {
  const d = await db(); await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(store, "readwrite"); tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}
export async function listPlans(): Promise<CarpetPlan[]> { return (await all<CarpetPlan>("plans")).sort((a,b)=>b.uploadedAt-a.uploadedAt); }
export async function listSessions(): Promise<CarpetSession[]> { return (await all<CarpetSession>("sessions")).sort((a,b)=>b.updatedAt-a.updatedAt); }
export async function listExports(): Promise<CarpetExport[]> { return (await all<CarpetExport>("exports")).sort((a,b)=>b.createdAt-a.createdAt); }
export async function savePlan(plan: CarpetPlan): Promise<void> { await put("plans", plan); }
export async function saveSession(session: CarpetSession): Promise<void> { await put("sessions", session); }
export async function saveExport(item: CarpetExport): Promise<void> { await put("exports", item); }
export async function deletePlanAndSessions(planId: string): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(["plans", "sessions"], "readwrite");
    tx.objectStore("plans").delete(planId);
    const sessions = tx.objectStore("sessions");
    const request = sessions.getAll();
    request.onsuccess = () => (request.result as CarpetSession[]).filter(item => item.planId === planId).forEach(item => sessions.delete(item.id));
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}
export async function deleteExport(id: string): Promise<void> {
  const d = await db(); await new Promise<void>((resolve, reject) => {
    const tx = d.transaction("exports", "readwrite"); tx.objectStore("exports").delete(id);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}
export async function startSession(plan: CarpetPlan): Promise<CarpetSession> {
  const session: CarpetSession = { id: crypto.randomUUID(), planId: plan.id, site: plan.site, startedAt: Date.now(), updatedAt: Date.now(), hiddenIds: [], deletedIds: [], actionLog: [], history: [], redo: [], notes: "" };
  await saveSession(session); return session;
}
export const SITE_LABELS: Record<CarpetSite, string> = { haram: "الحرم", plazas: "الساحات", roof: "السطح" };
export function makeId(prefix: string): string { return `${prefix}-${crypto.randomUUID()}`; }
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
