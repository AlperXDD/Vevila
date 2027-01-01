// Previews never enqueue a download or send the URL to an external service.
let currentPreview = null;
let hlsReady;
function loadHls() {
  if (!hlsReady) hlsReady = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "hls.light.min.js";
    script.onload = () => resolve(window.Hls);
    script.onerror = () => { hlsReady = null; reject(new Error("HLS")); };
    document.head.append(script);
  });
  return hlsReady;
}

function stopPreview() { currentPreview?.stop(); }
window.addEventListener("pagehide", stopPreview);
document.addEventListener("visibilitychange", () => { if (document.hidden) stopPreview(); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && currentPreview) { e.preventDefault(); stopPreview(); }
});

function addPreview(card, src, label, report) {
  if (!src || src.drm || src.item?.kind === "audio" || label === "DASH" ||
      !(src.direct || label === "HLS")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "preview";
  const tag = document.createElement("span");
  tag.textContent = label;
  const icon = document.createElement("b");
  icon.setAttribute("aria-hidden", "true");
  const hint = document.createElement("small");
  btn.append(tag, icon, hint);
  card.querySelector(".mark").replaceWith(btn);
  function state(mode) {
    btn.dataset.mode = mode;
    const closed = mode === "idle";
    btn.setAttribute("aria-pressed", String(!closed));
    btn.title = closed ? "8 saniye önizle" : "Önizlemeyi kapat";
    btn.setAttribute("aria-label", label + " · " + btn.title);
    hint.textContent = closed ? "Önizle" : mode === "loading" ? "Açılıyor…" : "Kapat";
  }
  state("idle");
  btn.onclick = async () => {
    const same = currentPreview?.btn === btn;
    stopPreview();
    if (same) return;
    report("");
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;
    video.preload = "none";
    let hls, deadline, playback;
    const session = {btn, stop};
    currentPreview = session;
    function stop() {
      if (currentPreview !== session) return;
      currentPreview = null;
      clearTimeout(deadline);
      clearTimeout(playback);
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
      card.classList.remove("watching");
      state("idle");
    }
    function fail() {
      if (currentPreview !== session) return;
      stop();
      report("Bu kaynak için önizleme açılamadı.", true);
    }
    deadline = setTimeout(fail, 12000);
    video.addEventListener("error", fail);
    video.addEventListener("ended", stop);
    video.addEventListener("encrypted", fail);
    video.addEventListener("playing", () => {
      if (currentPreview !== session || playback) return;
      clearTimeout(deadline);
      state("playing");
      playback = setTimeout(stop, 8000);
    });
    state("loading");
    btn.prepend(video);
    card.classList.add("watching");
    btn.scrollIntoView({block:"nearest"});
    try {
      if (label === "HLS" && !video.canPlayType("application/vnd.apple.mpegurl")) {
        const Hls = await loadHls();
        if (currentPreview !== session) return;
        if (!Hls?.isSupported()) return fail();
        hls = new Hls({enableWorker:false, startLevel:0, capLevelToPlayerSize:true,
          maxBufferLength:8, maxMaxBufferLength:10, backBufferLength:0,
          maxBufferSize:4*1024*1024, emeEnabled:false});
        hls.on(Hls.Events.ERROR, (_, err) => { if (err.fatal) fail(); });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (currentPreview === session) video.play().catch(fail);
        });
        hls.loadSource(src.url);
        hls.attachMedia(video);
      } else {
        video.src = src.url;
        await video.play();
      }
    } catch { fail(); }
  };
  return btn;
}

// Use only the visible frame of a matching, unprotected player in the active tab.
// Cross-origin canvas restrictions are respected. No images are persisted.
async function fillPosters(tabId, buttons) {
  if (!buttons.size || !chrome.scripting?.executeScript) return;
  try {
    const frames = await chrome.scripting.executeScript({
      target:{tabId, allFrames:true},
      func: () => {
        const frames = [];
        for (const video of document.querySelectorAll("video")) {
          if (frames.length >= 4) break;
          if (video.mediaKeys || video.hasAttribute("data-vevila-drm") ||
              !/^https?:/.test(video.currentSrc) || video.readyState < 2 || !video.videoWidth) continue;
          try {
            const canvas = document.createElement("canvas");
            canvas.width = 224;
            canvas.height = 126;
            const scale = Math.max(224/video.videoWidth, 126/video.videoHeight);
            const w = video.videoWidth*scale, h = video.videoHeight*scale;
            canvas.getContext("2d").drawImage(video,(224-w)/2,(126-h)/2,w,h);
            frames.push([video.currentSrc.split("#")[0],canvas.toDataURL("image/jpeg",0.75)]);
          } catch {}
        }
        return frames;
      }
    });
    for (const frame of frames) for (const [url, data] of frame.result || []) {
      const btn = buttons.get(url);
      if (!btn || !data.startsWith("data:image/jpeg;base64,")) continue;
      const image = document.createElement("img");
      image.src = data;
      image.alt = "";
      btn.prepend(image);
      buttons.delete(url);
    }
  } catch {} // Browser-internal pages and restricted frames have no poster.
}
