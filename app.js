const $=i=>document.getElementById(i);
const CATS={expense:["Rent","Food","Groceries","Travel","Bills","Shopping","Health","EMI","Credit card","Other"],income:["Salary","Freelance","Interest","Other"]};
const fmt=n=>(n<0?"−":"")+"₹"+Math.abs(n).toLocaleString("en-IN",{maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,"0");
const now=new Date(), today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
let entries=[],budgets={},goals={},dues={},drafts={},key=null,salt=null,ready=false,queue=Promise.resolve();
const STORE="moneytracker.v1",enc=new TextEncoder(),dec=new TextDecoder();

function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const isSaving=t=>t==="save"||t==="withdraw";
function fillCats(){
  const t=$("type").value,old=$("cat").value;
  const opts=isSaving(t)?Object.entries(goals).map(([id,g])=>{const o=el("option",g.name);o.value=id;return o}):CATS[t].map(c=>el("option",c));
  if(!opts.length){const o=el("option","Create a saving first");o.value="";opts.push(o)}
  $("cat").replaceChildren(...opts);
  if([...$("cat").options].some(o=>o.value===old))$("cat").value=old;
}
const label=e=>isSaving(e.type)?(goals[e.goal]?.name||e.category):e.category;
const savedIn=id=>entries.filter(e=>e.goal===id).reduce((s,e)=>s+(e.type==="withdraw"?-1:1)*Number(e.amount),0);
const monthNo=m=>{const [y,n]=m.split("-").map(Number);return y*12+n};
function renderDues(){
  const m=$("month").value;let open=0;
  const rows=Object.entries(dues).filter(([id,d])=>{const i=monthNo(m)-monthNo(d.start);return i>=0&&(!d.months||i<d.months)}).sort((a,b)=>a[1].day-b[1].day).map(([id,d])=>{
    const paid=entries.find(e=>e.dueId===id&&e.dueMonth===m);
    const [y,n]=m.split("-").map(Number),day=Math.min(d.day,new Date(y,n,0).getDate()),date=`${m}-${pad(day)}`;
    const box=el("div",null,"item");box.style.gridTemplateColumns="1fr auto";
    const info=el("div"),left=d.months?` · ${d.months-(monthNo(m)-monthNo(d.start))} of ${d.months} left`:"";
    info.append(el("div",`${d.name} (${d.kind})`),el("div",paid?`Paid ${fmt(Number(paid.amount))}`:`${date<today?"Overdue":"Due"} ${date}${left}`,!paid&&date<today?"mute over":"mute"));
    const del=el("button","✕");del.setAttribute("aria-label","Delete due");
    del.onclick=()=>{if(del.textContent==="✕")del.textContent="Delete?";else removeDue(id)};
    box.append(info,del);
    if(paid)return [box];
    const key=id+m,amt=el("input");amt.type="number";amt.min="0.01";amt.step="0.01";amt.value=drafts[key]??d.amount;amt.setAttribute("aria-label","Amount paid for "+d.name);amt.oninput=()=>drafts[key]=amt.value;
    open+=Number(d.amount);
    const pay=el("button","Mark paid"),line=el("div",null,"row");
    pay.onclick=async()=>{const amount=Number(amt.value);if(!ready||!(amount>0))return;pay.disabled=true;
      try{await save({id:"p"+id+m,type:"expense",amount,category:d.kind,date:today,note:d.name,at:Date.now(),dueId:id,dueMonth:m});delete drafts[key]}catch(e){pay.disabled=false;failed()}};
    line.append(amt,pay);return [box,line]}).flat();
  $("pending").textContent=open?"Still to pay this month: "+fmt(open):"";
  $("dues").replaceChildren(...(rows.length?rows:[el("div","Nothing due this month")]));
}
async function removeDue(id){
  delete dues[id];local();render();
}
let picked="";
function svg(tag,attrs,text){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!=null)e.textContent=text;return e}
const short=v=>v>=1e7?+(v/1e7).toFixed(1)+"Cr":v>=1e5?+(v/1e5).toFixed(1)+"L":v>=1e3?+(v/1e3).toFixed(1)+"k":String(Math.round(v));
function renderChart(){
  const sel=$("month").value,[y,mo]=sel.split("-").map(Number);
  const data=[5,4,3,2,1,0].map(k=>{const x=new Date(y,mo-1-k,1),m=`${x.getFullYear()}-${pad(x.getMonth()+1)}`,
    es=entries.filter(e=>String(e.date).startsWith(m)),sum=t=>es.filter(e=>e.type===t).reduce((a,e)=>a+Number(e.amount),0);
    return {m,name:x.toLocaleString("en-IN",{month:"short"}),v:[sum("income"),sum("expense"),sum("save")-sum("withdraw")]}});
  const max=Math.max(1,...data.flatMap(d=>d.v)),H=150,base=160,root=svg("svg",{viewBox:"0 0 360 180",role:"img","aria-label":"Income, spending and savings for six months"});
  [0,.5,1].forEach(f=>{const yy=base-f*H;root.append(svg("line",{x1:34,x2:360,y1:yy,y2:yy,stroke:"var(--line)"}),svg("text",{x:30,y:yy+4,"text-anchor":"end"},short(max*f)))});
  const on=data.some(d=>d.m===picked)?picked:sel;
  const text=d=>`${d.name} ${d.m.slice(0,4)}: income ${fmt(d.v[0])}, spent ${fmt(d.v[1])}, saved ${fmt(d.v[2])}`;
  data.forEach((d,i)=>{const x=36+i*54;
    if(d.m===on){root.append(svg("rect",{x,y:8,width:52,height:152,class:"sel",rx:6}));$("readout").textContent=text(d)}
    d.v.forEach((v,j)=>{const h=v>0?Math.max(2,v/max*H):0;if(!h)return;const bx=x+4+j*16,r=Math.min(4,h),top=base-h;
      root.append(svg("path",{d:`M${bx} ${base}V${top+r}Q${bx} ${top} ${bx+r} ${top}H${bx+14-r}Q${bx+14} ${top} ${bx+14} ${top+r}V${base}Z`,fill:`var(--s${j+1})`}))});
    root.append(svg("text",{x:x+26,y:175,"text-anchor":"middle"},d.name));
    const hit=svg("rect",{x,y:0,width:54,height:180,class:"hit"});hit.append(svg("title",{},text(d)));
    hit.onclick=()=>{picked=d.m;renderChart()};root.append(hit)});
  $("chart").replaceChildren(root);
  const row=(cells,tag)=>{const tr=el("tr");tr.append(...cells.map(c=>el(tag,c)));return tr};
  $("table").replaceChildren(row(["Month","Income","Spent","Saved"],"th"),...data.map(d=>row([d.name,...d.v.map(fmt)],"td")));
}
function renderGoals(){
  const rows=Object.entries(goals).flatMap(([id,g])=>{
    const have=savedIn(id),pct=Math.max(0,Math.min(100,have/g.target*100));
    const head=el("div",null,"item");head.style.gridTemplateColumns="1fr auto";
    const info=el("div");info.append(el("div",g.name),el("div",`${fmt(have)} of ${fmt(g.target)} (${Math.round(have/g.target*100)}%)`,"mute"));
    const del=el("button","✕");del.setAttribute("aria-label","Delete saving");
    del.onclick=()=>{if(have>0){$("status").textContent="Take the money out before deleting this saving.";del.scrollIntoView({block:"center"});del.textContent="Has money"}else if(del.textContent==="✕")del.textContent="Delete?";else removeGoal(id)};
    head.append(info,del);
    const bar=el("div",null,"bar"),i=el("i");i.style.width=pct+"%";bar.append(i);
    return [head,bar]});
  $("goals").replaceChildren(...(rows.length?rows:[el("div","No savings goal yet")]));
}
async function removeGoal(id){
  delete goals[id];local();fillCats();render();
}
function inMonth(){return entries.filter(e=>String(e.date).startsWith($("month").value)).sort((a,b)=>String(b.date).localeCompare(a.date)||b.at-a.at)}
function budgetFor(m){const k=Object.keys(budgets).filter(k=>k<=m).sort().pop();return k?budgets[k]:0}

