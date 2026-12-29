// Optional Firebase integration. Inference remains local, and no chats are
// transmitted until the account owner requests a copy or enables private sync.
const SDK="https://www.gstatic.com/firebasejs/13.5.0/";
let client, loading, presenceStop;
export async function connect(){
 if(client)return client;
 if(loading)return loading;
 loading=(async()=>{
  const r=await fetch("/__/firebase/init.json",{cache:"no-store"});
  if(!r.ok)throw Error("Este alojamiento aún no está conectado a Firebase.");
  const config=await r.json();
  if(!config.projectId||!config.apiKey||!config.appId||!config.databaseURL)throw Error("Falta configurar Authentication y Realtime Database en Firebase.");
  const [app,auth,fs,db]=await Promise.all(["app","auth","firestore","database"].map(n=>import(SDK+"firebase-"+n+".js")));
  // Use the Firebase-registered OAuth callback. A web.app callback requires
  // separate registration on Google's OAuth client; do not assume it exists.
  const instance=app.getApps().length?app.getApp():app.initializeApp(config);
  // Select durable persistence at initialization, avoiding migration races
  // between tabs that can happen with getAuth() followed by setPersistence().
  const a=auth.initializeAuth(instance,{persistence:[auth.browserLocalPersistence,auth.indexedDBLocalPersistence],popupRedirectResolver:auth.browserPopupRedirectResolver});
  const f=fs.getFirestore(instance), d=db.getDatabase(instance);
  // Restore the SDK-managed identity before rendering a signed-out state.
  // LOCAL survives closing the browser; no password or custom token is stored.
  await a.authStateReady();
  try{await auth.getRedirectResult(a);}catch(e){if(!a.currentUser)throw Error("No se completó el acceso: "+e.code);}
  client={a,f,d,auth,fs,db};
  auth.onAuthStateChanged(a,async user=>{
   const cleanup=presenceStop;
   presenceStop=null;
   if(cleanup)void cleanup();
   if(!user||a.currentUser?.uid!==user.uid)return;
   const p=db.push(db.ref(d,"presence/"+user.uid+"/connections"));
   let cancelled=false;
   const unsubscribe=db.onValue(db.ref(d,".info/connected"),async snap=>{
    if(!snap.val()||cancelled)return;
    try{await db.onDisconnect(p).remove(); if(!cancelled)await db.set(p,{connectedAt:db.serverTimestamp()});}catch{}
   });
   presenceStop=async()=>{cancelled=true;unsubscribe();try{await db.remove(p);await db.onDisconnect(p).cancel();}catch{}};
  });
  return client;
 })().catch(e=>{loading=null;throw e;});
 return loading;
}
export async function login(method="google"){
 const c=await connect();
 if(!["google","github","facebook"].includes(method))throw Error("Proveedor no disponible.");
 const provider=method==="google"?new c.auth.GoogleAuthProvider():method==="github"?new c.auth.GithubAuthProvider():new c.auth.FacebookAuthProvider();
 if(method==="google")provider.setCustomParameters({prompt:"select_account"});
 try{await c.auth.signInWithPopup(c.a,provider);}
 catch(e){if(["auth/popup-blocked","auth/operation-not-supported-in-this-environment"].includes(e.code)){if(location.host===c.a.config.authDomain)await c.auth.signInWithRedirect(c.a,provider);else throw Error("Permite las ventanas emergentes de este sitio o abre Nexus AI en su dominio firebaseapp.com para acceder con Google.");}else throw e;}
 return c.a.currentUser;
}

