/* Lera's card, signing page, and protected organizer views. */
(function () {
  "use strict";

  const DEMO = !!window.CARD_DEMO;
  const organizerRoute = "#organizer-preview";
  const $ = (id) => document.getElementById(id);
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COLORS = ["#f2c14e", "#e2553f", "#fff4d6", "#9be3d0", "#c9a7ff"];

  const store = {
    get(k) { if (DEMO) return null; try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } },
    set(k, v) { if (DEMO) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const S = {
    info: null,        // Public card status, visible counts and released notes.
    error: "",
    opened: false,     // title card has been opened
    preview: false,    // a signer is previewing Lera's view
    organizerPreview: null,
    solved: false,
    mine: store.get("lera-card-mine"),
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
      { id: "e1", kind: "memory", name: "Chester", text: "I kept the empty chair warm. Strictly detective work." },
      { id: "e2", kind: "memory", name: "The Case Presenter", text: "I lost my place halfway through presenting. You smiled and said, “Take your time. We want to hear what you think.” I still remember that." },
      { id: "e3", kind: "memory", name: "A First-Time Solver", text: "At my first VMR, yours was the first hello in the chat. Saving you a seat this time felt only fair." },
      { id: "e4", kind: "wish", name: "A CPS friend", text: "Happy birthday, Lera! I hope someone saves you the corner piece of cake." },
      { id: "e5", kind: "memory", name: "A Lantern Keeper", text: "We brought two flashlights for a moonlit walk. Neither worked, but there were fireflies the whole way." },
      { id: "e6", kind: "memory", name: "A Fellow Puzzler", text: "You found the missing puzzle piece in the lid. We had already spent an hour looking under the table." },
      { id: "e7", kind: "memory", name: "A Postcard Collector", text: "When the rain started, we ducked into a bookshop and traded recommendations until it closed." },
      { id: "e8", kind: "memory", name: "A Garden Visitor", text: "We went looking for a shortcut and found a whole courtyard of violets instead." },
      { id: "e9", kind: "memory", name: "A Night Owl", text: "The late train gave us just enough time to watch the moon rise over the station." },
      { id: "e10", kind: "memory", name: "A Party Guest", text: "Someone asked for background music. By the last song, we were all singing." },
    ],
  };

  function mock(method, path, body, headers) {
    const id = (path.match(/^\/api\/notes\/(.+)$/) || [])[1];
    const note = id && demo.notes.find((n) => n.id === id);
    if (method === "GET") {
      const admin = !!(headers && headers["x-admin-key"]);
      const visible = demo.notes.filter((n) => !n.hidden);
      const notes = admin ? demo.notes : demo.released ? visible : [];
      const wishCount = visible.filter((n) => n.kind === "wish").length;
      return { released: demo.released, signingOpen: demo.signingOpen, giftUrl: admin || demo.released ? demo.giftUrl : "", admin, notes, count: visible.length, memoryCount: visible.length - wishCount, wishCount };
    }
    if (path === "/api/settings") { Object.assign(demo, body); return { ok: true }; }
    if (method === "POST") { const n = { id: "d" + Date.now(), name: body.name, text: body.text, kind: body.kind ?? "memory" }; demo.notes.push(n); return { id: n.id, token: "demo" }; }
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
    { art: "watch", place: "The pocket watch" },
    { art: "letter", place: "The sealed letter" },
    { art: "matchbook", place: "The matchbook" },
    { art: "photo", place: "The old photograph" },
    { art: "locket", place: "The silver locket" },
    { art: "postcard", place: "The postcard" },
    { art: "violet", place: "The pressed violet" },
    { art: "moon", place: "The moon sketch" },
    { art: "music-box", place: "The music box" },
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

  function closeFromBackdrop(event) {
    const dialog = event.currentTarget;
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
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
    dialog.addEventListener("click", closeFromBackdrop);
    dialog.showModal();
    if (note.name && $("wall").contains(opener)) {
      signatures.add(note.name);
      updateCredits();
    }
  }

  function clueEl(note, number, flipped = false, inAlcove = false) {
    const index = typeof number === "number" ? (number - 1) % evidence.length : 0;
    const { art, place } = evidence[index];
    const label = "Clue " + String(number).padStart(2, "0");
    const card = el("article", "clue evidence-card keepsake-" + art);
    const front = button("clue-front");
    front.hidden = flipped;
    front.setAttribute("aria-label", (inAlcove ? "Open " : "Flip ") + label.toLowerCase() + " — " + place);
    const keepsake = el("span", "keepsake-art");
    keepsake.setAttribute("aria-hidden", "true");
    const title = el("span", "evidence-title", place);
    const hint = el("span", "flip-hint", "Flip clue ↻");
    front.append(el("span", "clue-meta", label), keepsake, title, hint);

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

    if (inAlcove) {
      const cue = number === 1 ? el("span", "keepsake-cue", "Click here") : null;
      if (cue) {
        cue.setAttribute("aria-hidden", "true");
        front.append(cue);
      }
      const dialog = el("dialog", "clue-zoom alcove-note");
      dialog.setAttribute("aria-label", place);
      front.setAttribute("aria-haspopup", "dialog");
      fold.textContent = "Close";
      fold.setAttribute("aria-label", "Close " + label.toLowerCase());
      back.hidden = false;
      dialog.append(back);
      dialog.addEventListener("click", closeFromBackdrop);
      dialog.addEventListener("close", () => front.focus({ preventScroll: true }));
      front.addEventListener("click", () => {
        dialog.showModal();
        cue?.remove();
        message.focus({ preventScroll: true });
      });
      fold.addEventListener("click", () => dialog.close());
      card.append(front, dialog);
      return card;
    }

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

  function draft() {
    return {
      kind: $("sign-form").elements.kind.value,
      name: $("signer-name").value.trim(),
      text: $("signer-note").value.trim(),
    };
  }

  /* ---------- Lera's view ---------- */

  function wishEl(note) {
    const card = el("article", "wish-card");
    card.append(el("p", "wish-message", note.text), el("p", "wish-signature", "— " + (note.name || "Your name")));
    return card;
  }

  function notesForCard() {
    if (S.organizerPreview) return S.organizerPreview.info.notes;
    const notes = S.info.released ? S.info.notes : [];
    if (!S.preview) return notes;
    const current = draft();
    const previewNote = current.text ? current : S.mine;
    if (!previewNote) return notes;
    if (S.mine && notes.some((note) => note.id === S.mine.id)) {
      return notes.map((note) => note.id === S.mine.id ? previewNote : note);
    }
    return [...notes, previewNote];
  }

  function otherSealedNotes(kind) {
    if (S.organizerPreview) return 0;
    if (S.info.released) return 0;
    const total = kind === "wish" ? (S.info.wishCount ?? 0) : (S.info.memoryCount ?? S.info.count);
    const ownKind = S.mine && (S.mine.kind || "memory");
    return Math.max(0, total - (ownKind === kind ? 1 : 0));
  }

  function updateVerdict() {
    $("solve").hidden = S.solved;
    $("verdict").hidden = !S.solved;
    const wishes = S.solved ? notesForCard().filter((note) => note.kind === "wish") : [];
    const sealedWishes = S.solved ? otherSealedNotes("wish") : 0;
    $("wish-list").replaceChildren(...wishes.map(wishEl));
    $("birthday-wishes").hidden = !wishes.length && !sealedWishes;
    $("sealed-wishes").hidden = !sealedWishes;
    if (sealedWishes) {
      $("sealed-wishes").textContent = sealedWishes === 1 ? "One birthday card is sealed until the party."
        : sealedWishes + " birthday cards are sealed until the party.";
    }
    const info = S.organizerPreview?.info || S.info;
    const gift = S.solved && info && (info.released || S.organizerPreview) && /^https:\/\//.test(info.giftUrl);
    const video = S.solved && info && (info.released || S.organizerPreview) && /^https:\/\//.test(info.videoUrl || "");
    $("birthday-video").hidden = !video;
    if (video) $("birthday-video-link").href = info.videoUrl;
    else $("birthday-video-link").removeAttribute("href");
    $("gift").hidden = !gift;
    if (gift) $("gift-link").href = info.giftUrl;
    else $("gift-link").removeAttribute("href");
    updateCredits();
  }

  function renderCard() {
    const wall = $("wall");
    wall.replaceChildren();
    const memories = notesForCard().filter((note) => note.kind !== "wish");
    const displays = memories.map((note, index) => clueEl(note, index + 1, false, true));
    const sealed = otherSealedNotes("memory");
    for (let i = 0; i < Math.min(sealed, 3); i++) displays.push(sealedClue("Sealed until the case opens."));
    if (sealed > 3) displays.push(sealedClue("And " + (sealed - 3) + " more sealed clues."));
    const alcovesPerFlight = 4;
    const lastClueAtLanding = displays.length % alcovesPerFlight === 1;
    const flightClueCount = displays.length - Number(lastClueAtLanding);
    for (let offset = 0; offset < flightClueCount; offset += alcovesPerFlight) {
      const flight = el("div", "gallery-flight");
      flight.append(...displays.slice(offset, offset + alcovesPerFlight));
      wall.append(flight);
    }
    const landing = el("div", "gallery-flight gallery-flight--landing");
    if (!displays.length) landing.classList.add("gallery-flight--empty");
    if (lastClueAtLanding) landing.append(displays[flightClueCount]);
    wall.append(landing);

    const count = memories.length + sealed;
    $("wall-count").hidden = !count;
    $("wall-count").textContent = count + (count === 1 ? " clue" : " clues");
    $("clue-title").textContent = count ? "The staircase" : "The last door";
    $("wall-intro").textContent = count ? "Follow the staircase down. Click on a keepsake, then use Chester’s magnifying glass to see who left it."
      : "You hear familiar voices behind the door. Someone whispers, “She’s here!”";
    $("solve").textContent = count ? "Solve the mystery" : "Open the door";
    updateVerdict();
  }

  function updateStage() {
    const btn = $("open"), hint = $("open-hint");
    if (S.error && !S.organizerPreview) { btn.disabled = true; btn.textContent = "Case file unavailable"; hint.textContent = S.error; }
    else if (!S.info && !S.organizerPreview) { btn.disabled = true; btn.textContent = "Loading the case"; hint.textContent = ""; }
    else if (S.organizerPreview || S.info.released || S.preview) {
      btn.disabled = false; btn.textContent = "Take the case";
      hint.textContent = S.organizerPreview || (S.preview && !S.info.released) ? "This is a preview. The card’s release setting is unchanged." : "";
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

  let savingNote = false;

  function renderPreview() {
    const d = draft(), box = $("my-preview");
    $("preview-wrap").hidden = !d.kind || !d.text;
    if ($("preview-wrap").hidden) { box.replaceChildren(); return; }
    const flipped = !!box.querySelector(".clue-reverse:not([hidden])");
    box.replaceChildren(d.kind === "wish" ? wishEl(d) : clueEl(d, 1, flipped));
  }

  function setStatus(id, text, bad) { const s = $(id); s.textContent = text; s.classList.toggle("bad", !!bad); }

  function renderSign() {
    const kind = $("sign-form").elements.kind.value;
    const wish = kind === "wish";
    const closed = S.info && !S.info.signingOpen;
    const memoryPaper = $("memory-example").querySelector(".example-paper");
    if (!memoryPaper.hasChildNodes()) {
      memoryPaper.append(clueEl({
        name: "Sam",
        text: "At my first VMR, I almost deleted my guess from the chat. You asked me to walk you through it. That was the first time I unmuted.",
      }, 1, true));
      $("wish-example").querySelector(".example-paper").append(wishEl({
        name: "Alex",
        text: "Happy birthday, Lera! I’m so glad we met through CPS. I hope you get an extra slice of cake today!",
      }));
    }
    $("sign-details").hidden = !kind;
    $("note-label").textContent = wish ? "Your birthday wish" : "Your memory";
    $("signer-note").placeholder = wish ? "Happy birthday, Lera! I hope…" : "I still remember the time you…";
    $("submit").textContent = S.mine ? "Save my changes" : wish ? "Add my birthday wish" : "Add my memory clue";
    $("submit").disabled = savingNote || !S.info || !!closed || !!S.error;
    $("watch").disabled = !S.info || !!S.error;
    if (S.error) setStatus("sign-status", S.error, true);
    else if (closed) setStatus("sign-status", "Signing is closed. Message Jeffrey if you’d still like to add a note.", true);
    renderPreview();
  }

  function storeDraft() {
    store.set("lera-card-draft", {
      noteId: S.mine?.id || null, kind: $("sign-form").elements.kind.value,
      name: $("signer-name").value, text: $("signer-note").value,
    });
  }

  function onType() {
    $("count").textContent = $("signer-note").value.length + " / 500";
    if (!savingNote && !S.error && S.info?.signingOpen) setStatus("sign-status", "");
    renderPreview();
    storeDraft();
  }
  $("signer-name").addEventListener("input", onType);
  $("signer-note").addEventListener("input", onType);
  for (const option of $("sign-form").elements.kind) {
    option.addEventListener("change", () => {
      if (!savingNote) setStatus("sign-status", "");
      $("memory-example").open = option.value === "memory";
      $("wish-example").open = option.value === "wish";
      renderSign();
      storeDraft();
    });
  }

  $("sign-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (savingNote || !S.info?.signingOpen || S.error) return;
    const d = draft();
    const wish = d.kind === "wish";
    if (!d.kind) { setStatus("sign-status", "Choose a memory or a birthday wish.", true); $("kind-memory").focus(); return; }
    if (!d.name) { setStatus("sign-status", "Add your name to sign your note.", true); $("signer-name").focus(); return; }
    if (!d.text) { setStatus("sign-status", wish ? "Write your birthday wish first." : "Write your memory first.", true); $("signer-note").focus(); return; }
    savingNote = true;
    $("submit").disabled = true;
    setStatus("sign-status", "Saving your note…");
    const req = S.mine
      ? api("PUT", "/api/notes/" + S.mine.id, d, { "x-note-token": S.mine.token }).then(() => ({ id: S.mine.id, token: S.mine.token }))
      : api("POST", "/api/notes", d);
    req.then((r) => {
      S.mine = { id: r.id, token: r.token, ...d };
      store.set("lera-card-mine", S.mine);
      storeDraft();
      const confirmation = wish ? "Your birthday wish is on the party table." : "Your memory is on the clue board.";
      setStatus("sign-status", DEMO ? "Your sample note is ready to preview in this tab." : confirmation + " You can edit it here while signing is open.");
      return loadInfo();
    }).catch((err) => setStatus("sign-status", err.message, true))
      .finally(() => { savingNote = false; renderSign(); });
  });

  $("watch").addEventListener("click", () => { signatures.clear(); S.preview = true; S.opened = false; S.solved = false; location.hash = ""; window.scrollTo(0, 0); });
  $("back").addEventListener("click", () => {
    if (S.organizerPreview?.route === organizerRoute) {
      closeOrganizerPreview();
      render();
      $("preview-key").focus();
    } else if (S.organizerPreview) {
      closeOrganizerPreview();
      location.hash = "admin";
      loadAdmin();
    } else {
      location.hash = "sign";
    }
    window.scrollTo(0, 0);
  });

  /* ---------- Organizer ---------- */

  const adminHeaders = () => ({ "x-admin-key": S.adminKey });

  function openOrganizerPreview(info, route) {
    S.organizerPreview = { info, route };
    S.preview = false;
    S.opened = false;
    S.solved = false;
    signatures.clear();
    if (location.hash === route) render();
    else location.hash = route;
    window.scrollTo(0, 0);
    $("open").focus();
  }

  function closeOrganizerPreview() {
    S.organizerPreview = null;
    S.opened = false;
    S.solved = false;
    signatures.clear();
    document.querySelectorAll(".clue-zoom[open]").forEach(dialog => dialog.close());
    $("wall").replaceChildren();
    $("wish-list").replaceChildren();
    $("gift-link").removeAttribute("href");
    $("birthday-video-link").removeAttribute("href");
    updateCredits();
  }

  $("preview-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const passcode = $("preview-key");
    const submit = event.currentTarget.querySelector("button");
    const key = passcode.value.trim();
    passcode.value = "";
    setStatus("preview-status", "");
    submit.disabled = true;
    try {
      const info = await api("GET", "/api/notes", null, { "x-preview-key": key });
      if (!info.preview) throw new Error("This link needs the live organizer preview.");
      if (location.hash === organizerRoute) openOrganizerPreview(info, organizerRoute);
    } catch (error) {
      setStatus("preview-status", error.message, true);
      if (location.hash === organizerRoute) passcode.focus();
    } finally {
      submit.disabled = false;
    }
  });

  // An older cached page can load this script before its new markup arrives.
  if (!$("organizer-preview")) {
    const control = button("btn small", "Preview Lera’s card");
    control.id = "organizer-preview";
    $("download-notes").insertAdjacentElement("afterend", control);
  }
  $("organizer-preview").addEventListener("click", async () => {
    try {
      const info = await api("GET", "/api/notes", null, adminHeaders());
      if (!info.admin) throw new Error("Unlock the organizer page to preview the card.");
      openOrganizerPreview({ ...info, notes: info.notes.filter(note => !note.hidden) }, "#preview");
    } catch (error) {
      setStatus("admin-status", error.message, true);
    }
  });

  function csvCell(value) {
    // Keep spreadsheet apps from evaluating a contributor's text as a formula.
    const plain = /^[\s\uFEFF]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value) ? "'" + value : value;
    return '"' + plain.replace(/"/g, '""') + '"';
  }

  $("download-notes").addEventListener("click", async () => {
    const button = $("download-notes");
    button.disabled = true;
    try {
      const info = await api("GET", "/api/notes", null, adminHeaders());
      if (!info.admin) throw new Error("Unlock the organizer page to download messages.");
      const lines = ["Name,Message", ...info.notes.map(note => [note.name, note.text].map(csvCell).join(","))];
      const file = new Blob(["\uFEFF" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "Lera-birthday-messages.csv";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setStatus("admin-status", "Downloaded " + info.notes.length + (info.notes.length === 1 ? " message." : " messages."));
    } catch (error) {
      setStatus("admin-status", error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  function adminNoteEl(n) {
    const box = el("div", "admin-note" + (n.hidden ? " is-hidden" : ""));
    const kindField = el("label", "field", "Note type");
    const kind = el("select");
    kind.setAttribute("aria-label", "Note type for " + n.name);
    kind.add(new Option("Memory for a clue", "memory"));
    kind.add(new Option("Happy birthday wish", "wish"));
    kind.value = n.kind || "memory";
    kindField.append(kind);
    const name = el("input"); name.type = "text"; name.maxLength = 40; name.value = n.name; name.setAttribute("aria-label", "Name");
    const text = el("textarea"); text.maxLength = 500; text.value = n.text; text.setAttribute("aria-label", "Note from " + n.name);
    const row = el("div", "row");
    const save = el("button", "btn small", "Save"); save.type = "button";
    const hide = el("button", "btn small", n.hidden ? "Show in card" : "Hide from card"); hide.type = "button";
    const del = el("button", "btn small warn", "Delete"); del.type = "button";
    const done = (p, msg) => p.then(() => loadAdmin(msg)).catch((err) => setStatus("admin-status", err.message, true));
    save.addEventListener("click", () => done(api("PUT", "/api/notes/" + n.id, { name: name.value, text: text.value, kind: kind.value }, adminHeaders()), "Saved."));
    hide.addEventListener("click", () => done(api("PUT", "/api/notes/" + n.id, { hidden: !n.hidden }, adminHeaders()), n.hidden ? "Note is back in the card." : "Note hidden."));
    del.addEventListener("click", () => {
      if (del.dataset.armed) return done(api("DELETE", "/api/notes/" + n.id, null, adminHeaders()), "Note deleted.");
      del.dataset.armed = "1"; del.textContent = "Tap again to delete";
      setTimeout(() => { delete del.dataset.armed; del.textContent = "Delete"; }, 4000);
    });
    row.append(save, hide, del);
    box.append(kindField, name, text, row);
    return box;
  }

  function loadAdmin(message) {
    return api("GET", "/api/notes", null, adminHeaders()).then((info) => {
      if (!info.admin) { $("admin-body").hidden = true; setStatus("admin-status", "That key did not work.", true); return; }
      // The card and signer preview use only the public portion of the organizer response.
      S.info = { ...info, notes: info.released ? info.notes.filter((note) => !note.hidden) : [], giftUrl: info.released ? info.giftUrl : "", videoUrl: info.released ? info.videoUrl : "" };
      $("admin-body").hidden = false;
      $("set-released").checked = info.released;
      $("set-signing").checked = info.signingOpen;
      $("set-gift").value = info.giftUrl || "";
      $("set-video").value = info.videoUrl || "";
      const hidden = info.notes.filter((n) => n.hidden).length;
      $("admin-count").textContent = info.notes.length + (info.notes.length === 1 ? " note" : " notes") + (hidden ? " (" + hidden + " hidden)" : "") + ". Signing link: " + location.origin + "/sign";
      $("admin-notes").replaceChildren(...info.notes.map(adminNoteEl));
      setStatus("admin-status", message || "Unlocked.");
    }).catch((err) => setStatus("admin-status", err.message, true));
  }

  $("key-form").addEventListener("submit", (e) => { e.preventDefault(); S.adminKey = $("admin-key").value.trim(); if (S.adminKey) loadAdmin(); });
  $("save-settings").addEventListener("click", () => {
    api("PUT", "/api/settings", { released: $("set-released").checked, signingOpen: $("set-signing").checked, giftUrl: $("set-gift").value.trim(), videoUrl: $("set-video").value.trim() }, adminHeaders())
      .then(() => loadAdmin("Settings saved.")).catch((err) => setStatus("admin-status", err.message, true));
  });

  /* ---------- Routing ---------- */

  function render() {
    const route = location.hash;
    const privatePreview = S.organizerPreview?.route === route;
    const previewAccess = $("preview-access");
    let view = "card";
    if (route === "#sign") view = "sign";
    else if (!privatePreview && (route === "#admin" || route === "#preview")) view = "admin";
    else if (!privatePreview && route === organizerRoute && previewAccess) view = "preview-access";
    if (S.organizerPreview && !privatePreview) closeOrganizerPreview();
    if (view !== "card" || !(S.preview || S.organizerPreview || S.info?.released)) {
      S.preview = false;
      S.opened = false;
      S.solved = false;
      signatures.clear();
    }
    $("sign").hidden = view !== "sign";
    $("admin").hidden = view !== "admin";
    if (previewAccess) previewAccess.hidden = view !== "preview-access";
    $("stage").hidden = view !== "card" || S.opened;
    $("card").hidden = !(view === "card" && S.opened);
    $("back").hidden = !(view === "card" && (S.preview || S.organizerPreview));
    if (S.organizerPreview?.route === organizerRoute) $("back").textContent = "Lock preview";
    else $("back").textContent = S.organizerPreview ? "Back to organizer" : "Back to signing";
    if (view === "card") { updateStage(); if (S.opened) renderCard(); }
    if (view === "sign") renderSign();
  }

  // A draft tied to this note can contain unsaved edits made after submission.
  const pending = store.get("lera-card-draft");
  const saved = pending && pending.noteId === (S.mine?.id || null) ? pending : S.mine || pending;
  if (saved) {
    $("signer-name").value = saved.name || "";
    $("signer-note").value = saved.text || "";
    if (saved.kind || saved.name || saved.text) {
      $(saved.kind === "wish" ? "kind-wish" : "kind-memory").checked = true;
    }
  }
  $("count").textContent = $("signer-note").value.length + " / 500";
  $("demo-bar").hidden = !DEMO;
  window.addEventListener("hashchange", render);
  render();
  loadInfo().then(render);

  // Refresh a sealed cover so a visitor already on the page can see it open.
  let checkingRelease = false;
  function checkRelease() {
    if (checkingRelease || document.visibilityState !== "visible" || S.preview || S.organizerPreview || S.opened || S.info?.released || location.hash) return;
    checkingRelease = true;
    loadInfo().then(render).finally(() => { checkingRelease = false; });
  }
  window.setInterval(checkRelease, 15000);
  document.addEventListener("visibilitychange", checkRelease);
})();
