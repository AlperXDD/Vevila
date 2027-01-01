// her videonun üstüne İndir düğmesi ve kalite paneli. youtube'da oynatıcı altındaki düğme de duruyor
(() => {
  // eklenti yenilenince tekrar enjekte ediliyor, eskisi kendini kapatsın
  const ME = Symbol("vevila");
  window.__vevilaPanel = ME;
  const alive = () => window.__vevilaPanel === ME && !!chrome.runtime?.id;
  const HOST = location.hostname.replace(/^www\./, "").toLowerCase();
  const MIN_W = 480, MIN_H = 270, IDLE = 2500;
  const cfg = { off: false, hide: [] };
  const hiddenHere = () => cfg.off || cfg.hide.some((h) => HOST === h || HOST.endsWith("." + h));
  chrome.storage.local.get(["panelOff", "panelHide"]).then((s) => { cfg.off = !!s.panelOff; cfg.hide = s.panelHide || []; }).catch(() => {});
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== "local") return;
    if (c.panelOff) cfg.off = !!c.panelOff.newValue;
    if (c.panelHide) cfg.hide = c.panelHide.newValue || [];
    if (hiddenHere()) close(true);
  });

  const ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-5-5m5 5 5-5M5 21h14"/></svg>';
  const CSS = `
    :host { all: initial; position: fixed; pointer-events: none; z-index: 2147483647; top: 0; left: 0; display: none; font: 13px/1.35 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
      --bg: #f8f6f1; --sf1: #ece8e0; --line: #d8d3c8; --ink: #1a1814; --tx2: #6b665c; --tx3: #8c867c; --sig: #ab4300; --ok: #2d7a4b; --bad: #c2341d; --mono: "Cascadia Mono", Consolas, monospace; }
    @media (prefers-color-scheme: dark) { :host { --bg: #1c1a16; --sf1: #2a2722; --line: #36322b; --ink: #ede9e0; --tx2: #a29c90; --tx3: #7a746a; --sig: #ffab69; --ok: #5fb37e; --bad: #f06a52; } }
    * { box-sizing: border-box; margin: 0; }
    button { font: inherit; color: inherit; border: 0; background: none; cursor: pointer; }
    .b, .m { pointer-events: auto; }
    .b { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px 0 10px; border-radius: 6px; background: #ff9138; color: #301605; font-weight: 600; font-size: 12.5px;
      box-shadow: 0 1px 2px rgb(0 0 0 / .25), 0 4px 12px rgb(0 0 0 / .18); opacity: 0; transform: translateY(-2px); transition: opacity 140ms ease-out, transform 140ms ease-out, filter 100ms; }
    :host(.on) .b { opacity: 1; transform: none; }
    .b:hover { filter: brightness(.9); }
    .b:focus-visible, .r:focus-visible, .x:focus-visible { outline: 2px solid var(--sig); outline-offset: 2px; }
    .m { position: absolute; top: 36px; right: 0; width: 290px; max-height: 360px; overflow: auto; background: var(--bg); color: var(--ink); border: 1px solid var(--line); border-radius: 8px;
      box-shadow: 0 8px 28px rgb(0 0 0 / .28); padding: 4px; display: none; }
    :host(.open) .m { display: block; animation: in 140ms ease-out; }
    @keyframes in { from { opacity: 0; transform: translateY(-4px); } }
    @media (prefers-reduced-motion: reduce) { .b, :host(.open) .m { transition: none; animation: none; } }
    .r { width: 100%; display: flex; align-items: center; gap: 10px; padding: 7px 8px; border-radius: 5px; text-align: left; }
    .r:hover, .r:focus-visible { background: var(--sf1); }
    .q { min-width: 46px; font: 700 11px var(--mono); color: var(--sig); }
    .t { flex: 1; min-width: 0; }
    .t b { display: block; font-weight: 560; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .t small { display: block; color: var(--tx3); font: 11px var(--mono); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sep { height: 1px; background: var(--line); margin: 4px 2px; }
    .msg { padding: 10px; color: var(--tx2); }
    .msg.bad { color: var(--bad); }
    .msg.ok { color: var(--ok); font-weight: 600; }
    .x { width: 100%; padding: 6px 8px; border-radius: 5px; color: var(--tx3); font-size: 11.5px; text-align: left; }
    .x:hover { background: var(--sf1); color: var(--tx2); }
  `;

  let root, sh, btn, menu, cur = null, idleT = 0, placementTimer = 0, open = false, over = false;
  const idle = () => {
    clearTimeout(idleT);
    idleT = setTimeout(() => { if (!open && !over) close(true); }, IDLE);
  };
  function ensure() {
    if (root?.isConnected) return;
    root = document.createElement("vevila-panel");
    sh = root.attachShadow({ mode: "closed" });
    sh.innerHTML = `<style>${CSS}</style><button class="b" aria-haspopup="menu" aria-expanded="false" title="Vevila ile indir">${ICON}<span>İndir</span></button><div class="m" role="menu"></div>`;
    btn = sh.querySelector(".b");
    menu = sh.querySelector(".m");
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); open ? close() : openMenu(); });
    // fare düğmede kıpırdamadan dursa da gizlenmesin
    root.addEventListener("mouseenter", () => { over = true; clearTimeout(idleT); });
    root.addEventListener("mouseleave", () => { over = false; idle(); });
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { close(); btn.focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const rows = [...sh.querySelectorAll(".r, .x")];
        const i = rows.indexOf(sh.activeElement);
        rows[(i + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length]?.focus();
        e.preventDefault();
      }
    });
    (document.fullscreenElement || document.documentElement).appendChild(root);
  }

  const MINI = "ytd-miniplayer, .ytp-player-minimized, .ytp-miniplayer-ui, .ytp-modestbranding.ytp-player-minimized, [data-miniplayer='true'], .mini-player, .miniplayer, .video-js.vjs-picture-in-picture";
  const CONTROL = "button, a[href], input, select, textarea, [role=button], [role=slider], [role=menuitem], [role=link], [aria-haspopup], [aria-controls], [title], [tabindex='0'], .ytp-button, .vjs-control, .plyr__control";
  function eligible(v, r) {
    if (!v.isConnected || v.closest(MINI) || v === document.pictureInPictureElement) return false;
    if (r.width < MIN_W || r.height < MIN_H || r.top < -4) return false;
    const visibleWidth = Math.min(r.right, innerWidth) - Math.max(0, r.left);
    const visibleHeight = Math.min(r.bottom, innerHeight) - Math.max(0, r.top);
    if (visibleWidth < MIN_W || visibleHeight < 220) return false;
    const style = getComputedStyle(v);
    return style.visibility === "visible" && Number(style.opacity) > 0;
  }

  function unobstructed(v, left, top, w) {
    // Check the corners and centre, including controls hidden under our shadow host.
    for (const x of [left + 2, left + w / 2, left + w - 2]) {
      for (const y of [top + 2, top + 15, top + 28]) {
        const stack = document.elementsFromPoint(x, y);
        let surface = false;
        for (const node of stack) {
          if (node === root) continue;
          if (node === v) { surface = true; break; }
          if (node.tagName === "VIDEO") return false;
          if (node.contains(v)) {
            if (node === v.parentElement && getComputedStyle(v).pointerEvents === "none") surface = true;
            break;
          }
          const control = node.closest(CONTROL);
          if (control && !control.contains(v)) return false;
          const box = node.getBoundingClientRect();
          if (box.width <= 180 && box.height <= 100) return false;
          if (getComputedStyle(node).position === "fixed") return false;
        }
        if (!surface) return false;
      }
    }
    return true;
  }

  function place() {
    clearTimeout(placementTimer);
    if (!cur || !root) return;
    const r = cur.getBoundingClientRect();
    if (!alive() || hiddenHere() || document.hidden || document.fullscreenElement ||
        document.getElementById("vevila-yt-btn") || !eligible(cur, r)) return close(true);
    const w = btn.offsetWidth || 80;
    const right = Math.min(innerWidth, r.right) - w - 14;
    const left = Math.max(0, r.left) + 14;
    const top = Math.max(0, r.top) + 60;
    // Reserve the top strip for close, PiP and site controls. Keep the bottom bar clear.
    const choices = [[right, top], [left, top], [(right + left) / 2, top], [right, top + 46]];
    const spot = choices.find(([x,y]) => unobstructed(cur, x, y, w));
    if (!spot) return close(true);
    const [x,y] = spot;
    root.style.left = x + "px";
    root.style.top = y + "px";
    menu.style.right = "auto";
    menu.style.left = (Math.max(6, Math.min(innerWidth - 296, x + w - 290)) - x) + "px";
    menu.style.maxHeight = Math.min(360, innerHeight - y - 44) + "px";
    placementTimer = setTimeout(place, 180);
  }
  function show(v) {
    ensure();
    if (cur !== v) { cur = v; if (open) close(); }
    root.style.display = "block";
    clearTimeout(placementTimer);
    place();
    if (!cur) return;
    if (!root.classList.contains("on")) {
      void root.offsetWidth; // geçiş başlasın diye reflow. rAF arka plan sekmesinde kısılıyor
      root.classList.add("on");
    }
    idle();
  }

  function close(all = false) {
    open = false;
    if (!root) return;
    root.classList.remove("open");
    btn?.setAttribute("aria-expanded", "false");
    if (all) {
      root.classList.remove("on");
      root.style.display = "none";
      clearTimeout(placementTimer);
      over = false;
      clearTimeout(idleT);
      cur = null;
    } else {
      idle();
    }
  }

  function videoAt(x, y) {
    for (const v of document.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width >= MIN_W && r.height >= MIN_H && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return v;
    }
    return null;
  }

  let lastMove = 0;
  addEventListener("mousemove", (e) => {
    const t = performance.now();
    if (t - lastMove < 100) return;
    lastMove = t;
    if (!alive()) return close(true);
    // youtube izleme sayfasında oynatıcı altındaki düğme var, ikincisi gereksiz
    if (open) return;
    if (hiddenHere() || document.getElementById("vevila-yt-btn")) return close(true);
    if (document.fullscreenElement) return close(true);
    if (root && e.composedPath().includes(root)) return;
    const v = videoAt(e.clientX, e.clientY);
    if (v) show(v);
    else if (!over) close(true);
  }, { passive: true, capture: true });
  addEventListener("scroll", () => { if (cur && !open) close(true); }, true);
  addEventListener("resize", () => { if (cur) close(true); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) close(true); });
  document.addEventListener("fullscreenchange", () => close(true));
  addEventListener("pointerdown", (e) => { if (open && !e.composedPath().includes(root)) close(); }, true);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function message(text, kind = "") {
    menu.replaceChildren(el("div", "msg " + kind, text));
  }

  async function openMenu() {
    if (!cur) return;
    open = true;
    clearTimeout(idleT);
    root.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    message("Kaynaklar aranıyor…");
    const v = cur;
    const r = await chrome.runtime.sendMessage({ type: "sources", src: v.currentSrc || v.src || "", drm: v.getAttribute("data-vevila-drm") === "1", title: document.title }).catch(() => null);
    if (!open || cur !== v) return;
    if (!r) return message("Eklentiye ulaşılamadı. Sayfayı yenileyip yeniden dene.", "bad");
    if (!r.ok) return message("Vevila kapalı. Uygulamayı aç, sonra yeniden dene.", "bad");
    menu.replaceChildren();
    if (r.drm && !r.rows.some((x) => !x.page)) menu.append(el("div", "msg bad", "Bu video korumalı (DRM), indirilemez."));
    let pageDone = false;
    for (const row of r.rows) {
      if (row.page && !pageDone && menu.childElementCount) menu.append(el("div", "sep"));
      if (row.page) pageDone = true;
      if (row.page && r.drm && !r.rows.some((x) => !x.page)) continue;
      const b = el("button", "r");
      b.setAttribute("role", "menuitem");
      const t = el("span", "t");
      t.append(el("b", null, row.label), el("small", null, row.sub || ""));
      b.append(el("span", "q", row.q || "↓"), t);
      b.onclick = () => send(row);
      menu.append(b);
    }
    if (!r.drm && !r.rows.some((x) => !x.page)) {
      // sadece sayfa satırı var, kaynak ağda daha görünmedi
      const mse = /^blob:/.test(v.currentSrc || v.src || "");
      menu.prepend(el("div", "msg", mse
        ? "Bu video parça parça yükleniyor ve listesi henüz yakalanmadı. Videoyu başa sarıp oynat, sonra yeniden aç. Olmazsa sayfayı Vevila'da aç."
        : "Bu videonun kaynağı henüz görünmedi. Videoyu birkaç saniye oynat, sonra yeniden aç."));
    }
    menu.append(el("div", "sep"));
    const x = el("button", "x", "Bu sitede düğmeyi gösterme");
    x.setAttribute("role", "menuitem");
    x.onclick = async () => {
      const s = await chrome.storage.local.get("panelHide").catch(() => ({}));
      await chrome.storage.local.set({ panelHide: [...new Set([...(s.panelHide || []), HOST])] });
      close(true);
    };
    menu.append(x);
    sh.querySelector(".r, .x")?.focus();
  }

  async function send(row) {
    message("Gönderiliyor…");
    const r = await chrome.runtime.sendMessage({ type: "panelSend", row, title: document.title }).catch(() => null);
    if (!open) return;
    if (r?.ok) {
      message(row.mode === "ask" ? "Vevila'da açıldı" : "İndirme başladı", "ok");
      setTimeout(() => close(true), 1200);
    } else {
      message("Vevila kapalı. Uygulamayı aç, sonra yeniden dene.", "bad");
    }
  }
})();