export async function emailLogin(email,password,register=false){
 const c=await connect();
 if(register){
  const result=await c.auth.createUserWithEmailAndPassword(c.a,email,password);
  try{await c.auth.sendEmailVerification(result.user);}catch{/* The account exists; allow resending from its settings. */}
  return result.user;
 }
 return (await c.auth.signInWithEmailAndPassword(c.a,email,password)).user;
}
export async function resetPassword(email){
 const c=await connect();
 await c.auth.sendPasswordResetEmail(c.a,email);
}
export async function resendVerification(){
 const c=await connect();if(!c.a.currentUser)throw Error("Inicia sesión.");
 await c.auth.sendEmailVerification(c.a.currentUser);
}
export async function linkProvider(method){
 const c=await connect(),user=c.a.currentUser;
 if(!user)throw Error("Inicia sesión primero.");
 if(!["google","github","facebook"].includes(method))throw Error("Proveedor no disponible.");
 const provider=method==="google"?new c.auth.GoogleAuthProvider():method==="github"?new c.auth.GithubAuthProvider():new c.auth.FacebookAuthProvider();
 return (await c.auth.linkWithPopup(user,provider)).user;
}
export async function logout(){
 const c=await connect();const cleanup=presenceStop;presenceStop=null;if(cleanup)await Promise.race([cleanup(),new Promise(resolve=>setTimeout(resolve,1800))]);await c.auth.signOut(c.a);
}
export function validateHistory(value){
 if(!value||!Array.isArray(value.chats)||value.chats.length>35)throw Error("Historial inválido.");
 const seen=new Set();
 const chats=value.chats.map(c=>{
  if(typeof c.id!=="string"||!c.id||c.id.length>128||seen.has(c.id)||typeof c.title!=="string"||c.title.length>180||!Array.isArray(c.turns)||c.turns.length>80)throw Error("Conversación inválida.");
  seen.add(c.id);
  const turns=c.turns.map(t=>{
   if(typeof t.user!=="string"||t.user.length>4000||typeof t.assistant!=="string"||t.assistant.length>16000)throw Error("Mensaje inválido.");
   return {user:t.user,assistant:t.assistant,status:t.status==="pending"?"empty":(["done","empty","stopped"].includes(t.status)?t.status:"empty"),...(t.tool?{tool:String(t.tool).slice(0,40)}:{}),...(t.feedback==="like"||t.feedback==="dislike"?{feedback:t.feedback}:{})};
  });
  return {id:c.id,title:c.title,created:Number.isFinite(c.created)?c.created:0,turns,...(c.archived===true?{archived:true}:{})};
 });
 return {chats,currentId:seen.has(value.currentId)?value.currentId:null};
}
export async function saveHistory(value,owner){
 const c=await connect(), user=c.a.currentUser;if(!user)throw Error("Inicia sesión.");
 if(owner&&user.uid!==owner)throw Error("Cambió la cuenta.");
 const payload=JSON.stringify(validateHistory(value));
 // Limit writes well below Firestore's 1 MiB document cap, never truncate silently.
 if(new TextEncoder().encode(payload).byteLength>650000)throw Error("El historial supera el límite de copia. Exporta conversaciones antes de reducirlo.");
 await c.fs.setDoc(c.fs.doc(c.f,"users",user.uid,"private","history"),{payload,updatedAt:c.fs.serverTimestamp()});
}
export async function loadHistory(){
 const c=await connect(), user=c.a.currentUser;if(!user)throw Error("Inicia sesión.");
 const record=await c.fs.getDocFromServer(c.fs.doc(c.f,"users",user.uid,"private","history"));
 return record.exists()?validateHistory(JSON.parse(record.data().payload)):null;
}
export async function eraseHistory(owner){
 const c=await connect(),user=c.a.currentUser;if(!user)throw Error("Inicia sesión.");
 if(owner&&user.uid!==owner)throw Error("Cambió la cuenta.");
 await c.fs.deleteDoc(c.fs.doc(c.f,"users",user.uid,"private","history"));
}

export async function activeConnections(){const c=await connect(),u=c.a.currentUser;if(!u)throw Error("Inicia sesión.");const snapshot=await c.db.get(c.db.ref(c.d,"presence/"+u.uid+"/connections"));return Object.values(snapshot.val()||{}).map(x=>Number(x.connectedAt)).filter(Number.isFinite).sort((a,b)=>b-a);}
// Account deletion is an explicit user action. Reauthenticate first; if the
// identity deletion fails, restore the prior backup whenever still signed in.
export async function deleteIdentityAccount(method,password){
 const c=await connect(),u=c.a.currentUser;if(!u)throw Error("Inicia sesión.");
 if(!u.providerData.some(x=>x.providerId===method))throw Error("Método no vinculado.");
 if(method==="password"){
  if(!u.email||!password)throw Error("Introduce tu contraseña.");
  await c.auth.reauthenticateWithCredential(u,c.auth.EmailAuthProvider.credential(u.email,password));
 }else{
  const provider=method==="google.com"?new c.auth.GoogleAuthProvider():method==="github.com"?new c.auth.GithubAuthProvider():method==="facebook.com"?new c.auth.FacebookAuthProvider():null;
  if(!provider)throw Error("Método no compatible.");
  await c.auth.reauthenticateWithPopup(u,provider);
 }
 const target=c.fs.doc(c.f,"users",u.uid,"private","history");
 const data=await c.fs.getDocFromServer(target);
 if(data.exists())await c.fs.deleteDoc(target);
 try{
  if(presenceStop){await presenceStop();presenceStop=null;}
  const connections=c.db.ref(c.d,"presence/"+u.uid+"/connections");
  const active=await c.db.get(connections);
  await Promise.all(Object.keys(active.val()||{}).map(id=>c.db.remove(c.db.ref(c.d,"presence/"+u.uid+"/connections/"+id))));
  await c.auth.deleteUser(u);
 }catch(error){
  if(data.exists()&&c.a.currentUser?.uid===u.uid)try{await c.fs.setDoc(target,{payload:data.data().payload,updatedAt:c.fs.serverTimestamp()});}catch{throw Error("No se pudo terminar la eliminación ni restaurar la copia. Conserva el historial local y solicita ayuda.");}
  throw error;
 }
}
