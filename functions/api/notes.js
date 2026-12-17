import { json, db, isAdmin, canPreviewCard, getSettings, clean, isNoteKind, ipTag, fail, LIMITS } from "../../lib/core.js";

// Swap these two memories on the keepsake trail.
const clueSwap = ["4865e190-9e0b-4af0-9da9-fd145d875578", "590cbad2-3849-44e9-8094-cefdfdff673a"];

// GET /api/notes: public card status or authorized notes for the admin or preview.
export async function onRequestGet({ request, env }) {
  try {
    const preview = request.headers.has("x-preview-key");
    if (preview && !await canPreviewCard(request, env)) {
      return json({ error: "That preview passcode did not work." }, 401);
    }
    const DB = await db(env);
    const s = await getSettings(DB);
    const admin = !preview && isAdmin(request, env);
    const counts = await DB.prepare(
      "SELECT COUNT(*) AS count, COUNT(CASE WHEN kind = 'memory' THEN 1 END) AS memoryCount, COUNT(CASE WHEN kind = 'wish' THEN 1 END) AS wishCount FROM notes WHERE hidden = 0"
    ).first();
    const out = { released: s.released, signingOpen: s.signingOpen, ...counts, notes: [], giftUrl: "", videoUrl: "" };
    if (admin) {
      out.admin = true;
      out.giftUrl = s.giftUrl;
      out.videoUrl = s.videoUrl;
      out.notes = (await DB.prepare("SELECT id, name, text, kind, hidden, created_at FROM notes ORDER BY created_at").all()).results;
    } else if (s.released || preview) {
      if (preview) out.preview = true;
      out.videoUrl = s.videoUrl;
      if (s.released && !preview) out.giftUrl = s.giftUrl;
      out.notes = (await DB.prepare("SELECT id, name, text, kind FROM notes WHERE hidden = 0 ORDER BY created_at").all()).results;
    }
    const [firstClue, middleClue] = clueSwap.map((id) =>
      out.notes.findIndex((note) => note.id === id && note.kind === "memory" && !note.hidden)
    );
    if (firstClue >= 0 && middleClue >= 0) {
      [out.notes[firstClue], out.notes[middleClue]] = [out.notes[middleClue], out.notes[firstClue]];
    }
    return json(out);
  } catch (e) {
    return fail(e);
  }
}

// POST /api/notes: add a memory or a wish. Returns an id and a private token for later edits.
export async function onRequestPost({ request, env }) {
  try {
    const DB = await db(env);
    const s = await getSettings(DB);
    if (!s.signingOpen) return json({ error: "Signing is closed." }, 403);
    const body = (await request.json().catch(() => null)) ?? {};
    const name = clean(body.name, LIMITS.name);
    const text = clean(body.text, LIMITS.text);
    const kind = body.kind === undefined ? "memory" : body.kind;
    if (!name) return json({ error: `Add your name (up to ${LIMITS.name} characters).` }, 400);
    if (!text) return json({ error: `Add a note (up to ${LIMITS.text} characters).` }, 400);
    if (!isNoteKind(kind)) return json({ error: "Choose a memory or a birthday wish." }, 400);

    const ip = await ipTag(request, env);
    const now = Date.now();
    const recent = (await DB.prepare("SELECT COUNT(*) AS n FROM notes WHERE ip = ? AND created_at > ?").bind(ip, now - 3600000).first()).n;
    if (recent >= LIMITS.perHour) return json({ error: "Too many notes from this connection. Try again in an hour." }, 429);
    const total = (await DB.prepare("SELECT COUNT(*) AS n FROM notes").first()).n;
    if (total >= LIMITS.total) return json({ error: "The card is full." }, 403);

    const id = crypto.randomUUID();
    const token = crypto.randomUUID() + crypto.randomUUID();
    await DB.prepare("INSERT INTO notes (id, name, text, kind, token, ip, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)")
      .bind(id, name, text, kind, token, ip, now).run();
    return json({ id, token }, 201);
  } catch (e) {
    return fail(e);
  }
}
