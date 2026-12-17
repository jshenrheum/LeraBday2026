// Shared helpers for the API (Cloudflare Pages Functions + D1).

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export const LIMITS = { name: 40, text: 500, perHour: 5, total: 300 };

const ready = new WeakSet();
async function hasNoteKind(DB) {
  const columns = await DB.prepare("PRAGMA table_info(notes)").all();
  return columns.results.some(column => column.name === "kind");
}

export async function db(env) {
  if (!env.DB) throw new Error("The database binding DB is missing.");
  if (!ready.has(env.DB)) {
    await env.DB.batch([
      env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, token TEXT NOT NULL, ip TEXT, hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)"
      ),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"),
    ]);
    if (!await hasNoteKind(env.DB)) {
      try {
        // Existing rows and inserts from older clients stay on the clue trail.
        await env.DB.prepare("ALTER TABLE notes ADD COLUMN kind TEXT NOT NULL DEFAULT 'memory' CHECK (kind IN ('memory', 'wish'))").run();
      } catch (error) {
        // Another Worker can finish the same migration between the check and ALTER.
        if (!await hasNoteKind(env.DB)) throw error;
      }
    }
    ready.add(env.DB);
  }
  return env.DB;
}

function same(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export const isAdmin = (request, env) => same(request.headers.get("x-admin-key") || "", env.ADMIN_KEY || "");
export async function canPreviewCard(request, env) {
  const code = request.headers.get("x-preview-key") || "";
  if (!env.ORGANIZER_PREVIEW_HASH || !/^[A-Za-z0-9_-]{32}$/.test(code)) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)));
  const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return same(hex, env.ORGANIZER_PREVIEW_HASH);
}

export const ownsNote = (request, note) => same(request.headers.get("x-note-token") || "", note.token);
export const isNoteKind = (kind) => kind === "memory" || kind === "wish";

export async function getSettings(DB) {
  const s = { released: false, signingOpen: true, giftUrl: "", videoUrl: "", releaseAt: "" };
  const rows = (await DB.prepare("SELECT key, value FROM settings").all()).results || [];
  for (const r of rows) {
    if (r.key === "released") s.released = r.value === "1";
    if (r.key === "signingOpen") s.signingOpen = r.value === "1";
    if (r.key === "giftUrl") s.giftUrl = r.value;
    if (r.key === "videoUrl") s.videoUrl = r.value;
    if (r.key === "releaseAt") s.releaseAt = r.value;
  }
  if (s.releaseAt && Date.now() >= Date.parse(s.releaseAt)) {
    // Consume the schedule atomically. A later manual reseal stays in effect.
    await DB.batch([
      DB.prepare("INSERT INTO settings (key, value) SELECT 'released', '1' WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'releaseAt' AND value = ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(s.releaseAt),
      DB.prepare("DELETE FROM settings WHERE key = 'releaseAt' AND value = ?").bind(s.releaseAt),
    ]);
    return getSettings(DB);
  }
  return s;
}

// Trim, drop control characters, keep line breaks. Returns null when empty or too long.
export function clean(value, max) {
  const s = String(value ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim();
  return s.length >= 1 && s.length <= max ? s : null;
}

export async function ipTag(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const bytes = new TextEncoder().encode(ip + "|" + (env.ADMIN_KEY || "salt"));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const fail = (e) => json({ error: e.message || "Something went wrong." }, 500);
