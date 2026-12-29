import test from "node:test";
import assert from "node:assert/strict";
import {createCommunication} from "../browser/communication.mjs";

// Deterministic browser API fixtures; tests never request real device access.
class Element extends EventTarget{
  constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.disabled=false;this._text="";}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join("");}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this._text="";this.children=nodes;}
  setAttribute(k,v){this.attributes[k]=String(v);}
  click(){if(!this.disabled&&!this.hidden)this.onclick?.();}
  play(){return Promise.resolve();}
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function fixture(options={}){
  const document=new EventTarget();document.hidden=false;document.createElement=tag=>new Element(tag);document.createElementNS=(_,tag)=>new Element(tag);
  globalThis.document=document;
  const lifecycle=new EventTarget();
  globalThis.addEventListener=lifecycle.addEventListener.bind(lifecycle);
  globalThis.removeEventListener=lifecycle.removeEventListener.bind(lifecycle);
  const recs=[],utterances=[],sent=[];let cancelled=0,stops=0;
  class FakeRecognition{
    static available=async opts=>{assert.equal(opts.processLocally,true);return options.recognitionAvailable??"available";};
    constructor(){recs.push(this);}
    start(){assert.equal(this.processLocally,true);this.started=true;}
    abort(){this.aborted=true;}
  }
  class FakeUtterance{constructor(text){this.text=text;}}
  globalThis.SpeechRecognition=options.unsupported?undefined:FakeRecognition;
  globalThis.webkitSpeechRecognition=undefined;
  globalThis.SpeechSynthesisUtterance=FakeUtterance;
  globalThis.speechSynthesis={
    getVoices:()=>[{name:"Remote",lang:"es-ES",voiceURI:"remote",localService:false},...options.onlyRemote?[]:[{name:"Local",lang:"es-EC",voiceURI:"local",localService:true}]],
    speak:u=>utterances.push(u),cancel:()=>cancelled++
  };
  const track=new EventTarget();track.readyState="live";track.stopped=false;track.stop=()=>{track.stopped=true;track.readyState="ended";};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};let resolveDisplay;
  const displayCalls=[];
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:options.unsupported?{}:{getDisplayMedia:opts=>{displayCalls.push(opts);if(options.deferDisplay)return new Promise(r=>resolveDisplay=r);return Promise.resolve(stream);}}}});
  const ui=createCommunication({
    send:text=>{sent.push(text);return options.sendReject?false:true;},
    getPreferences:()=>({voiceLang:"es-EC",voiceRate:1,voiceURI:"local"}),
    onTranscript:t=>t.replace("hola","Hola"),
    stopGeneration:()=>stops++
  });
  const buttons=()=>{const found=[];const walk=n=>{if(n.tagName==="button")found.push(n);n.children.forEach(walk);};walk(ui.element);return found;};
  const get=text=>buttons().find(b=>b.textContent===text);
  const result=phrase=>recs.at(-1).onresult?.({resultIndex:0,results:[Object.assign([{transcript:phrase}],{isFinal:true})]});
  return {ui,recs,utterances,sent,track,stream,displayCalls,get,result,document,lifecycle,resolveDisplay:()=>resolveDisplay?.(stream),cancelled:()=>cancelled,stops:()=>stops};
}
test("requires explicit call gesture, local recognition and local voice, then alternates listening and speaking",async()=>{
  const f=fixture();assert.equal(f.recs.length,0);assert.equal(f.displayCalls.length,0);
  f.get("Iniciar llamada").click();await delay(0);assert.equal(f.ui.active,true);
  assert.equal(f.recs.length,1);f.result("hola Nexus");assert.deepEqual(f.sent,["Hola Nexus"]);assert(f.recs[0].aborted);
  f.ui.receive("Hola.");assert.equal(f.utterances.length,1);assert.equal(f.utterances[0].voice.localService,true);assert.equal(f.recs.length,1);
  f.utterances[0].onend();await delay(430);assert.equal(f.recs.length,2);assert.equal(f.recs[1].started,true);
  f.ui.dispose();assert(f.recs[1].aborted);assert.equal(f.ui.active,false);
});
test("microphone mute aborts listening, unmute restarts, ending suppresses further work",async()=>{
  const f=fixture();f.get("Iniciar llamada").click();await delay(0);
  f.get("Silenciar micrófono").click();assert(f.recs[0].aborted);assert.equal(f.get("Activar micrófono").attributes["aria-pressed"],"true");
  f.get("Activar micrófono").click();assert.equal(f.recs.length,2);
  f.result("hola");f.get("Finalizar llamada").click();
  assert.equal(f.stops(),1);assert.equal(f.ui.active,false);f.ui.receive("tarde");assert.equal(f.utterances.length,0);
  f.ui.dispose();
});
test("screen preview uses video only and stops all tracks, including browser termination",async()=>{
  const f=fixture();f.get("Compartir pantalla").click();await delay(0);
  assert.equal(f.displayCalls.length,1);assert.equal(f.displayCalls[0].audio,false);assert.equal(f.ui.sharing,true);
  f.track.dispatchEvent(new Event("ended"));assert.equal(f.ui.sharing,false);assert(f.track.stopped);
  f.ui.dispose();
});
test("late screen permission result after leaving stops the stream",async()=>{
  const f=fixture({deferDisplay:true});f.get("Compartir pantalla").click();assert(f.ui.sharing);
  f.ui.dispose();f.resolveDisplay();await delay(0);
  assert.equal(f.ui.sharing,false);assert(f.track.stopped);
});
test("unsupported browser and missing local voice never prompt or use online recognition",async()=>{
  let f=fixture({unsupported:true});assert(f.get("Iniciar llamada").disabled);assert(f.get("Compartir pantalla").disabled);f.ui.dispose();
  f=fixture({onlyRemote:true});f.get("Iniciar llamada").click();await delay(0);assert.equal(f.recs.length,0);assert.equal(f.ui.active,false);f.ui.dispose();
});
test("leaving foreground stops recognition and screen is stopped on dispose",async()=>{
  const f=fixture();f.get("Iniciar llamada").click();await delay(0);f.get("Compartir pantalla").click();await delay(0);
  f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));
  assert(f.recs[0].aborted);assert(!f.ui.active);f.ui.dispose();assert(f.track.stopped);
});
test("rejected chat does not create a spoken result and disposal cancels scheduled retries",async()=>{
  const f=fixture({sendReject:true});f.get("Iniciar llamada").click();await delay(0);f.result("hola");
  f.ui.receive("ignored");assert.equal(f.utterances.length,0);f.ui.dispose();assert.equal(f.stops(),0);
});
test("microphone permission denial stops call without retries",async()=>{
  const f=fixture();f.get("Iniciar llamada").click();await delay(0);f.recs[0].onerror({error:"not-allowed"});
  assert(!f.ui.active);assert.equal(f.recs.length,1);f.ui.dispose();
});

