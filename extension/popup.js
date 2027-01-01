const $ = (s) => document.querySelector(s);
const fmt = (n) => { if (!n) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return n.toFixed(i ? 1 : 0).replace(".", ",") + " " + u[i]; };
const dur = (s) => { if (!s) return ""; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} sa ${m} dk` : m ? `${m} dk ${s % 60} sn` : `${s} sn`; };

function describe(it) {
  const host = (() => { try { return new URL(it.url).hostname; } catch { return ""; } })();
  const i = it.info;
  if (it.kind === "stream" && i) {
    if (i.drm) return { label: i.kind === "dash" ? "DASH" : "HLS", text: "Korumalı (DRM), indirilemez", drm: true };
    const parts = [i.height ? i.height + "p" : "", i.live ? "canlı" : dur(i.duration), i.size ? "~" + fmt(i.size) : "", i.variants?.length > 1 ? i.variants.length + " kalite" : ""];
    return { label: i.kind === "dash" ? "DASH" : "HLS", text: parts.filter(Boolean).join(" · ") || host };
  }
  const label = it.kind === "stream" ? (/\.mpd/i.test(it.url) ? "DASH" : "HLS") : (it.ext || it.kind).slice(0, 4).toUpperCase();
  return { label, text: [fmt(it.size), host].filter(Boolean).join(" · ") };
}

(async () => {
  $("#refresh").onclick = () => location.reload();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const report = (text, bad = false) => {
    $("#result").textContent = text;
    $("#result").classList.toggle("bad", bad);
  };
  const state = await chrome.runtime.sendMessage({ type: "state", tabId: tab.id }).catch(() => null);
  const s = state?.items ? state : {ok:false,items:[]};
  const st = $("#st");
  st.classList.toggle("on", s.ok);
  st.querySelector("span").textContent = s.ok ? "Bağlı" : "Çevrimdışı";
  $("#off").hidden = s.ok;
  // genel anahtar, site gizliyse onu da geri açıyor
  const pc = await chrome.storage.local.get(["panelOff", "panelHide"]);
  const ph = (pc.panelHide || []).filter((h) => s.host && (s.host === h || s.host.endsWith("." + h)));
  $("#panel").checked = !pc.panelOff && !ph.length;
  $("#phost").textContent = ph.length ? "bu sitede gizli" : "";
  $("#panel").onchange = async (e) => {
    if (e.target.checked) await chrome.storage.local.set({ panelOff: false, panelHide: (pc.panelHide || []).filter((h) => !ph.includes(h)) });
    else await chrome.storage.local.set({ panelOff: true });
    $("#phost").textContent = "";
  };
  if (s.ok && s.host) {
    $("#site").hidden = false;
    $("#host").textContent = s.host;
    $("#skip").checked = s.skip;
    $("#skip").onchange = (e) => chrome.runtime.sendMessage({ type: "site", host: s.host, skip: e.target.checked });
  }
  // akışlar önce, sonra büyükten küçüğe
  const items = s.items.sort((a, b) => (b.kind === "stream") - (a.kind === "stream") || (b.info?.size || b.size || 0) - (a.info?.size || a.size || 0));
  const choose = setupManual(tab, items, describe, report);
  const editor = $("#editor"), settings = $("#settings");
  function expand(panel) {
    const open = !panel.open;
    editor.open = settings.open = false;
    panel.open = open;
  }
  for (const [panel, btn] of [[editor, $("#paste")],[settings, $("#settingsBtn")]]) {
    panel.ontoggle = () => btn.setAttribute("aria-expanded", String(panel.open));
    btn.onclick = () => {
      expand(panel);
      if (panel === editor && panel.open) {
        choose("paste");
        $("#url").focus();
      }
    };
  }
  $("#cnt").textContent = items.length;
  const list = $("#list");
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Videoyu oynatıp Yenile’ye bas veya bağlantıyı ekle.";
    list.append(empty);
  }
  const previews = new Map();
  for (const it of items) {
    const d = describe(it);
    const src = manualSource(it.url, items);
    const card = document.createElement("li");
    card.innerHTML = `<div class="info">
      <div class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1.5-.87l14 8a1 1 0 0 1 0 1.74l-14 8A1 1 0 0 1 6 20Z"/></svg><span></span></div>
      <div class="copy"><h2></h2><div class="meta"></div></div></div>`;
    const heading = card.querySelector("h2");
    heading.textContent = (it.kind === "stream" ? tab.title : it.name) || it.name || tab.title || "Medya";
    heading.title = heading.textContent;
    card.querySelector(".mark span").textContent = d.label;
    const meta = card.querySelector(".meta");
    meta.textContent = d.text;
    list.append(card);
    if (d.drm || !src || src.drm) {
      meta.classList.add("drm");
      meta.textContent = !src ? "Kaynak kullanılamıyor." : "DRM korumalı içerik indirilemez.";
      continue;
    }
    const preview = addPreview(card, src, d.label, report);
    if (preview) previews.set(src.url, preview);
    const controls = document.createElement("div");
    controls.className = "controls";
    controls.innerHTML = `<select aria-label="İndirme türü" class="mode"></select>
      <select aria-label="En yüksek çözünürlük" class="resolution"></select>
      <button class="p"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>İndir</button>`;
    card.append(controls);
    const mode = controls.querySelector(".mode"), resolution = controls.querySelector(".resolution");
    const btn = controls.querySelector("button");
    if (src.direct) {
      mode.add(new Option("Vevila ile", "direct"));
      mode.add(new Option("Tarayıcıya kaydet", "browser"));
      if (!s.ok) mode.value = "browser";
    } else mode.add(new Option("Video ve ses", "video"));
    if (it.kind !== "audio") mode.add(new Option("Yalnızca ses", "audio"));
    mode.add(new Option("Uygulamada seç", "ask"));
    const heights = src.heights.length ? src.heights : it.info?.height ? [it.info.height] : [];
    if (!heights.length) resolution.add(new Option("Otomatik", "0"));
    heights.forEach(h => resolution.add(new Option(h+"p", String(h))));
    mode.onchange = () => {
      resolution.hidden = mode.value !== "video";
      btn.lastChild.textContent = mode.value === "browser" ? "Kaydet…" : mode.value === "ask" ? "Aç" : "İndir";
    };
    mode.onchange();
    btn.onclick = async () => {
      const method = mode.value;
      btn.disabled = mode.disabled = resolution.disabled = true;
      report("Hazırlanıyor…");
      try {
        if (method === "browser") {
          await chrome.downloads.download({url:src.url, saveAs:true, conflictAction:"uniquify"});
          report("Tarayıcıya gönderildi.");
        } else {
          await dispatch({type:"send", tabId:tab.id, url:src.url, referer:tab.url, title:tab.title,
            mode:method, height:method === "video" ? Number(resolution.value) : 0});
        }
      } catch {
        report("Kayıt iptal edildi veya başlatılamadı.", true);
      } finally {
        btn.disabled = mode.disabled = resolution.disabled = false;
      }
    };
  }
  void fillPosters(tab.id, previews);
  async function dispatch(message) {
    const r = await chrome.runtime.sendMessage(message).catch(() => null);
    if (r?.ok) report("Vevila’ya gönderildi.");
    else report("Gönderilemedi. Vevila’yı açıp tekrar dene.", true);
  }
  $("#page").onclick = () => dispatch({type:"send", tabId:tab.id, url:tab.url, referer:tab.url, title:tab.title});
  $("#grab").onclick = () => dispatch({type:"grab", tabId:tab.id});
})();
