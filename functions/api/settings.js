import { json, db, isAdmin, fail } from "../../lib/core.js";

// PUT /api/settings (admin only): release the card, open or close signing, set the gift link.
export async function onRequestPut({ request, env }) {
  try {
    if (!isAdmin(request, env)) return json({ error: "Wrong admin key." }, 403);
    const DB = await db(env);
    const body = await request.json().catch(() => ({}));
    const set = [];
    if (body.released !== undefined) set.push(["released", body.released ? "1" : "0"]);
    if (body.signingOpen !== undefined) set.push(["signingOpen", body.signingOpen ? "1" : "0"]);
    if (body.giftUrl !== undefined) {
      const url = String(body.giftUrl).trim();
      if (url && !/^https:\/\/[^\s]+$/.test(url)) return json({ error: "The gift link must start with https://" }, 400);
      set.push(["giftUrl", url.slice(0, 2000)]);
    }
    if (body.videoUrl !== undefined) {
      const url = String(body.videoUrl).trim();
      if (url && !/^https:\/\/[^\s]+$/.test(url)) return json({ error: "The video link must start with https://" }, 400);
      set.push(["videoUrl", url.slice(0, 2000)]);
    }
    for (const [k, v] of set) {
      await DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, v).run();
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
