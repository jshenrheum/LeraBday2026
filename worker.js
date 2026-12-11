// Workers Builds serves this project on workers.dev. Use the same handlers as Pages.
import { onRequestGet as list, onRequestPost as add } from "./functions/api/notes.js";
import { onRequestPut as edit, onRequestDelete as remove } from "./functions/api/notes/[id].js";
import { onRequestPut as settings } from "./functions/api/settings.js";
import { json } from "./lib/core.js";

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const demo = env.CARD_PREVIEW === "true";
    if (path === "/config.js" && demo) {
      return new Response("window.CARD_DEMO = true;", {
        headers: { "Content-Type": "application/javascript", "Cache-Control": "no-store" },
      });
    }
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (demo) return json({ error: "This preview uses sample clues." }, 404);

    const context = { request, env };
    if (path === "/api/notes") {
      if (request.method === "GET") return list(context);
      if (request.method === "POST") return add(context);
    } else if (path === "/api/settings") {
      if (request.method === "PUT") return settings(context);
    } else {
      const note = path.match(/^\/api\/notes\/([^/]+)$/);
      if (!note) return json({ error: "Unknown route." }, 404);
      context.params = { id: note[1] };
      if (request.method === "PUT") return edit(context);
      if (request.method === "DELETE") return remove(context);
    }
    return json({ error: "Method not allowed." }, 405);
  },
};
