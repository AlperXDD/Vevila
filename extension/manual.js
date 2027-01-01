// Shared by the popup and its offline tests. No page script is executed here.
function manualSource(raw, items) {
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  url.hash = "";
  const matches = items.filter(it => {
    try { const original = new URL(it.url); original.hash = ""; return original.href === url.href; }
    catch { return false; }
  });
  const item = matches[0];
  const drm = matches.some(it => it.info?.drm);
  const stream = item?.kind === "stream" || /\.(mpd|m3u8)$/i.test(url.pathname);
  const direct = !stream && !drm && (["video", "audio"].includes(item?.kind) ||
    /\.(mp4|webm|mov|mkv|avi|m4v|mp3|m4a|ogg|wav|flac)$/i.test(url.pathname));
  const heights = [...new Set((item?.info?.variants || []).map(v => v.height)
    .filter(h => Number.isInteger(h) && h > 0 && h <= 16384))].sort((a,b) => b-a);
  return { url: url.href, item, drm, direct, heights };
}

function setupManual(tab, items, describe, report) {
  const source = $("#source"), input = $("#url"), action = $("#action"), quality = $("#quality");
  const options = (el, pairs) => el.replaceChildren(...pairs.map(([value, text]) => new Option(text, value)));
  const page = manualSource(tab.url || "", items);
  if (page) source.add(new Option("Bu sekme · " + (tab.title || page.url), "page"));
  items.forEach((it, i) => {
    const d = describe(it);
    const opt = new Option((i+1) + ". " + d.label + " · " + (it.name || d.text), String(i));
    opt.disabled = !!d.drm;
    source.add(opt);
  });
  const first = items.findIndex(it => !it.info?.drm && it.kind !== "audio");
  source.value = first >= 0 ? String(first) : page ? "page" : "paste";
  const current = () => manualSource(source.value === "paste" ? input.value :
    source.value === "page" ? tab.url : items[Number(source.value)].url, items);
  const toggleQuality = () => { $("#qualityRow").hidden = action.value !== "video"; };
  function refresh() {
    report("");
    input.disabled = $("#urlRow").hidden = source.value !== "paste";
    const src = current();
    $("#save").hidden = !src?.direct;
    $("#start").disabled = busy || !!src?.drm;
    if (src?.drm) report("DRM korumalı içerik indirilemez.", true);
    const choices = src?.direct ? [["direct","Orijinal dosya"]] : [["video","Video ve ses"]];
    if (src?.item?.kind !== "audio") choices.push(["audio","Yalnızca ses"]);
    choices.push(["ask","Uygulamada seç"]);
    options(action, choices);
    const heights = src?.heights.length ? src.heights : [2160,1440,1080,720,480,360];
    options(quality, [["0","Uygulama ayarı"], ...heights.map(h => [String(h),h+"p"])]);
    toggleQuality();
  }
  input.oninput = source.onchange = refresh;
  action.onchange = toggleQuality;
  let busy = false;
  async function start(saveAs) {
    if (busy) return;
    const src = current();
    if (!src) return report("Geçerli bir HTTP veya HTTPS adresi gir.", true);
    if (src.drm || (saveAs && !src.direct)) return report("Bu kaynak için işlem kullanılamıyor.", true);
    busy = true;
    $("#start").disabled = $("#save").disabled = true;
    report("Hazırlanıyor…");
    try {
      if (saveAs) {
        await chrome.downloads.download({url:src.url, saveAs:true, conflictAction:"uniquify"});
        report("İndirme tarayıcıya gönderildi.");
      } else {
        const mode = action.value;
        const linked = !!src.item || src.url === page?.url;
        const r = await chrome.runtime.sendMessage({type:"send", tabId:tab.id, url:src.url,
          referer:linked ? tab.url : "", title:linked ? tab.title : "", mode,
          height:mode === "video" ? Number(quality.value) : 0});
        if (!r?.ok) throw new Error();
        report(mode === "ask" ? "Trawlper’da açıldı." : "Trawlper’a gönderildi.");
      }
    } catch {
      report(saveAs ? "Kayıt iptal edildi veya başlatılamadı." : "Gönderilemedi. Trawlper’ı açıp tekrar dene.", true);
    } finally {
      busy = false;
      $("#start").disabled = !!current()?.drm;
      $("#save").disabled = false;
    }
  }
  $("#manual").onsubmit = e => { e.preventDefault(); return start(false); };
  $("#save").onclick = () => start(true);
  refresh();
  return index => {
    source.value = String(index);
    refresh();
    action.focus();
    $("#manual").scrollIntoView({block:"nearest"});
  };
}
