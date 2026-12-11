/* Lera's birthday card. One page, three views:
   (no hash) the card Lera opens, #sign for CPS members, #admin for the organizer. */
(function () {
  "use strict";

  const DEMO = !!window.CARD_DEMO;
  const $ = (id) => document.getElementById(id);
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COLORS = ["#f2c14e", "#e2553f", "#fff4d6", "#9be3d0", "#c9a7ff"];

  const store = {
    get(k) { if (DEMO) return null; try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } },
    set(k, v) { if (DEMO) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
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
      { id: "e1", name: "Chester", text: "I kept the empty chair warm. Strictly detective work." },
      { id: "e2", name: "The Case Presenter", text: "I lost my place halfway through presenting. You smiled and said, “Take your time. We want to hear what you think.” I still remember that." },
      { id: "e3", name: "A First-Time Solver", text: "At my first VMR, yours was the first hello in the chat. Saving you a seat this time felt only fair." },
    ],
  };

  function mock(method, path, body, headers) {
    const id = (path.match(/^\/api\/notes\/(.+)$/) || [])[1];
    const note = id && demo.notes.find((n) => n.id === id);
    if (method === "GET") {
      const admin = !!(headers && headers["x-admin-key"]);
      const visible = demo.notes.filter((n) => !n.hidden);
      const notes = admin ? demo.notes : demo.released ? visible : [];
      return { released: demo.released, signingOpen: demo.signingOpen, giftUrl: admin || demo.released ? demo.giftUrl : "", admin, notes, count: visible.length };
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

  const evidence = [
    { art: "paw", place: "A trail of paw prints" },
    { art: "key", place: "A brass key" },
    { art: "moon", place: "A moonlit window" },
    { art: "letter", place: "An unmarked envelope" },
  ];
  const signatures = new Set();

  function button(className, label) {
    const control = el("button", className, label);
    control.type = "button";
    return control;
  }

  function updateCredits() {
    $("credits").textContent = Array.from(signatures).join("  ·  ");
    $("credits").parentElement.hidden = signatures.size === 0;
  }

  function inspectSignature(note, clueLabel, opener) {
    const dialog = el("dialog", "clue-zoom");
    dialog.setAttribute("aria-labelledby", "zoom-signer");
    dialog.setAttribute("aria-describedby", "zoom-message");
    const top = el("div", "zoom-tools");
    const close = button("close-zoom", "Close");
    close.autofocus = true;
    close.addEventListener("click", () => dialog.close());
    top.append(el("span", "clue-meta", clueLabel), close);

    const heading = el("h2", "zoom-signer", note.name || "Your name");
    heading.id = "zoom-signer";
    const message = el("p", "zoom-message", note.text);
    message.id = "zoom-message";
    dialog.append(top, el("p", "signature-caption", "Clue left by"), heading, message);
    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener.isConnected) opener.focus({ preventScroll: true });
    }, { once: true });
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
    dialog.showModal();
    if (note.name && $("wall").contains(opener)) {
      signatures.add(note.name);
      updateCredits();
    }
  }

  function clueEl(note, number, flipped = false) {
    const index = typeof number === "number" ? (number - 1) % evidence.length : 0;
    const { art, place } = evidence[index];
    const label = "Clue " + String(number).padStart(2, "0");
    const card = el("article", "clue evidence-card");
    const front = button("clue-front");
    front.hidden = flipped;
    front.setAttribute("aria-label", "Flip " + label.toLowerCase() + " — " + place);
    const stamp = el("span", "evidence-stamp stamp-" + art);
    stamp.setAttribute("aria-hidden", "true");
    stamp.append(el("i", "stamp-mark"));
    const title = el("span", "evidence-title", place);
    const hint = el("span", "flip-hint", "Flip clue ↻");
    front.append(el("span", "clue-meta", label), stamp, title, hint);

    const back = el("div", "clue-reverse");
    back.hidden = !flipped;
    const heading = el("div", "clue-tools");
    const fold = button("fold-clue", "↻");
    fold.setAttribute("aria-label", "Turn " + label.toLowerCase() + " face down");
    heading.append(el("span", "clue-meta", label), fold);
    const message = el("p", "clue-note", note.text);
    message.tabIndex = -1;
    const inspect = button("inspect-clue");
    inspect.setAttribute("aria-haspopup", "dialog");
    const lens = el("i", "lens-icon");
    lens.setAttribute("aria-hidden", "true");
    const scribble = el("i", "signature-mark");
    scribble.setAttribute("aria-hidden", "true");
    const inspectLabel = el("span", "", "Inspect signature");
    inspect.append(scribble, lens, inspectLabel);
    inspect.addEventListener("click", () => {
      inspectSignature(note, label, inspect);
      card.classList.add("is-inspected");
      hint.textContent = "Signature found · Flip again ↻";
      inspectLabel.textContent = "View signature again";
    });
    back.append(heading, message, inspect);
    card.append(front, back);

    let turning = false;
    async function flip(open) {
      if (turning) return;
      turning = true;
      const animate = !reduce && typeof card.animate === "function";
      const outgoing = open ? front : back;
      const incoming = open ? back : front;
      const edge = "perspective(800px) rotateY(" + (open ? "88deg)" : "-88deg)");
      const farEdge = "perspective(800px) rotateY(" + (open ? "-88deg)" : "88deg)");
      if (animate) {
        await card.animate([{ transform: "none" }, { transform: edge }], {
          duration: 130, easing: "ease-in"
        }).finished;
      }
      outgoing.hidden = true;
      incoming.hidden = false;
      (open ? message : front).focus({ preventScroll: true });
      if (animate) {
        await card.animate([{ transform: farEdge }, { transform: "none" }], {
          duration: 180, easing: "ease-out"
        }).finished;
      }
      turning = false;
    }

    front.addEventListener("click", () => flip(true));
    fold.addEventListener("click", () => flip(false));
    return card;
  }

  function sealedClue(text) {
    return el("p", "clue sealed-clue", text);
  }

  function draft() { return { name: $("signer-name").value.trim(), text: $("signer-note").value.trim() }; }

  /* ---------- Lera's view ---------- */

  function updateVerdict() {
    $("solve").hidden = S.solved;
    $("verdict").hidden = !S.solved;
    const gift = S.solved && S.info && S.info.released && /^https:\/\//.test(S.info.giftUrl);
    $("gift").hidden = !gift;
    if (gift) $("gift-link").href = S.info.giftUrl;
    else $("gift-link").removeAttribute("href");
    updateCredits();
  }

  function renderCard() {
    const wall = $("wall");
    wall.replaceChildren();
    const info = S.info;
    const current = draft();
    const previewNote = S.preview && (current.text ? current : S.mine);
    let notes = info.released ? info.notes : [];
    if (previewNote) {
      const mine = notes.findIndex((note) => note.id === S.mine?.id);
      notes = notes.slice();
      if (mine >= 0) notes[mine] = previewNote;
      else notes.push(previewNote);
    }
    notes.forEach((note, index) => wall.append(clueEl(note, index + 1)));

    let sealed = 0;
    if (!info.released) {
      sealed = Math.max(0, info.count - (S.mine ? 1 : 0));
      for (let i = 0; i < Math.min(sealed, 3); i++) wall.append(sealedClue("Sealed until the case opens."));
      if (sealed > 3) wall.append(sealedClue("And " + (sealed - 3) + " more sealed clues."));
    }
    const count = notes.length + sealed;
    $("wall-count").textContent = count ? count + (count === 1 ? " witness note" : " witness notes") : "The witnesses haven’t left any notes yet.";
    updateVerdict();
  }

  function updateStage() {
    const btn = $("open"), hint = $("open-hint");
    if (S.error) { btn.disabled = true; btn.textContent = "Case file unavailable"; hint.textContent = S.error; }
    else if (!S.info) { btn.disabled = true; btn.textContent = "Loading the case"; hint.textContent = ""; }
    else if (S.info.released || S.preview) {
      btn.disabled = false; btn.textContent = "Start investigating";
      hint.textContent = S.preview && !S.info.released ? "This is a preview. Lera's link stays locked until the big day." : "";
    } else { btn.disabled = true; btn.textContent = "The case opens soon"; hint.textContent = "Check back when the case opens."; }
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
    setTimeout(() => {
      S.opened = true;
      stage.classList.remove("opening", "gone");
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
      $("clue-title").focus({ preventScroll: true });
    }, reduce ? 0 : 2100);
  });

  $("solve").addEventListener("click", () => {
    S.solved = true; updateVerdict(); confetti();
    $("verdict").focus({ preventScroll: true });
    $("verdict").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  });

  /* ---------- Signing ---------- */

  function renderPreview() {
    const d = draft(), box = $("my-preview");
    const flipped = !!box.querySelector(".clue-reverse:not([hidden])");
    const node = d.text ? clueEl(d, 1, flipped) : sealedClue("Your clue will appear here as you write.");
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
      setStatus("sign-status", DEMO ? "Your sample clue is ready to preview in this tab." : "Your clue is in the card. You can come back to this page and edit it before the big day.");
      return loadInfo();
    }).catch((err) => setStatus("sign-status", err.message, true))
      .then(() => { btn.disabled = false; renderSign(); });
  });

  $("watch").addEventListener("click", () => { signatures.clear(); S.preview = true; S.opened = false; S.solved = false; location.hash = ""; window.scrollTo(0, 0); });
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
      // The card and signer preview use only the public portion of the organizer response.
      S.info = { ...info, notes: info.released ? info.notes.filter((note) => !note.hidden) : [], giftUrl: info.released ? info.giftUrl : "" };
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
    if (view !== "card" || !(S.preview || S.info?.released)) {
      S.preview = false;
      S.opened = false;
      S.solved = false;
      signatures.clear();
    }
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
