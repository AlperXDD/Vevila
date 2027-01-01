import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
const read = name => readFileSync(new URL("../extension/" + name, import.meta.url), "utf8");
const items = [
  {kind:"stream", url:"https://cdn.test/list.m3u8?sig=abc", info:{variants:[720,1080,720].map(height=>({height}))}},
  {kind:"video", url:"https://cdn.test/file.mp4?x=1"},
  {kind:"stream", url:"https://cdn.test/locked.mpd", info:{drm:true}},
];
function fixture(ok=true) {
  const els = {}, sent = [], saved = [];
  const $ = id => els[id] ??= {
    value:"", options:[], add(o){this.options.push(o);},
    replaceChildren(...opts){this.options=opts; this.value=opts[0]?.value;},
    focus(){}, scrollIntoView(){}
  };
  const ctx = vm.createContext({URL, $, Option:class {constructor(text,value){Object.assign(this,{text,value});}},
    chrome:{runtime:{async sendMessage(m){sent.push(m); return {ok};}},
      downloads:{async download(m){saved.push(m); return 1;}}}});
  vm.runInContext(read("manual.js"),ctx);
  const choose = ctx.setupManual({id:5,url:"https://page.test/",title:"Demo"},items,()=>({label:"Video"}),(text,bad)=>{ctx.report={text,bad};});
  const submit = () => $("#manual").onsubmit({preventDefault(){}});
  return {$, ctx, choose, sent, saved, submit};
}
test("rejects unsafe input and protected streams",async()=>{
  const {ctx}=fixture();
  for (const v of ["file:///x","blob:abc","javascript:void(0)","https://u:p@x.test","bad"]) assert.equal(ctx.manualSource(v,items),null);
  const protectedItem=ctx.manualSource(items[2].url+"#x",items);
  assert.ok(protectedItem.drm && !protectedItem.direct);
});
test("selecting quality preserves the signed URL and sends a single request",async()=>{
  const {$,sent,submit}=fixture();
  assert.equal($("#quality").options.map(o=>o.value).join(","),"0,1080,720");
  $("#quality").value="720";
  await Promise.all([submit(),submit()]);
  assert.equal(sent.length,1);
  assert.equal(sent[0].url,items[0].url);
  assert.equal(sent[0].height,720);
  assert.equal(sent[0].mode,"video");
});
test("Save As uses browser downloads without contacting desktop",async()=>{
  const {$,choose,saved,sent}=fixture();
  choose(1);
  assert.equal($("#save").hidden,false);
  await $("#save").onclick();
  assert.equal(saved[0].url,items[1].url);
  assert.equal(saved[0].saveAs,true);
  assert.equal(sent.length,0);
  choose(0);
  assert.equal($("#save").hidden,true);
});
test("pasted URL does not leak the active tab, audio ignores quality",async()=>{
  const {$,sent,submit,ctx}=fixture(false);
  $("#source").value="paste";
  $("#url").value="https://example.test/v";
  $("#url").oninput();
  $("#action").value="audio";
  await submit();
  assert.equal(sent[0].referer,"");
  assert.equal(sent[0].title,"");
  assert.equal(sent[0].mode,"audio");
  assert.equal(sent[0].height,0);
  assert.equal(ctx.report.bad,true);
  assert.equal($("#start").disabled,false);
});
test("background forwards quality, rejects DRM, and reports failure",async()=>{
  let listener, request;
  const ctx=vm.createContext({chrome:{runtime:{onMessage:{addListener(f){listener=f;}}}},
    itemFor:async(_,url)=>items.find(i=>i.url===url),sendUrl:async(url,args)=>{request={url,args};return false;}});
  const code=read("background.js");
  vm.runInContext(code.slice(code.lastIndexOf("chrome.runtime.onMessage.addListener")),ctx);
  const send=url=>new Promise(resolve=>listener({type:"send",tabId:5,url,mode:"video",height:720},{},resolve));
  assert.equal((await send(items[0].url)).ok,false);
  assert.equal(request.args.height,720);
  request=null;
  assert.equal((await send(items[2].url)).ok,false);
  assert.equal(request,null);
});

