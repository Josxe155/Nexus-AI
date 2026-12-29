// Explicit, offline arithmetic tool. No eval(), network, or model impersonation.
export function calculate(text){
 const original=text.trim();
 let s=original.toLowerCase().replace(/^[¿\s]*(?:cu[aá]nto\s+es|cu[aá]nto\s+da|calcula|resuelve|resultado\s+de)\s*/u,"").replace(/[?=\s]+$/g,"").replace(/\b(m[aá]s)\b/g,"+").replace(/\bmenos\b/g,"-").replace(/\bpor\b/g,"*").replace(/\bdividido entre\b/g,"/").replace(/[×·]/g,"*").replace(/÷/g,"/").replace(/,/g,".").replace(/\s+/g,"");
 if(!s||s.length>100||!/^[0-9.+*/()\-]+$/.test(s)||!/[+*/\-]/.test(s.slice(1)))return null;
 const tokens=s.match(/\d+(?:\.\d+)?|[+*/()\-]/g);if(!tokens||tokens.join("")!==s)return null;
 let i=0;
 function atom(){if(tokens[i]==="+"){i++;return atom();}if(tokens[i]==="-"){i++;return -atom();}if(tokens[i]==="("){i++;const v=expr();if(tokens[i++]!==")")throw Error();return v;}const token=tokens[i++];if(!token||!/^\d+(?:\.\d+)?$/.test(token))throw Error();return Number(token);}
 function term(){let v=atom();while(tokens[i]==="*"||tokens[i]==="/"){const op=tokens[i++],b=atom();v=op==="*"?v*b:v/b;}return v;}
 function expr(){let v=term();while(tokens[i]==="+"||tokens[i]==="-"){const op=tokens[i++],b=term();v=op==="+"?v+b:v-b;}return v;}
 try{const n=expr();if(i!==tokens.length)return null;if(!Number.isFinite(n))return {answer:"La operación no tiene un resultado finito.",tool:"Cálculo"};return {answer:s.replace(/([+*/-])/g," $1 ").trim()+" = "+String(Number(n.toPrecision(12)))+".",tool:"Cálculo"};}catch{return null;}
}
