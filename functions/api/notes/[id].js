import { json, db, isAdmin, ownsNote, getSettings, clean, fail, LIMITS } from "../../../lib/core.js";

async function load(context) {
  const DB = await db(context.env);
  const note = await DB.prepare("SELECT * FROM notes WHERE id = ?").bind(context.params.id).first();
  const admin = isAdmin(context.request, context.env);
  const allowed = note && (admin || ownsNote(context.request, note));
  return { DB, note, admin, allowed };
}

// PUT /api/notes/:id: the signer (with their token) or the admin edits a clue. Only the admin can hide one.
export async function onRequestPut(context) {
  try {
    const { DB, note, admin, allowed } = await load(context);
    if (!allowed) return json({ error: "Not allowed." }, 403);
    if (!admin && !(await getSettings(DB)).signingOpen) return json({ error: "Signing is closed." }, 403);
    const body = await context.request.json().catch(() => ({}));
    const name = body.name === undefined ? note.name : clean(body.name, LIMITS.name);
    const text = body.text === undefined ? note.text : clean(body.text, LIMITS.text);
    if (!name || !text) return json({ error: "Name or note is empty or too long." }, 400);
    const hidden = admin && body.hidden !== undefined ? (body.hidden ? 1 : 0) : note.hidden;
    await DB.prepare("UPDATE notes SET name = ?, text = ?, hidden = ? WHERE id = ?").bind(name, text, hidden, note.id).run();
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
