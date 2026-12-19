import fs from 'fs';
import path from 'path';
import { Geniffy, GeniffyError, type Memory } from 'geniffy';

export interface RecallResult {
  spaceId: string;
  briefing: string;
  mode: 'geniffy' | 'local-fallback';
}

export interface RememberResult {
  spaceId: string;
  sourceId: string;
  status: string;
  mode: 'geniffy' | 'local-fallback';
}

export interface CorrectResult {
  spaceId: string;
  corrected: boolean;
  memoryId: number | null;
  sourceId: string | null;
  mode: 'geniffy' | 'local-fallback';
}

export interface MemoryItemView {
  id: number;
  text: string;
  kind: string;
  sourceTitle: string;
  date: string;
}

export interface ContextViewResult {
  spaceId: string;
  contextText: string;
  memories: MemoryItemView[];
  mode: 'geniffy' | 'local-fallback';
}

interface FallbackEntry {
  id: number;
  sourceId: string;
  text: string;
  kind: string;
  sourceTitle: string;
  date: string;
  superseded?: boolean;
}

interface FallbackStore {
  nextId: number;
  spaces: Record<string, FallbackEntry[]>;
}

const FALLBACK_FILE = path.resolve(process.cwd(), 'data', 'memory-fallback.json');

let geniffyClient: Geniffy | null = null;

function sanitizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '') || 'default';
}

export function isGeniffyConfigured(): boolean {
  const key = process.env.GENIFFY_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GENIFFY_API_KEY');
}

function getClient(): Geniffy {
  if (!geniffyClient) {
    geniffyClient = new Geniffy({
      apiKey: process.env.GENIFFY_API_KEY,
    });
  }
  return geniffyClient;
}