function render(){
  const m=inMonth(), sum=t=>m.filter(e=>e.type===t).reduce((s,e)=>s+Number(e.amount),0);
  const inc=sum("income"),exp=sum("expense"),b=budgetFor($("month").value);
  const put=sum("save")-sum("withdraw");
  $("aside").textContent="Moved to savings this month: "+fmt(put);
  $("inc").textContent=fmt(inc);$("exp").textContent=fmt(exp);
  $("bal").textContent=fmt(inc-exp-put);$("bal").className="big"+(inc-exp-put<0?" over":"");
  $("fill").style.width=b?Math.min(100,exp/b*100)+"%":"0";$("fill").className=exp>b?"over":"";
  $("left").textContent=b?(exp>b?`Over the ${fmt(b)} budget by ${fmt(exp-b)}`:`${fmt(b-exp)} left of ${fmt(b)}`):"No budget set";
  const by={};m.filter(e=>e.type==="expense").forEach(e=>by[e.category]=(by[e.category]||0)+Number(e.amount));
  const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]).flatMap(([c,v])=>{
    const bar=el("div",null,"bar"),i=el("i");i.style.width=v/exp*100+"%";bar.append(i);
    return [el("div",`${c} · ${fmt(v)} (${Math.round(v/exp*100)}%)`),bar]});
  $("cats").replaceChildren(...(rows.length?rows:[el("div","No expenses yet")]));
  const items=m.map(e=>{
    const row=el("div",null,"item"),left=el("div");
    left.append(el("div",(e.type==="save"?"Saved: ":e.type==="withdraw"?"Withdrawn: ":"")+label(e)+(e.note?" · "+e.note:"")),el("div",e.date,"mute"));
    const del=el("button","✕");del.setAttribute("aria-label","Delete entry");
    del.onclick=()=>{if(del.textContent==="✕"){del.textContent="Delete?";setTimeout(()=>del.textContent="✕",3000)}else remove(e.id)};
    row.append(left,el("b",(e.type==="income"||e.type==="withdraw"?"+":"−")+fmt(Number(e.amount)),e.type==="income"?"plus":""),del);
    return row});
  renderGoals();renderDues();renderChart();
  $("list").replaceChildren(...(items.length?items:[el("div","Nothing this month")]));
}

