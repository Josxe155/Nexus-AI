// One private snapshot per UID. Only an explicit opt-in starts a listener.
const keyFor=uid=>"nexus-sync-v1:"+uid;
const digest=async text=>{
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
};
export function historySync({read,restore,locked,notify,store={getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}}){
  let uid=null,active=null;
  function stop(){
    const old=active;
    active=null;
    clearTimeout(old?.timer);
    old?.unsubscribe?.();
  }
  function disable(message=""){
    stop();
    if(uid)try{store.removeItem(keyFor(uid));}catch{}
    notify(message);
  }
  function change(id){
    if(uid===id)return;
    stop();
    uid=id;
    notify("");
  }
  async function start(client,validate,explicit=false){
    if(!uid||active||client.a.currentUser?.uid!==uid)return;
    const key=keyFor(uid);
    if(explicit)store.setItem(key,"new");
    let baseline=store.getItem(key);
    if(!baseline)return;
    const s=active={};
    const {fs,f,a}=client;
    const target=fs.doc(f,"users",uid,"private","history");
    const valid=()=>active===s&&a.currentUser?.uid===uid&&!!store.getItem(key);
    const conflict=()=>disable("Conflicto · Revisa Historial y datos");
    const snapshot=value=>JSON.stringify(validate(value).chats);
    let remote,version=0;
    notify("Conectando a Firestore…");
    function schedule(delay=750){
      clearTimeout(s.timer);
      if(valid())s.timer=setTimeout(run,delay);
    }
    async function run(){
      if(!valid()||remote===undefined||s.running)return;
      if(locked()){schedule();return;}
      s.running=true;
      const revision=version;
      try{
        const local=validate(read());
        const payload=JSON.stringify(local);
        const here=await digest(JSON.stringify(local.chats));
        const cloud=remote===null?null:validate(JSON.parse(remote));
        const there=cloud?await digest(snapshot(cloud)):null;
        if(!valid()||revision!==version)return;
        if(locked()||JSON.stringify(validate(read()))!==payload){schedule();return;}
        if(here===there){
          baseline=here;
        }else if(there===null&&baseline!=="new"){
          disable("Copia eliminada · Sincronización desactivada");
          return;
        }else if(cloud&&(here===baseline||(baseline==="new"&&!local.chats.length))){
          restore(cloud);
          baseline=there;
        }else if(there===baseline||(!cloud&&baseline==="new")){
          if(new TextEncoder().encode(payload).length>650000){
            disable("Copia demasiado grande · Exporta el historial");
            return;
          }
          const expected=remote;
          notify("Guardando en Firestore…");
          await fs.runTransaction(f,async tx=>{
            const current=await tx.get(target);
            if(!valid())throw Error("cancel");
            if((current.exists()?current.data().payload:null)!==expected)throw Error("conflict");
            tx.set(target,{payload,updatedAt:fs.serverTimestamp()});
          });
          if(!valid())return;
          baseline=here;
          if(revision===version)remote=payload;
        }else{return conflict();}
        store.setItem(key,baseline);
        if(revision===version&&!s.again)notify("Sincronizado");
      }catch(error){
        if(!valid())return;
        if(error.message==="conflict")return conflict();
        notify("Sin sincronizar · Reintentando");
        schedule(15000);
      }finally{
        s.running=false;
        if(valid()&&(version!==revision||s.again)){s.again=false;schedule();}
      }
    }
    s.changed=()=>{
      if(s.running)s.again=true;
      notify("Cambios pendientes");
      schedule();
    };
    s.unsubscribe=fs.onSnapshot(target,{includeMetadataChanges:true},snap=>{
      if(!valid()||snap.metadata.hasPendingWrites)return;
      if(snap.metadata.fromCache){notify("Esperando conexión");return;}
      remote=snap.exists()?snap.data().payload:null;
      version++;
      schedule(0);
    },()=>{if(valid())disable("Error de acceso · Revisa Historial y datos");});
  }
  return {change,start,disable,changed:()=>active?.changed(),enabled:()=>!!active,
    key:()=>uid&&keyFor(uid)};
}
