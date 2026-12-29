// Nexus Live and screen previews use only local browser capabilities.
// No recording, screen upload, remote call, or visual AI analysis occurs.
export function createCommunication({
  send,
  getPreferences=()=>({}),
  onTranscript=()=>{},
  stopGeneration=()=>{}
}={}){
  const element=document.createElement("section");
  element.className="communication";element.setAttribute("aria-label","Nexus Live");
  const create=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;};
  const svg=(path)=>{const n=document.createElementNS("http://www.w3.org/2000/svg","svg");n.setAttribute("viewBox","0 0 24 24");n.setAttribute("aria-hidden","true");const p=document.createElementNS(n.namespaceURI,"path");p.setAttribute("d",path);n.append(p);return n;};
  const paths={wave:"M3 10v4M7 7v10M12 3v18M17 7v10M21 10v4",mic:"M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M8 22h8",mute:"M4 4l16 16M9 9v3a3 3 0 0 0 5 2M15 9V4a3 3 0 0 0-6-1M5 11v1a7 7 0 0 0 12 5M19 12v-1M12 19v3M8 22h8",end:"M3 14c0-5 18-5 18 0v3h-5v-3a9 9 0 0 0-8 0v3H3z",screen:"M3 4h18v13H3zM12 17v4m-4 0h8",stop:"M6 6h12v12H6z",background:"M5 4h14v12H5zM9 20h6M12 16v4"};
  function button(label,path,fn,variant=""){const b=create("button","communication-button "+variant);b.type="button";b.append(svg(path),create("span","",label));b.onclick=fn;return b;}
  const voicePanel=create("div","communication-panel");
  const orb=create("div","communication-orb");orb.setAttribute("aria-hidden","true");orb.append(svg(paths.wave));
  const title=create("h3","communication-title","Nexus Live");
  const eyebrow=create("p","communication-eyebrow","VOZ LOCAL · POR TURNOS");
  const status=create("p","communication-status","Pulsa iniciar para hablar con Nexus.");
  status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const callIndicator=create("div","communication-indicator");
  const indicatorDot=create("span","communication-indicator-dot");indicatorDot.setAttribute("aria-hidden","true");
  const indicatorText=create("span","","Llamada inactiva");callIndicator.append(indicatorDot,indicatorText);
  const controls=create("div","communication-controls");
  const start=button("Iniciar llamada",paths.mic,()=>{void startCall();},"communication-primary");
  const mute=button("Silenciar micrófono",paths.mic,toggleMute);
  mute.setAttribute("aria-pressed","false");
  const end=button("Finalizar llamada",paths.end,()=>stopCall("Llamada finalizada."),"communication-end");
  controls.append(start,mute,end);
  const backgroundRow=create("div","communication-background");
  const backgroundSwitch=create("button","communication-background-switch");backgroundSwitch.type="button";backgroundSwitch.setAttribute("role","switch");backgroundSwitch.setAttribute("aria-checked","false");
  const backgroundText=create("span","communication-background-text","Permitir segundo plano");
  const backgroundTrack=create("span","communication-background-track");backgroundTrack.setAttribute("aria-hidden","true");
  const backgroundKnob=create("span","communication-background-knob");backgroundTrack.append(backgroundKnob);
  backgroundSwitch.append(svg(paths.background),backgroundText,backgroundTrack);
  backgroundSwitch.onclick=toggleBackground;
  const backgroundNote=create("p","communication-background-note","Opcional para esta llamada. Puede continuar al cambiar de pestaña si tu navegador permite voz en segundo plano. No se garantiza con la pantalla bloqueada ni al cerrar la app.");
  backgroundRow.append(backgroundSwitch,backgroundNote);
  const transcript=create("div","communication-transcript");transcript.hidden=true;
  const heard=create("p","", ""),answer=create("p","", "");
  transcript.append(heard,answer);
  const voiceInfo=create("p","communication-detail","Conversación por turnos. Micrófono y voz locales; no se graba el audio ni se envía a servicios de reconocimiento.");
  voicePanel.append(eyebrow,orb,title,callIndicator,status,controls,backgroundRow,transcript,voiceInfo);
  const sharePanel=create("div","communication-panel communication-share");
  const shareHeader=create("div","communication-share-header");shareHeader.append(svg(paths.screen),create("h3","","Compartir pantalla"));
  const shareInfo=create("p","communication-detail","Vista previa local de lo que elijas compartir. No se graba ni se envía a Nexus AI y el modelo no analiza la pantalla.");
  const shareStatus=create("p","communication-share-status","No estás compartiendo.");
  shareStatus.setAttribute("role","status");shareStatus.setAttribute("aria-live","polite");
  const video=create("video","communication-video");video.autoplay=true;video.muted=true;video.playsInline=true;video.hidden=true;video.setAttribute("aria-label","Vista previa de pantalla");
  const shareStart=button("Compartir pantalla",paths.screen,()=>{void startShare();},"communication-primary");
  const shareStop=button("Dejar de compartir",paths.stop,()=>stopShare("Pantalla desconectada."));shareStop.hidden=true;
  sharePanel.append(shareHeader,shareInfo,shareStatus,video,shareStart,shareStop);
  element.append(voicePanel,sharePanel);

  let disposed=false,call=false,checking=false,muted=false,awaiting=false,speaking=false,backgroundAllowed=false,recognition=null,utterance=null,callEpoch=0,retryTimer=null,misses=0;
  let capture=null,selecting=false,captureEpoch=0,mountObserver=null,hostDialog=null;
  const synth=globalThis.speechSynthesis;
  const R=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  const U=globalThis.SpeechSynthesisUtterance;
  function localVoice(){
    const prefs=getPreferences()||{};
    const lang=String(prefs.voiceLang||"es-ES").toLowerCase(),prefix=lang.split("-")[0];
    const voices=(synth?.getVoices?.()||[]).filter(v=>v.localService&&v.lang?.toLowerCase().split("-")[0]===prefix);
    return voices.find(v=>v.voiceURI===prefs.voiceURI)||voices.find(v=>v.lang.toLowerCase()===lang)||voices[0]||null;
  }
  const voiceSupported=!!(R&&typeof R.available==="function"&&synth&&U);
  const displaySupported=typeof globalThis.navigator?.mediaDevices?.getDisplayMedia==="function";
  function renderCall(message){
    if(message!==undefined)status.textContent=message;
    orb.dataset.state=checking?"checking":!call?"idle":awaiting?"thinking":speaking?"speaking":muted?"muted":recognition?"listening":"idle";
    start.hidden=call||checking;start.disabled=!voiceSupported||disposed;
    mute.hidden=!call;mute.setAttribute("aria-pressed",String(muted));mute.replaceChildren(svg(muted?paths.mute:paths.mic),create("span","",muted?"Activar micrófono":"Silenciar micrófono"));
    end.hidden=!call&&!checking;
    callIndicator.dataset.active=String(call);
    callIndicator.dataset.mic=String(call&&!muted&&!!recognition&&!awaiting&&!speaking);
    indicatorText.textContent=checking?"Comprobando disponibilidad":!call?"Llamada inactiva":(document.hidden?"En segundo plano · ":"Llamada activa · ")+(muted?"Micrófono silenciado":recognition&&!awaiting&&!speaking?"Micrófono activo":"Micrófono en pausa");
    backgroundSwitch.setAttribute("aria-checked",String(backgroundAllowed));
    backgroundSwitch.disabled=disposed||checking||!voiceSupported;
  }
  function clearRetry(){if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null;}}
  function abortRecognition(){
    clearRetry();const r=recognition;recognition=null;
    if(r){r.onresult=r.onerror=r.onend=null;try{r.abort();}catch{}}
  }
  function stopSpeech(){
    if(utterance){utterance.onend=utterance.onerror=null;utterance=null;try{synth.cancel();}catch{}}
    speaking=false;
  }
  function stopCall(message){
    ++callEpoch;const pending=awaiting;call=checking=muted=awaiting=backgroundAllowed=false;misses=0;
    abortRecognition();stopSpeech();
    if(pending){try{stopGeneration();}catch{}}
    renderCall(message);
  }
  function canRemainActive(){return !document.hidden||backgroundAllowed;}
  function toggleBackground(){
    // Never opt in on mount, persist across calls, or enable while the tab is hidden.
    if(disposed||checking||!voiceSupported||document.hidden)return;
    backgroundAllowed=!backgroundAllowed;
    renderCall();
  }
  function scheduleListen(delay=380){
    clearRetry();
    if(call&&!muted&&!awaiting&&!speaking&&!disposed&&canRemainActive()){
      retryTimer=setTimeout(()=>{retryTimer=null;listen();},delay);
    }
  }
  function listen(){
    if(!call||muted||awaiting||speaking||recognition||disposed||!canRemainActive())return;
    const epoch=callEpoch;let r;
    try{
      r=new R();r.lang=(getPreferences()||{}).voiceLang||"es-ES";
      // Never fall back to remote speech recognition.
      r.processLocally=true;if(r.processLocally!==true)throw Error("No local speech");
      r.continuous=false;r.interimResults=false;recognition=r;
      r.onresult=e=>{
        if(epoch!==callEpoch||recognition!==r||!call||muted||awaiting)return;
        const result=e.results?.[e.resultIndex||0];
        const phrase=String(result?.[0]?.transcript||"").trim().slice(0,4000);
        if(!phrase||result?.isFinal===false)return;
        abortRecognition();misses=0;transcript.hidden=false;heard.textContent="Tú: "+phrase;answer.textContent="";
        awaiting=true;renderCall("Nexus está preparando una respuesta…");
        try{
          let text=onTranscript(phrase);text=typeof text==="string"?text.trim().slice(0,4000):phrase;
          if(!text||typeof send!=="function"||send(text)===false){
            awaiting=false;renderCall("El chat aún no está disponible. Inténtalo de nuevo.");scheduleListen(1400);
          }
        }catch{
          awaiting=false;renderCall("No se pudo enviar el mensaje.");scheduleListen(1400);
        }
      };
      r.onerror=e=>{
        if(epoch!==callEpoch||recognition!==r)return;
        abortRecognition();
        if(e.error==="no-speech"&&++misses<3){renderCall("No te escuché. Puedes volver a hablar.");scheduleListen(1400);return;}
        const message=e.error==="not-allowed"||e.error==="service-not-allowed"?"Permiso de micrófono o reconocimiento local no disponible.":e.error==="no-speech"?"No se detectó voz. Inicia otra llamada cuando quieras.":"El reconocimiento local se interrumpió.";
        stopCall(message);
      };
      r.onend=()=>{
        if(epoch!==callEpoch||recognition!==r)return;
        recognition=null;
        if(!awaiting&&!speaking&&++misses>=3){stopCall("No se detectó voz. Inicia otra llamada cuando quieras.");return;}
        if(!awaiting&&!speaking){renderCall("Puedes seguir hablando.");scheduleListen(900);}
      };
      r.start();renderCall("Escuchando…");
    }catch{abortRecognition();stopCall("No fue posible iniciar el reconocimiento de voz local.");}
  }
  async function startCall(){
    if(disposed||call||checking||!voiceSupported||document.hidden)return;
    const epoch=++callEpoch;checking=true;renderCall("Comprobando voz local…");
    try{
      const lang=(getPreferences()||{}).voiceLang||"es-ES";
      const availability=await R.available({langs:[lang],processLocally:true});
      if(disposed||callEpoch!==epoch)return;
      if(document.hidden){stopCall("La llamada solo funciona con Nexus AI abierto.");return;}
      if(availability!=="available"||!localVoice()){stopCall("El idioma de reconocimiento o una voz local no está instalado en este navegador.");return;}
      checking=false;call=true;muted=false;misses=0;listen();
    }catch{if(!disposed&&callEpoch===epoch)stopCall("No se pudo comprobar la voz local.");}
  }
  function toggleMute(){
    if(!call||disposed)return;
    muted=!muted;
    if(muted){abortRecognition();renderCall(awaiting?"Nexus está preparando una respuesta · micrófono silenciado":speaking?"Nexus está hablando · micrófono silenciado":"Micrófono silenciado.");}
    else if(awaiting||speaking){renderCall(awaiting?"Nexus está preparando una respuesta…":"Nexus está hablando…");}
    else{misses=0;listen();}
  }
  function receive(value){
    if(disposed||!call||!awaiting)return;
    awaiting=false;
    const text=String(value||"").trim().slice(0,8000);
    answer.textContent=text?"Nexus Live: "+text:"Nexus Live: No llegó una respuesta.";
    if(!text){renderCall(muted?"Micrófono silenciado.":"No llegó una respuesta. Puedes volver a hablar.");scheduleListen(1000);return;}
    const voice=localVoice();
    if(!voice){stopCall("La voz local ya no está disponible.");return;}
    try{
      const epoch=callEpoch,u=new U(text);utterance=u;speaking=true;
      u.voice=voice;u.lang=voice.lang;
      const rate=Number((getPreferences()||{}).voiceRate);u.rate=Number.isFinite(rate)&&rate>=.5&&rate<=2?rate:1;
      const finished=()=>{if(disposed||callEpoch!==epoch||utterance!==u)return;utterance=null;speaking=false;renderCall(muted?"Micrófono silenciado.":"Puedes seguir hablando.");scheduleListen();};
      u.onend=finished;u.onerror=finished;
      // Listening remains inactive during speech to avoid hearing the assistant.
      renderCall(muted?"Nexus está hablando · micrófono silenciado":"Nexus está hablando…");
      synth.cancel();synth.speak(u);
    }catch{stopCall("No se pudo reproducir la voz local.");}
  }

  function renderShare(message){
    if(message!==undefined)shareStatus.textContent=message;
    shareStart.hidden=!!capture||selecting;shareStart.disabled=!displaySupported||disposed;
    shareStop.hidden=!capture&&!selecting;
    video.hidden=!capture;
  }
  function haltTracks(stream){if(stream)for(const track of stream.getTracks()){try{track.stop();}catch{}}}
  function stopShare(message){
    ++captureEpoch;const previous=capture;capture=null;selecting=false;
    haltTracks(previous);video.srcObject=null;renderShare(message);
  }
  async function startShare(){
    if(disposed||capture||selecting||!displaySupported)return;
    const epoch=++captureEpoch;selecting=true;renderShare("Elige qué pantalla o ventana compartir.");
    try{
      // Requires a user gesture and the browser's own permission dialog.
      const stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:12,max:15},width:{ideal:960},height:{ideal:540}},audio:false});
      if(disposed||captureEpoch!==epoch){haltTracks(stream);return;}
      const tracks=stream.getVideoTracks();
      if(!tracks.length||tracks.every(t=>t.readyState==="ended")){haltTracks(stream);stopShare("No se recibió una pantalla activa.");return;}
      capture=stream;selecting=false;
      for(const t of tracks)t.addEventListener("ended",()=>{if(capture===stream)stopShare("La pantalla dejó de compartirse.");},{once:true});
      video.srcObject=stream;renderShare("Compartiendo solo en esta vista previa local.");try{await video.play();}catch{}
    }catch(e){
      if(disposed||captureEpoch!==epoch)return;
      stopShare(e?.name==="NotAllowedError"?"Se canceló o denegó el permiso de pantalla.":"No se pudo iniciar la vista previa de pantalla.");
    }
  }
  function visibility(){
    if(document.hidden&&(checking||(call&&!backgroundAllowed))){
      stopCall("Llamada finalizada al salir de Nexus AI.");return;
    }
    // A continuing call can use the opt-in only while the document remains alive.
    // If the platform stops recognition, the existing error/retry limits apply.
    renderCall();
    if(call&&!muted&&!awaiting&&!speaking&&!recognition&&retryTimer===null)scheduleListen();
  }
  function freeze(){
    // An OS/browser may suspend a hidden tab; never try to defeat that lifecycle.
    if(call||checking)stopCall("La llamada terminó porque el navegador suspendió esta página.");
    if(capture||selecting)stopShare("Pantalla desconectada al suspenderse esta página.");
  }
  function dispose(){
    if(disposed)return;disposed=true;
    stopCall("Llamada finalizada.");stopShare("Pantalla desconectada.");
    document.removeEventListener("visibilitychange",visibility);document.removeEventListener("freeze",freeze);globalThis.removeEventListener?.("pagehide",dispose);
    mountObserver?.disconnect();hostDialog?.removeEventListener("close",dispose);
  }
  document.addEventListener("visibilitychange",visibility);document.addEventListener("freeze",freeze);
  globalThis.addEventListener?.("pagehide",dispose);
  // Also stop when the hosting panel is closed or removed by navigation.
  queueMicrotask(()=>{
    if(disposed||!element.isConnected)return;
    hostDialog=element.closest?.("dialog")||null;hostDialog?.addEventListener("close",dispose,{once:true});
    if(typeof MutationObserver==="function"){
      mountObserver=new MutationObserver(()=>{if(!element.isConnected)dispose();});
      mountObserver.observe(document.body,{childList:true,subtree:true});
    }
  });
  renderCall(voiceSupported?undefined:"El reconocimiento local no está disponible en este navegador. Puedes seguir usando el chat de texto.");
  renderShare(displaySupported?undefined:"Tu navegador no admite compartir pantalla. Prueba un navegador compatible en computadora.");
  return {element,receive,dispose,get active(){return call||checking;},get sharing(){return !!capture||selecting;},get background(){return backgroundAllowed;}};
}