test("background permission defaults off and does not start a call by itself",async()=>{
  const f=fixture(),sw=f.get("Permitir segundo plano");
  assert.equal(sw.attributes["aria-checked"],"false");assert.equal(f.ui.background,false);
  sw.click();assert.equal(sw.attributes["aria-checked"],"true");assert.equal(f.ui.background,true);
  assert.equal(f.recs.length,0);assert.equal(f.ui.active,false);
  f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));
  f.get("Iniciar llamada").click();await delay(0);assert.equal(f.recs.length,0);assert.equal(f.ui.active,false);
  f.document.hidden=false;f.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(f.recs.length,0);assert.equal(f.ui.active,false);
  f.ui.dispose();
});
test("an explicitly opted-in call can continue alternating turns in a hidden but live tab",async()=>{
  const f=fixture(),sw=f.get("Permitir segundo plano");sw.click();
  f.get("Iniciar llamada").click();await delay(0);assert(f.ui.active);assert.equal(f.recs.length,1);
  f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(f.recs[0].aborted,undefined);assert(f.ui.element.textContent.includes("En segundo plano · Micrófono activo"));
  f.result("hola en otra pestaña");assert.deepEqual(f.sent,["Hola en otra pestaña"]);
  f.ui.receive("Respuesta local.");assert.equal(f.utterances.length,1);
  f.utterances[0].onend();await delay(430);assert.equal(f.recs.length,2);assert(f.recs[1].started);
  f.document.hidden=false;f.document.dispatchEvent(new Event("visibilitychange"));
  assert(f.ui.element.textContent.includes("Llamada activa · Micrófono activo"));
  f.get("Finalizar llamada").click();assert(!f.ui.active);assert(f.recs[1].aborted);assert.equal(sw.attributes["aria-checked"],"false");
  f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));
  f.document.hidden=false;f.document.dispatchEvent(new Event("visibilitychange"));assert.equal(f.recs.length,2);
  f.ui.dispose();
});
test("revoke background opt-in before hiding; freeze and pagehide terminate opted-in access",async()=>{
  let f=fixture();f.get("Permitir segundo plano").click();f.get("Iniciar llamada").click();await delay(0);
  f.get("Permitir segundo plano").click();f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));
  assert(!f.ui.active);assert(f.recs[0].aborted);f.ui.dispose();
  f=fixture();f.get("Permitir segundo plano").click();f.get("Iniciar llamada").click();await delay(0);
  f.get("Compartir pantalla").click();await delay(0);
  f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));assert(f.ui.active);
  f.document.dispatchEvent(new Event("freeze"));assert(!f.ui.active);assert(f.recs[0].aborted);assert(f.track.stopped);assert(!f.ui.sharing);
  f.document.hidden=false;f.document.dispatchEvent(new Event("visibilitychange"));assert.equal(f.recs.length,1);f.ui.dispose();
  f=fixture();f.get("Permitir segundo plano").click();f.get("Iniciar llamada").click();await delay(0);
  f.result("hola");f.lifecycle.dispatchEvent(new Event("pagehide"));assert(!f.ui.active);assert.equal(f.stops(),1);assert(!f.ui.background);
  f.ui.receive("late");assert.equal(f.utterances.length,0);f.ui.dispose();
});
test("browser permission revocation in background stops call, never retries automatically",async()=>{
  const f=fixture();f.get("Permitir segundo plano").click();f.get("Iniciar llamada").click();await delay(0);
  f.document.hidden=true;f.document.dispatchEvent(new Event("visibilitychange"));
  f.recs[0].onerror({error:"not-allowed"});assert(!f.ui.active);assert(!f.ui.background);assert.equal(f.recs.length,1);
  f.document.hidden=false;f.document.dispatchEvent(new Event("visibilitychange"));assert.equal(f.recs.length,1);f.ui.dispose();
});
