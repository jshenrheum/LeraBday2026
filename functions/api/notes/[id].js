import { json, db, isAdmin, ownsNote, getSettings, clean, isNoteKind, fail, LIMITS } from "../../../lib/core.js";

async function load(context) {
  const DB = await db(context.env);
  const note = await DB.prepare("SELECT * FROM notes WHERE id = ?").bind(context.params.id).first();
  const admin = isAdmin(context.request, context.env);
  const allowed = note && (admin || ownsNote(context.request, note));
  return { DB, note, admin, allowed };
}

// PUT /api/notes/:id: the signer (with their token) or the admin edits a note. Only the admin can hide one.
export async function onRequestPut(context) {
  try {
    const { DB, note, admin, allowed } = await load(context);
    if (!allowed) return json({ error: "Not allowed." }, 403);
    if (!admin && !(await getSettings(DB)).signingOpen) return json({ error: "Signing is closed." }, 403);
    const body = (await context.request.json().catch(() => null)) ?? {};
    const name = clean(body.name, LIMITS.name);
    const text = clean(body.text, LIMITS.text);
    if ((body.name !== undefined && !name) || (body.text !== undefined && !text)) {
      return json({ error: "Name or note is empty or too long." }, 400);
    }
    if (body.kind !== undefined && !isNoteKind(body.kind)) return json({ error: "Choose a memory or a birthday wish." }, 400);
    const hidden = admin && body.hidden !== undefined ? Number(Boolean(body.hidden)) : null;
    await DB.prepare("UPDATE notes SET name = COALESCE(?, name), text = COALESCE(?, text), kind = COALESCE(?, kind), hidden = COALESCE(?, hidden) WHERE id = ?")
      .bind(name, text, body.kind ?? null, hidden, note.id).run();
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

// DELETE /api/notes/:id
export async function onRequestDelete(context) {
  try {
    const { DB, note, allowed } = await load(context);
    if (!allowed) return json({ error: "Not allowed." }, 403);
    await DB.prepare("DELETE FROM notes WHERE id = ?").bind(note.id).run();
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
