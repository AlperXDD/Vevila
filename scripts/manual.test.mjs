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