test("browser capture follows the desktop switch on consecutive downloads", async () => {
  let enabled = false;
  const code = read("background.js");
  const ctx = vm.createContext({
    chrome: {runtime: {id: "extension"}, storage: {local: {async set() {}}}},
    APP: "http://localhost", BROWSER: "test", VERSION: "test", URL,
    lastPoll: Date.now(), cfgReady: Promise.resolve(), urlHdr: new Map(), postBody: new Map(),
    alive: {intercept: true, known: true, ok: true, at: Date.now(), skip: [], exts: []},
    fetch: async () => ({json: async () => ({app: "Vevila", intercept: enabled})})
  });
  vm.runInContext(code.slice(code.indexOf("function adopt("), code.indexOf("async function native("))
    + code.slice(code.indexOf("const hostOf ="), code.indexOf("async function takeOver(")), ctx);
  const item = {url: "https://example.test/file.zip", totalBytes: 2000000};
  assert.equal(await ctx.decide(item), null);
  enabled = true;
  assert.equal((await ctx.decide(item)).mode, "direct");
  enabled = false;
  assert.equal(await ctx.decide(item), null);
});

test("previews are opt-in, muted, exclusive, and expire after eight seconds", async () => {
  const timers = new Map(), handlers = {}, videos = [];
  let button;
  const ctx = vm.createContext({
    window:{addEventListener(k,fn){handlers[k]=fn;}},
    document:{addEventListener(){},createElement(kind){
      const el = {dataset:{}, setAttribute(){}, addEventListener(k,f){this[k]=f;},
        append(){}, prepend(){}, scrollIntoView(){}, removeAttribute(){}, remove(){this.removed=true;},
        pause(){}, load(){}, async play(){this.playing();}};
      if (kind === "video") videos.push(el);
      return el;
    }},
    setTimeout(f,ms){timers.set(ms,f);return ms;}, clearTimeout(ms){timers.delete(ms);}
  });
  vm.runInContext(read("preview.js"),ctx);
  const card = {classList:{add(){},remove(){}},querySelector(){return {replaceWith(el){button=el;}};}};
  const src = {url:"https://example.test/v.mp4?signature=test",direct:true,item:{kind:"video"}};
  for (const blocked of [{...src,drm:true},{...src,item:{kind:"audio"}},null])
    assert.equal(ctx.addPreview(card,blocked,"MP4",()=>{}),undefined);
  const first=ctx.addPreview(card,src,"MP4",()=>{});
  const second=ctx.addPreview(card,src,"MP4",()=>{});
  assert.equal(videos.length,0);
  await first.onclick();
  assert.equal(videos[0].src,src.url);
  assert.equal(videos[0].muted,true);
  await second.onclick();
  assert.ok(videos[0].removed);
  timers.get(8000)();
  assert.ok(videos[1].removed);
  assert.equal(timers.size,0);
  await button.onclick();
  handlers.pagehide();
  assert.ok(videos[2].removed);
});

function overlayFixture() {
  const code=read("panel.js");
  const video={isConnected:true,closest:()=>null};
  const ctx=vm.createContext({
    document:{pictureInPictureElement:null,elementsFromPoint:()=>[video]},
    innerWidth:1280, innerHeight:720,
    getComputedStyle:()=>({visibility:"visible",opacity:"1",pointerEvents:"auto",position:"static"}),
    root:{}, MIN_W:480,MIN_H:270
  });
  vm.runInContext(code.slice(code.indexOf("  const MINI ="),code.indexOf("  function place()")),ctx);
  const rect={left:0,top:0,right:960,bottom:540,width:960,height:540};
  return {ctx,video,rect};
}
test("small, mini, clipped and picture-in-picture players stay clear",()=>{
  const {ctx,video,rect}=overlayFixture();
  assert.ok(ctx.eligible(video,rect));
  assert.equal(ctx.eligible(video,{...rect,width:400,height:225}),false);
  assert.equal(ctx.eligible(video,{...rect,top:-220}),false);
  ctx.document.pictureInPictureElement=video;
  assert.equal(ctx.eligible(video,rect),false);
  ctx.document.pictureInPictureElement=null;
  video.closest=()=>({});
  assert.equal(ctx.eligible(video,rect),false);
});
test("overlay avoids interactive controls under its own shadow host",()=>{
  const {ctx,video}=overlayFixture();
  const control={closest(){return this;},contains(){return false;}};
  ctx.document.elementsFromPoint=(x,y)=> x>800 && y<100 ? [ctx.root,control,video] : [video];
  assert.equal(ctx.unobstructed(video,840,60,80),false);
  assert.equal(ctx.unobstructed(video,14,60,80),true);
  ctx.document.elementsFromPoint=()=>[];
  assert.equal(ctx.unobstructed(video,14,60,80),false);
});