const b64=u=>{let t="";u=new Uint8Array(u);for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(t)};
const unb64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function derive(pass,s){
  const raw=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt:s,iterations:600000,hash:"SHA-256"},raw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function decrypt(box,k){return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(box.iv)},k,unb64(box.data))))}
function local(){
  queue=queue.then(async()=>{
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(JSON.stringify({entries,budgets,goals,dues})));
    localStorage.setItem(STORE,JSON.stringify({salt:b64(salt),iv:b64(iv),data:b64(data)}));
  }).catch(()=>{$("status").textContent="Could not save on this phone. Download a backup now."});
  return queue;
}
function load(d){entries=d.entries||[];budgets=d.budgets||{};goals=d.goals||{};dues=d.dues||{}}
const failed=()=>$("status").textContent="Could not save. Please try again.";

async function save(entry){
  entries=entries.filter(e=>e.id!==entry.id);entries.push(entry);local();render();
}
async function remove(id){
  entries=entries.filter(e=>e.id!==id);local();render();
}

$("form").onsubmit=async ev=>{
  ev.preventDefault();if(!ready)return;
  const amount=Number($("amt").value);if(!(amount>0))return;
  const entry={id:"e"+Date.now()+Math.random().toString(36).slice(2,6),type:$("type").value,amount,category:$("cat").value,date:$("date").value,note:$("note").value.trim(),at:Date.now()};
  if(isSaving(entry.type)){
    entry.goal=entry.category;
    if(!goals[entry.goal]){$("status").textContent="Create a saving first, in My savings.";return}
    entry.category=goals[entry.goal].name;
    if(entry.type==="withdraw"&&amount>savedIn(entry.goal)){$("status").textContent="That is more than this saving holds.";return}
  }
  $("status").textContent="";
  $("month").value=entry.date.slice(0,7);
  $("amt").value="";$("note").value="";
  try{await save(entry)}catch(e){failed();$("amt").value=amount;$("note").value=entry.note}
};
$("gform").onsubmit=async ev=>{
  ev.preventDefault();if(!ready)return;
  const name=$("gname").value.trim(),target=Number($("gtarget").value);if(!name||!(target>0))return;
  const id="g"+Date.now();
  try{goals[id]={name,target};local();fillCats();render();$("gname").value="";$("gtarget").value=""}catch(e){failed()}
};
$("dform").onsubmit=async ev=>{
  ev.preventDefault();if(!ready)return;
  const d={kind:$("dkind").value,name:$("dname").value.trim(),amount:Number($("damt").value),day:Number($("dday").value),months:Math.floor(Number($("dmonths").value))||0,start:$("month").value};
  if(!d.name||!(d.amount>0)||!(d.day>=1&&d.day<=31))return;
  const id="d"+Date.now();
  try{dues[id]=d;local();render();["dname","damt","dday","dmonths"].forEach(i=>$(i).value="")}catch(e){failed()}
};
$("setb").onclick=async()=>{
  if(!ready||$("budget").value==="")return;
  const m=$("month").value,v=Math.max(0,Number($("budget").value));
  try{budgets[m]=v;local();render();$("budget").value=""}catch(e){failed()}
};
function shift(d){picked="";const [y,m]=$("month").value.split("-").map(Number),x=new Date(y,m-1+d,1);$("month").value=`${x.getFullYear()}-${pad(x.getMonth()+1)}`;render()}
$("prev").onclick=()=>shift(-1);$("next").onclick=()=>shift(1);
$("month").onchange=()=>{picked="";if(!$("month").value)$("month").value=today.slice(0,7);render()};
$("type").onchange=fillCats;

