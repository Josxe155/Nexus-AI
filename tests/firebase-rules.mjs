import {readFile} from "node:fs/promises";
import {initializeTestEnvironment,assertSucceeds,assertFails} from "@firebase/rules-unit-testing";
import {doc,setDoc,getDoc,deleteDoc,serverTimestamp} from "firebase/firestore";
import {ref,set,get,remove,serverTimestamp as rtdbTime} from "firebase/database";
const env=await initializeTestEnvironment({projectId:"demo-nexus-ai",firestore:{rules:await readFile("firestore.rules","utf8")},database:{rules:await readFile("database.rules.json","utf8")}});
try{
 const a=env.authenticatedContext("alice"), b=env.authenticatedContext("bob"), guest=env.unauthenticatedContext();
 const history=c=>doc(c.firestore(),"users","alice","private","history");
 const payload={payload:'{"chats":[],"currentId":null}',updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(history(a),payload));
 await assertSucceeds(getDoc(history(a)));
 await assertFails(getDoc(history(b)));
 await assertFails(getDoc(history(guest)));
 await assertFails(setDoc(history(b),payload));
 await assertFails(setDoc(history(a),{...payload,extra:true}));
 await assertFails(setDoc(history(a),{payload:"x",updatedAt:new Date(0)}));
 await assertFails(deleteDoc(history(b)));
 await assertSucceeds(deleteDoc(history(a)));
 const conn=c=>ref(c.database(),"presence/alice/connections/phone");
 await assertSucceeds(set(conn(a),{connectedAt:rtdbTime()}));
 await assertSucceeds(get(conn(a)));
 await assertFails(get(conn(b)));
 await assertFails(get(conn(guest)));
 await assertFails(set(conn(b),{connectedAt:rtdbTime()}));
 await assertFails(set(conn(a),{connectedAt:rtdbTime(),privateData:"not allowed"}));
 await assertFails(set(ref(a.database(),"presence/alice/other"),true));
 await assertSucceeds(remove(conn(a)));
 console.log("17/17 reglas emuladas: Firestore y RTDB");
}finally{await env.cleanup();}
