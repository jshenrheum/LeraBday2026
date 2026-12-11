/* Lera's birthday card. One page, three views:
   (no hash) the card Lera opens, #sign for CPS members, #admin for the organizer. */
(function () {
  "use strict";

  const DEMO = !!window.CARD_DEMO;
  const $ = (id) => document.getElementById(id);
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COLORS = ["#f2c14e", "#e2553f", "#fff4d6", "#9be3d0", "#c9a7ff"];

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const S = {
    info: null,        // { released, signingOpen, count, notes, giftUrl }
    error: "",
    opened: false,     // title card has been opened
    preview: false,    // a signer is previewing Lera's view
    solved: false,
    mine: store.get("lera-card-mine"),   // { id, token, name, text } once submitted
    adminKey: "",
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;   // never innerHTML: notes are untrusted
    return e;
  }

  /* ---------- API (or an in-memory stand-in for previews) ---------- */

  const demo = {
    released: true, signingOpen: true, giftUrl: "",
    notes: [
      { id: "e1", name: "Signer 1", text: "Example clue. A favorite memory with Lera goes here.", sample: true },
      { id: "e2", name: "Signer 2", text: "Example clue. Short ones work too. Happy birthday!", sample: true },
      { id: "e3", name: "Signer 3", text: "Example clue. A thank-you for something specific she did, or a wish for her year ahead. Longer clues simply take more room.", sample: true },
    ],
  };

  function mock(method, path, body, headers) {
    const id = (path.match(/^\/api\/notes\/(.+)$/) || [])[1];
    const note = id && demo.notes.find((n) => n.id === id);
    if (method === "GET") {
      const admin = !!(headers && headers["x-admin-key"]);
      const notes = demo.notes.filter((n) => admin || !n.hidden);
      return { released: demo.released, signingOpen: demo.signingOpen, giftUrl: demo.giftUrl, admin, notes, count: demo.notes.filter((n) => !n.hidden).length };
    }
    if (path === "/api/settings") { Object.assign(demo, body); return { ok: true }; }
    if (method === "POST") { const n = { id: "d" + Date.now(), name: body.name, text: body.text }; demo.notes.push(n); return { id: n.id, token: "demo" }; }
    if (!note) throw new Error("Not allowed.");
    if (method === "PUT") { Object.assign(note, body); return { ok: true }; }
    if (method === "DELETE") { demo.notes.splice(demo.notes.indexOf(note), 1); return { ok: true }; }
    throw new Error("Unknown request.");
  }

  function api(method, path, body, headers) {
    if (DEMO) return new Promise((resolve) => resolve(mock(method, path, body, headers)));
    return fetch(path, {
      method,
      headers: Object.assign({ "content-type": "application/json" }, headers || {}),
      body: body ? JSON.stringify(body) : undefined,
    }).then((r) => r.json().catch(() => ({})).then((j) => {
      if (!r.ok) throw new Error(j.error || "Request failed (" + r.status + ").");
      return j;
    }));
  }

  function loadInfo() {
    return api("GET", "/api/notes").then((info) => { S.info = info; S.error = ""; })
      .catch(() => { S.error = "The card could not load. Check your connection and refresh."; });
  }

  /* ---------- Clue cards ---------- */

  function clueEl(n, number, opts) {
    opts = opts || {};
    const a = el("article", "clue" + (opts.cls ? " " + opts.cls : ""));
    a.append(el("span", "no", "Clue no. " + number));
    if (opts.tag) a.append(el("span", "tag", opts.tag));
    a.append(el("p", "text", n.text));
    if (n.name) a.append(el("span", "by", "left at the scene by " + n.name));
    return a;
  }

  function draft() { return { name: $("signer-name").value.trim(), text: $("signer-note").value.trim() }; }

  /* ---------- Lera's view ---------- */

  function renderCard() {
    const wall = $("wall"); wall.textContent = "";
    const info = S.info || { notes: [], count: 0 };
    const names = [];
    let shown = 0;

    if (info.released) {
      info.notes.forEach((n) => { wall.append(clueEl(n, ++shown, { tag: n.sample ? "Example" : "" })); names.push(n.name); });
      $("wall-count").textContent = shown ? shown + (shown === 1 ? " clue" : " clues") + " from your CPS family" : "The clues are still coming in.";
    } else {
      // A signer's preview before release: their own clue, the rest stay sealed.
      const own = S.mine || (draft().text ? draft() : null);
      if (own) { wall.append(clueEl(own, ++shown, { tag: "Your clue" })); names.push(own.name); }
      const sealed = Math.max(0, info.count - (S.mine ? 1 : 0));
      for (let i = 0; i < Math.min(sealed, 3); i++) wall.append(clueEl({ text: "Sealed until the big day." }, ++shown, { cls: "sealed" }));
      if (sealed > 3) wall.append(clueEl({ text: "And " + (sealed - 3) + " more sealed clues." }, "…", { cls: "sealed" }));
      const total = sealed + (own ? 1 : 0);
      $("wall-count").textContent = total + (total === 1 ? " clue" : " clues") + " collected so far";
      if (sealed) names.push("and everyone else, on the big day");
    }

    $("credits").textContent = names.join("  ·  ");
    $("solve").hidden = S.solved;
    $("verdict").hidden = !S.solved;
    const gift = info.giftUrl && /^https:\/\//.test(info.giftUrl);
    $("gift").hidden = !gift;
    if (gift) $("gift-link").href = info.giftUrl;
  }

  function updateStage() {
    const btn = $("open"), hint = $("open-hint");
    if (S.error) { btn.disabled = true; btn.textContent = "Case file unavailable"; hint.textContent = S.error; }
    else if (!S.info) { btn.disabled = true; btn.textContent = "Loading the case"; hint.textContent = ""; }
    else if (S.info.released || S.preview) {
      btn.disabled = false; btn.textContent = "Open the case file";
      hint.textContent = S.preview && !S.info.released ? "This is a preview. Lera's link stays locked until the big day." : "";
    } else { btn.disabled = true; btn.textContent = "The case opens soon"; hint.textContent = "Come back on the big day."; }
  }

  function confetti() {
    if (reduce) return;
    const cv = el("canvas"); cv.id = "confetti"; document.body.append(cv);
    const x = cv.getContext("2d"), W = (cv.width = innerWidth), H = (cv.height = innerHeight), t0 = performance.now(), P = [];
    for (let i = 0; i < 130; i++) P.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.5, y: H * 0.35, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 11 - 3, s: Math.random() * 7 + 4, r: Math.random() * 6, c: COLORS[i % COLORS.length] });
    (function tick(now) {
      const t = now - t0; x.clearRect(0, 0, W, H);
      P.forEach((p) => { p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.r += 0.12; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.globalAlpha = Math.max(0, 1 - t / 3200); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); x.restore(); });
      if (t < 3200) requestAnimationFrame(tick); else cv.remove();
    })(t0);
  }

  $("open").addEventListener("click", () => {
    const stage = $("stage");
    if (S.opened || stage.classList.contains("opening")) return;
    stage.classList.add("opening");
    setTimeout(() => stage.classList.add("gone"), reduce ? 0 : 1650);
    setTimeout(() => { S.opened = true; stage.classList.remove("opening", "gone"); render(); window.scrollTo(0, 0); confetti(); }, reduce ? 50 : 2100);
  });

  $("solve").addEventListener("click", () => {
    S.solved = true; renderCard(); confetti();
    $("verdict").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  });

  /* ---------- Signing ---------- */

  function renderPreview() {
    const d = draft(), box = $("my-preview");
    const node = d.text
      ? clueEl(d, "?", { tag: "Your clue" })
      : clueEl({ text: "Your clue appears here as you type." }, "?", { cls: "empty" });
    box.replaceChildren(node);
  }

  function setStatus(id, text, bad) { const s = $(id); s.textContent = text; s.classList.toggle("bad", !!bad); }

  function renderSign() {
    const closed = S.info && !S.info.signingOpen;
    $("submit").textContent = S.mine ? "Save my changes" : "Add my clue to the card";
    $("submit").disabled = !!closed || !!S.error;
    if (S.error) setStatus("sign-status", S.error, true);
    else if (closed) setStatus("sign-status", "Signing is closed. Message Jeffrey if you still want to add a clue.", true);
    renderPreview();
  }

  function onType() {
    $("count").textContent = $("signer-note").value.length + " / 500";
    renderPreview();
    store.set("lera-card-draft", { name: $("signer-name").value, text: $("signer-note").value });
  }
  $("signer-name").addEventListener("input", onType);
  $("signer-note").addEventListener("input", onType);

  $("sign-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = draft();
    if (!d.name) { setStatus("sign-status", "Add your name so Lera knows who left the clue.", true); $("signer-name").focus(); return; }
    if (!d.text) { setStatus("sign-status", "Write your clue first.", true); $("signer-note").focus(); return; }
    const btn = $("submit"); btn.disabled = true; setStatus("sign-status", "Saving your clue…");
    const req = S.mine
      ? api("PUT", "/api/notes/" + S.mine.id, d, { "x-note-token": S.mine.token }).then(() => ({ id: S.mine.id, token: S.mine.token }))
      : api("POST", "/api/notes", d);
    req.then((r) => {
      S.mine = { id: r.id, token: r.token, name: d.name, text: d.text };
      store.set("lera-card-mine", S.mine);
      setStatus("sign-status", "Your clue is in the card. You can come back to this page and edit it before the big day.");
      return loadInfo();
    }).catch((err) => setStatus("sign-status", err.message, true))
      .then(() => { btn.disabled = false; renderSign(); });
  });

  $("watch").addEventListener("click", () => { S.preview = true; S.opened = false; S.solved = false; location.hash = ""; window.scrollTo(0, 0); });
  $("back").addEventListener("click", () => { location.hash = "sign"; window.scrollTo(0, 0); });

  /* ---------- Organizer ---------- */

  const adminHeaders = () => ({ "x-admin-key": S.adminKey });

  function adminNoteEl(n) {
    const box = el("div", "admin-note" + (n.hidden ? " is-hidden" : ""));
    const name = el("input"); name.type = "text"; name.maxLength = 40; name.value = n.name; name.setAttribute("aria-label", "Name");
    const text = el("textarea"); text.maxLength = 500; text.value = n.text; text.setAttribute("aria-label", "Clue from " + n.name);
    const row = el("div", "row");
    const save = el("button", "btn small", "Save"); save.type = "button";
    const hide = el("button", "btn small", n.hidden ? "Show in card" : "Hide from card"); hide.type = "button";
    const del = el("button", "btn small warn", "Delete"); del.type = "button";
    const done = (p, msg) => p.then(() => loadAdmin(msg)).catch((err) => setStatus("admin-status", err.message, true));
    save.addEventListener("click", () => done(api("PUT", "/api/notes/" + n.id, { name: name.value, text: text.value }, adminHeaders()), "Saved."));
    hide.addEventListener("click", () => done(api("PUT", "/api/notes/" + n.id, { hidden: !n.hidden }, adminHeaders()), n.hidden ? "Clue is back in the card." : "Clue hidden."));
    del.addEventListener("click", () => {
      if (del.dataset.armed) return done(api("DELETE", "/api/notes/" + n.id, null, adminHeaders()), "Clue deleted.");
      del.dataset.armed = "1"; del.textContent = "Tap again to delete";
      setTimeout(() => { delete del.dataset.armed; del.textContent = "Delete"; }, 4000);
    });
    row.append(save, hide, del);
    box.append(name, text, row);
    return box;
  }

  function loadAdmin(message) {
    return api("GET", "/api/notes", null, adminHeaders()).then((info) => {
      if (!info.admin) { $("admin-body").hidden = true; setStatus("admin-status", "That key did not work.", true); return; }
      S.info = info;
      $("admin-body").hidden = false;
      $("set-released").checked = info.released;
      $("set-signing").checked = info.signingOpen;
      $("set-gift").value = info.giftUrl || "";
      const hidden = info.notes.filter((n) => n.hidden).length;
      $("admin-count").textContent = info.notes.length + " clues" + (hidden ? " (" + hidden + " hidden)" : "") + ". Signing link: " + location.origin + "/sign";
      $("admin-notes").replaceChildren(...info.notes.map(adminNoteEl));
      setStatus("admin-status", message || "Unlocked.");
    }).catch((err) => setStatus("admin-status", err.message, true));
  }

  $("key-form").addEventListener("submit", (e) => { e.preventDefault(); S.adminKey = $("admin-key").value.trim(); if (S.adminKey) loadAdmin(); });
  $("save-settings").addEventListener("click", () => {
    api("PUT", "/api/settings", { released: $("set-released").checked, signingOpen: $("set-signing").checked, giftUrl: $("set-gift").value.trim() }, adminHeaders())
      .then(() => loadAdmin("Settings saved.")).catch((err) => setStatus("admin-status", err.message, true));
  });

  /* ---------- Routing ---------- */

  function render() {
    const view = location.hash === "#sign" ? "sign" : location.hash === "#admin" ? "admin" : "card";
    $("sign").hidden = view !== "sign";
    $("admin").hidden = view !== "admin";
    $("stage").hidden = view !== "card" || S.opened;
    $("card").hidden = !(view === "card" && S.opened);
    $("back").hidden = !(view === "card" && S.preview);
    if (view === "card") { updateStage(); if (S.opened) renderCard(); }
    if (view === "sign") renderSign();
  }

  // Start: restore a saved clue or draft, then load the card's status.
  const saved = S.mine || store.get("lera-card-draft");
  if (saved) { $("signer-name").value = saved.name || ""; $("signer-note").value = saved.text || ""; }
  $("count").textContent = $("signer-note").value.length + " / 500";
  $("demo-bar").hidden = !DEMO;
  window.addEventListener("hashchange", render);
  render();
  loadInfo().then(render);
})();