function download(name,text,type){
  const a=el("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
$("csv").onclick=()=>{
  const q=v=>{let t=String(v??"");if(/^[=+\-@]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
  download(`money-${$("month").value}.csv`,["Date,Type,Category,Amount,Note",...inMonth().map(e=>[e.date,e.type,label(e),e.amount,e.note].map(q).join(","))].join("\n"),"text/csv");
};
$("backup").onclick=async()=>{await local();download(`money-backup-${today}.json`,localStorage.getItem(STORE),"application/json");localStorage.setItem(LAST,Date.now());$("remind")?.remove()};
const LAST="moneytracker.lastbackup";
function remind(){
  if(!localStorage.getItem(LAST))localStorage.setItem(LAST,Date.now());
  if(Date.now()-Number(localStorage.getItem(LAST))<7*864e5||$("remind"))return;
  const box=el("section");box.id="remind";
  const btn=el("button","Back up now","pri");btn.onclick=()=>$("backup").click();
  box.append(el("div","It has been 7 days or more since your last backup."),btn);
  $("app").prepend(box);
}
$("restore").onclick=async()=>{
  const f=$("rfile").files[0],pass=$("rpass").value;
  if(!f||!pass){$("status").textContent="Choose a backup file and enter its passcode.";return}
  try{const box=JSON.parse(await f.text());load(await decrypt(box,await derive(pass,unb64(box.salt))));await local();fillCats();render();$("rpass").value="";$("rfile").value="";$("status").textContent="Backup restored."}
  catch(e){$("status").textContent="Wrong passcode or not a backup file."}
};

const stored=localStorage.getItem(STORE);
if(!stored){$("lockmsg").textContent="Create a passcode (6 or more characters). If you forget it, your data cannot be recovered.";$("pass2").hidden=false}
$("lockform").onsubmit=async ev=>{
  ev.preventDefault();const pass=$("pass").value;$("lockerr").textContent="";
  if(!stored&&(pass.length<6||pass!==$("pass2").value)){$("lockerr").textContent="Use at least 6 characters, typed the same twice.";return}
  try{
    const box=stored&&JSON.parse(stored);
    salt=box?unb64(box.salt):crypto.getRandomValues(new Uint8Array(16));
    key=await derive(pass,salt);
    if(box)load(await decrypt(box,key));else await local();
  }catch(e){$("lockerr").textContent="Wrong passcode.";return}
  $("pass").value=$("pass2").value="";$("lock").hidden=true;$("app").hidden=false;ready=true;
  $("month").value=today.slice(0,7);$("date").value=today;fillCats();render();remind();
};
let hiddenAt=0;
document.addEventListener("visibilitychange",()=>{if(document.hidden)hiddenAt=Date.now();else if(ready&&Date.now()-hiddenAt>120000)location.reload()});
navigator.storage?.persist?.();
navigator.serviceWorker?.register("sw.js");