function logGeniffyError(operation: string, err: unknown): void {
  if (err instanceof GeniffyError) {
    console.error(
      `[Geniffy] ${operation} failed | status=${err.status ?? 'unknown'} | code=${err.code ?? 'unknown'} | requestId=${err.requestId ?? 'none'} | message=${err.message}`
    );
  } else {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Geniffy] ${operation} failed | message=${message}`);
  }
}

function readFallbackStore(): FallbackStore {
  try {
    if (fs.existsSync(FALLBACK_FILE)) {
      const raw = fs.readFileSync(FALLBACK_FILE, 'utf8');
      const parsed = JSON.parse(raw) as FallbackStore;
      if (parsed && typeof parsed.spaces === 'object') {
        return parsed;
      }
    }
  } catch {
    // Fall through to clean store
  }
  return { nextId: 1, spaces: {} };
}

function writeFallbackStore(store: FallbackStore): void {
  const dir = path.dirname(FALLBACK_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(FALLBACK_FILE, JSON.stringify(store, null, 2), 'utf8');
}

/**
 * Maps logical `shop_id:customer_id` isolation to a Geniffy-valid space name.
 * Per Geniffy SDK docs, `space` accepts up to 128 chars of [a-zA-Z0-9._-@+]
 * (colons are rejected), so we encode the boundary as `shop_<shop>_cust_<id>`.
 */
export function space_for(shopId: string, customerId: string): string {
  const s = sanitizeSegment(shopId);
  const c = sanitizeSegment(customerId);
  return `shop_${s}_cust_${c}`.slice(0, 128);
}

export async function recall(
  shopId: string,
  customerId: string,
  cue: string
): Promise<RecallResult> {
  const spaceId = space_for(shopId, customerId);

  if (!isGeniffyConfigured()) {
    const store = readFallbackStore();
    const active = (store.spaces[spaceId] ?? []).filter((e) => !e.superseded);
    const briefing =
      active.length === 0
        ? 'No memories recorded for this customer yet.'
        : active.map((m) => `- [${m.date}] ${m.text}`).join('\n');
    return { spaceId, briefing, mode: 'local-fallback' };
  }

  try {
    const client = getClient();
    const mem = client.space(spaceId);
    const briefing = await mem.briefing({ cue, budgetChars: 2400 });
    return {
      spaceId,
      briefing: briefing || 'No memories recorded for this customer yet.',
      mode: 'geniffy',
    };
  } catch (err) {
    logGeniffyError(`recall(${spaceId})`, err);
    throw err;
  }
}

export async function remember(
  shopId: string,
  customerId: string,
  text: string,
  opts?: { title?: string; saidAt?: string }
): Promise<RememberResult> {
  const spaceId = space_for(shopId, customerId);
  const trimmed = text.trim();

  if (!isGeniffyConfigured()) {
    const store = readFallbackStore();
    const list = store.spaces[spaceId] ?? [];
    const id = store.nextId++;
    const sourceId = `local-src-${id}`;
    list.unshift({
      id,
      sourceId,
      text: trimmed,
      kind: 'detail',
      sourceTitle: opts?.title ?? 'Digital Khata note',
      date: opts?.saidAt ?? new Date().toISOString().slice(0, 10),
    });
    store.spaces[spaceId] = list;
    writeFallbackStore(store);
    return { spaceId, sourceId, status: 'learned', mode: 'local-fallback' };
  }

  try {
    const client = getClient();
    const mem = client.space(spaceId);
    const source = await mem.memories.add(
      opts?.title || opts?.saidAt
        ? { text: trimmed, title: opts?.title, saidAt: opts?.saidAt }
        : trimmed
    );
    return {
      spaceId,
      sourceId: source.id,
      status: source.status,
      mode: 'geniffy',
    };
  } catch (err) {
    logGeniffyError(`remember(${spaceId})`, err);
    throw err;
  }
}

export async function findDuesMemoryId(
  shopId: string,
  customerId: string
): Promise<number | null> {
  const spaceId = space_for(shopId, customerId);

  if (!isGeniffyConfigured()) {
    const store = readFallbackStore();
    const match = (store.spaces[spaceId] ?? []).find(
      (m) => !m.superseded && m.text.toLowerCase().includes('current dues')
    );
    return match ? match.id : null;
  }

  try {
    const client = getClient();
    const mem = client.space(spaceId);
    const page = await mem.memories.list({ limit: 30 });
    const match = page.memories.find((m) =>
      m.text.toLowerCase().includes('current due')
    );
    return match ? match.id : null;
  } catch (err) {
    logGeniffyError(`findDuesMemoryId(${spaceId})`, err);
    return null;
  }
}

export async function correct(
  shopId: string,
  customerId: string,
  memoryId: number | null | undefined,
  text: string
): Promise<CorrectResult> {
  const spaceId = space_for(shopId, customerId);
  const trimmed = text.trim();

  if (!isGeniffyConfigured()) {
    const store = readFallbackStore();
    const list = store.spaces[spaceId] ?? [];
    let targetId = memoryId ?? null;
    if (targetId == null) {
      const found = list.find(
        (m) => !m.superseded && m.text.toLowerCase().includes('current dues')
      );
      targetId = found ? found.id : null;
    }
    if (targetId != null) {
      for (const item of list) {
        if (item.id === targetId) {
          item.superseded = true;
        }
      }
    }
    const newId = store.nextId++;
    const sourceId = `local-src-${newId}`;
    list.unshift({
      id: newId,
      sourceId,
      text: trimmed,
      kind: 'detail',
      sourceTitle: 'Current dues update',
      date: new Date().toISOString().slice(0, 10),
    });
    store.spaces[spaceId] = list;
    writeFallbackStore(store);
    return {
      spaceId,
      corrected: targetId != null,
      memoryId: newId,
      sourceId,
      mode: 'local-fallback',
    };
  }

  try {
    const client = getClient();
    const mem = client.space(spaceId);
    let targetId = typeof memoryId === 'number' && Number.isFinite(memoryId) ? memoryId : null;

    if (targetId == null) {
      targetId = await findDuesMemoryId(shopId, customerId);
    }

    if (targetId != null) {
      const result = await mem.memories.correct(targetId, trimmed);
      const refreshedId = await findDuesMemoryId(shopId, customerId);
      return {
        spaceId,
        corrected: result.corrected,
        memoryId: refreshedId ?? targetId,
        sourceId: result.source.id,
        mode: 'geniffy',
      };
    }

    // No existing "current dues" memory id found yet — add fresh dated note
    const source = await mem.memories.add({ text: trimmed, title: 'Current dues' });
    return {
      spaceId,
      corrected: false,
      memoryId: null,
      sourceId: source.id,
      mode: 'geniffy',
    };
  } catch (err) {
    logGeniffyError(`correct(${spaceId}, memoryId=${memoryId ?? 'none'})`, err);
    console.warn(
      `[Geniffy] correct() failed for space ${spaceId}; falling back to saving a fresh dated note.`
    );
    const dated = `[${new Date().toISOString().slice(0, 10)}] ${trimmed}`;
    const fallback = await remember(shopId, customerId, dated, {
      title: 'Current dues (fresh note)',
    });
    return {
      spaceId,
      corrected: false,
      memoryId: null,
      sourceId: fallback.sourceId,
      mode: 'geniffy',
    };
  }
}

export async function context(
  shopId: string,
  customerId: string,
  question = 'What are this customer’s usual orders, current dues, promises, and preferences?'
): Promise<ContextViewResult> {
  const spaceId = space_for(shopId, customerId);

  if (!isGeniffyConfigured()) {
    const store = readFallbackStore();
    const active = (store.spaces[spaceId] ?? []).filter((m) => !m.superseded);
    const contextText =
      active.length === 0
        ? 'There is nothing stored about this customer yet.'
        : active.map((m) => `${m.text} (${m.sourceTitle}, ${m.date})`).join('\n');
    return {
      spaceId,
      contextText,
      memories: active.map((m) => ({
        id: m.id,
        text: m.text,
        kind: m.kind,
        sourceTitle: m.sourceTitle,
        date: m.date,
      })),
      mode: 'local-fallback',
    };
  }

  try {
    const client = getClient();
    const mem = client.space(spaceId);
    const [ctxRes, listRes] = await Promise.all([
      mem.contextFull(question, { withSources: true, limit: 25 }),
      mem.memories.list({ limit: 50 }).catch(() => ({ memories: [] as Memory[] })),
    ]);

    const merged = listRes.memories.length > 0 ? listRes.memories : ctxRes.memories;
    const memories: MemoryItemView[] = merged.map((m) => ({
      id: m.id,
      text: m.text,
      kind: m.kind,
      sourceTitle: m.source?.title || m.source?.kind || 'Geniffy memory',
      date: (m.said_at || m.learned_at || m.date || '').slice(0, 10) || 'Recent',
    }));

    return {
      spaceId,
      contextText: ctxRes.context,
      memories,
      mode: 'geniffy',
    };
  } catch (err) {
    logGeniffyError(`context(${spaceId})`, err);
    throw err;
  }
}

export async function forget(shopId: string, customerId: string): Promise<void> {
  const spaceId = space_for(shopId, customerId);

  if (!isGeniffyConfigured()) {
    const store = readFallbackStore();
    delete store.spaces[spaceId];
    writeFallbackStore(store);
    return;
  }

  try {
    const client = getClient();
    await client.forgetSpace(spaceId);
  } catch (err) {
    logGeniffyError(`forget(${spaceId})`, err);
    throw err;
  }
}

export async function waitForSource(
  shopId: string,
  customerId: string,
  sourceId: string
): Promise<{ status: string }> {
  const spaceId = space_for(shopId, customerId);

  if (!isGeniffyConfigured()) {
    return { status: 'learned' };
  }

  try {
    const client = getClient();
    const mem = client.space(spaceId);
    const source = await mem.sources.wait(sourceId, { timeoutMs: 45000 });
    return { status: source.status };
  } catch (err) {
    logGeniffyError(`waitForSource(${spaceId}, ${sourceId})`, err);
    throw err;
  }
}
