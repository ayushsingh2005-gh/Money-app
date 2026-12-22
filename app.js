const $=i=>document.getElementById(i);
const CATS={expense:["Rent","Food","Groceries","Travel","Bills","Shopping","Health","EMI","Credit card","Other"],income:["Salary","Freelance","Interest","Other"]};
const fmt=n=>hidden?"₹••••":(n<0?"−":"")+"₹"+Math.abs(n).toLocaleString("en-IN",{maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,"0");
const now=new Date(), today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
let entries=[],budgets={},goals={},dues={},limits={},repeats={},loans={},custom={expense:[],income:[]},hidden=false,editing=null,drafts={},key=null,salt=null,ready=false,queue=Promise.resolve();
const STORE="moneytracker.v1",enc=new TextEncoder(),dec=new TextDecoder();

function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const isSaving=t=>t==="save"||t==="withdraw";
function fillCats(){
  const t=$("type").value,old=$("cat").value;
  const opts=isSaving(t)?Object.entries(goals).map(([id,g])=>{const o=el("option",g.name);o.value=id;return o}):allCats(t).map(c=>el("option",c));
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
const short=v=>hidden?"••":v>=1e7?+(v/1e7).toFixed(1)+"Cr":v>=1e5?+(v/1e5).toFixed(1)+"L":v>=1e3?+(v/1e3).toFixed(1)+"k":String(Math.round(v));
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
const allCats=t=>[...CATS[t],...(custom[t]||[])];
function renderGoals(){
  const rows=Object.entries(goals).flatMap(([id,g])=>{
    const have=savedIn(id),pct=Math.max(0,Math.min(100,have/g.target*100));
    const head=el("div",null,"item");head.style.gridTemplateColumns="1fr auto";
    const info=el("div");info.append(el("div",g.name),el("div",`${fmt(have)} of ${fmt(g.target)} (${Math.round(have/g.target*100)}%)`,"mute"));
    if(g.by){
      const months=monthNo(g.by)-monthNo(today.slice(0,7))+1,need=g.target-have;
      info.append(el("div",need<=0?"Target reached":months<1?`Target month passed, ${fmt(need)} short`:`Save ${fmt(Math.ceil(need/months))} a month to reach it by ${g.by}`,"mute"));
    }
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
  renderCats(m,exp);renderDaily(b,inc,exp,put);renderRepeats();renderYear();renderMethods(m);renderLoans();renderReport();renderCustom();
  const q=$("search").value.trim().toLowerCase(),ft=$("ftype").value;
  const found=(q?[...entries].sort((a,b)=>String(b.date).localeCompare(a.date)||b.at-a.at):m).filter(e=>(!ft||e.type===ft)&&(!q||`${label(e)} ${e.note||""} ${e.amount} ${e.date} ${e.pay||""}`.toLowerCase().includes(q)));
  const items=found.slice(0,200).map(e=>{
    const row=el("div",null,"item"),left=el("div");
    left.append(el("div",(e.type==="save"?"Saved: ":e.type==="withdraw"?"Withdrawn: ":"")+label(e)+(e.note?" · "+e.note:"")),el("div",e.date+(e.pay?" · "+e.pay:""),"mute"));
    const del=el("button","✕");del.setAttribute("aria-label","Delete entry");
    del.onclick=()=>{if(del.textContent==="✕"){del.textContent="Delete?";setTimeout(()=>del.textContent="✕",3000)}else if(e.type==="save"&&savedIn(e.goal)<Number(e.amount))$("status").textContent="Delete or edit the withdrawal from this saving first.";else{if(editing===e.id)stopEdit();remove(e.id)}};
    const ed=el("button","Edit");ed.onclick=()=>startEdit(e);
    const acts=el("div");acts.style.cssText="display:flex;gap:6px";acts.append(ed,del);
    row.append(left,el("b",(e.type==="income"||e.type==="withdraw"?"+":"−")+fmt(Number(e.amount)),e.type==="income"?"plus":""),acts);
    return row});
  renderGoals();renderDues();renderChart();
  $("list").replaceChildren(...(items.length?items:[el("div",q||ft?"No matching entries":"Nothing this month")]));
}

const b64=u=>{let t="";u=new Uint8Array(u);for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(t)};
const unb64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function derive(pass,s){
  const raw=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt:s,iterations:600000,hash:"SHA-256"},raw,{name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
}
async function decrypt(box,k){return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(box.iv)},k,unb64(box.data))))}
function local(){
  queue=queue.then(async()=>{
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(JSON.stringify({entries,budgets,goals,dues,limits,repeats,loans,custom})));
    localStorage.setItem(STORE,JSON.stringify({salt:b64(salt),iv:b64(iv),data:b64(data)}));
  }).catch(()=>{$("status").textContent="Could not save on this phone. Download a backup now."});
  return queue;
}
function load(d){entries=d.entries||[];budgets=d.budgets||{};goals=d.goals||{};dues=d.dues||{};limits=d.limits||{};repeats=d.repeats||{};loans=d.loans||{};custom={expense:[],income:[],...d.custom}}
const failed=()=>$("status").textContent="Could not save. Please try again.";

async function save(entry){
  entries=entries.filter(e=>e.id!==entry.id);entries.push(entry);local();render();
}
async function remove(id){
  entries=entries.filter(e=>e.id!==id);local();render();
}

function startEdit(e){
  editing=e.id;$("type").value=e.type;$("type").disabled=!!e.dueId;fillCats();
  const want=isSaving(e.type)?e.goal:e.category;
  if(!isSaving(e.type)&&![...$("cat").options].some(o=>o.value===want))$("cat").append(el("option",want));
  $("cat").value=want;$("cat").disabled=!!e.dueId;
  $("amt").value=e.amount;$("date").value=e.date;$("note").value=e.note||"";
  $("pay").value=e.pay||"UPI";$("share").value=$("friend").value="";$("share").disabled=$("friend").disabled=true;
  $("repeat").checked=false;$("repeat").disabled=true;$("add").textContent="Save changes";$("cancel").hidden=false;
  $("form").scrollIntoView({block:"center"});
}
function stopEdit(){
  editing=null;$("type").disabled=$("cat").disabled=$("repeat").disabled=$("share").disabled=$("friend").disabled=false;fillCats();
  $("amt").value=$("note").value="";$("date").value=today;$("add").textContent="Add";$("cancel").hidden=true;
}
$("cancel").onclick=stopEdit;
$("form").onsubmit=async ev=>{
  ev.preventDefault();if(!ready)return;
  const amount=Number($("amt").value);if(!(amount>0))return;
  const old=entries.find(e=>e.id===editing);
  const entry={...old,id:old?old.id:"e"+Date.now()+Math.random().toString(36).slice(2,6),type:$("type").value,amount,category:$("cat").value,date:$("date").value,note:$("note").value.trim(),at:old?old.at:Date.now(),pay:$("pay").value};
  const share=old?0:Number($("share").value)||0,friend=$("friend").value.trim();
  if(share){
    if(entry.type!=="expense"||share<0||share>=amount||!friend){$("status").textContent="For a split: choose Expense, give a name, and keep the share below the total.";return}
    entry.amount=Math.round((amount-share)*100)/100;entry.note=[entry.note,"split with "+friend].filter(Boolean).join(", ");
  }
  delete entry.goal;
  if(isSaving(entry.type)){
    entry.goal=entry.category;
    if(!goals[entry.goal]){$("status").textContent="Create a saving first, in My savings.";return}
    entry.category=goals[entry.goal].name;
  }
  // no saving may go below zero after this add or edit
  const after=[...entries.filter(e=>e.id!==entry.id),entry];
  if([entry.goal,old?.goal].some(id=>id&&after.filter(e=>e.goal===id).reduce((t,e)=>t+(e.type==="withdraw"?-1:1)*Number(e.amount),0)<0)){$("status").textContent="That would take out more than this saving holds.";return}
  if(!old&&$("repeat").checked&&(entry.type==="expense"||entry.type==="income")){
    const id="r"+Date.now();
    repeats[id]={type:entry.type,amount:entry.amount,category:entry.category,note:entry.note,start:entry.date.slice(0,7)};
    entry.repId=id;entry.repMonth=entry.date.slice(0,7);
  }
  $("status").textContent=old?"Entry updated.":"";
  $("month").value=entry.date.slice(0,7);$("repeat").checked=false;
  if(share)loans["l"+Date.now()]={dir:"lent",name:friend,amount:share,paid:0,date:entry.date};
  $("share").value=$("friend").value="";
  await save(entry);stopEdit();
};
function renderCats(m,exp){
  const by={};m.filter(e=>e.type==="expense").forEach(e=>by[e.category]=(by[e.category]||0)+Number(e.amount));
  Object.keys(limits).forEach(c=>by[c]??=0);
  const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]).flatMap(([c,v])=>{
    const max=limits[c],pct=max?v/max*100:exp?v/exp*100:0;
    const bar=el("div",null,"bar"),i=el("i");i.style.width=Math.min(100,pct)+"%";if(max&&v>max)i.className="over";bar.append(i);
    const text=max?`${c} · ${fmt(v)} of ${fmt(max)} (${Math.round(pct)}%)${v>max?" · over limit":pct>=80?" · ⚠ near limit":""}`:`${c} · ${fmt(v)} (${Math.round(pct)}%)`;
    return [el("div",text,max&&pct>=80?"over":""),bar]});
  $("cats").replaceChildren(...(rows.length?rows:[el("div","No expenses yet")]));
}
function renderDaily(b,inc,exp,put){
  const m=$("month").value;if(m!==today.slice(0,7)){$("daily").textContent="";return}
  const unpaid=Object.entries(dues).filter(([id,d])=>{const i=monthNo(m)-monthNo(d.start);return i>=0&&(!d.months||i<d.months)&&!entries.some(e=>e.dueId===id&&e.dueMonth===m)}).reduce((t,[,d])=>t+d.amount,0);
  const cash=inc-exp-put, free=(b?(inc?Math.min(b-exp,cash):b-exp):cash)-unpaid;
  const days=new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate()+1;
  $("daily").textContent=free>0?`You can spend about ${fmt(Math.floor(free/days))} a day for ${days} day${days>1?"s":""}, after unpaid dues.`:(inc||b)?"Nothing left to spend after unpaid dues.":"";
}
function renderRepeats(){
  const m=$("month").value;
  const rows=Object.entries(repeats).filter(([,x])=>m>=x.start).flatMap(([id,x])=>{
    const done=entries.find(e=>e.repId===id&&e.repMonth===m);
    const box=el("div",null,"item");box.style.gridTemplateColumns="1fr auto";
    const info=el("div");info.append(el("div",`${x.category}${x.note?" · "+x.note:""} (${x.type})`),el("div",done?`Added ${fmt(Number(done.amount))}`:"Not added for this month","mute"));
    const stop=el("button","✕");stop.setAttribute("aria-label","Stop repeating");
    stop.onclick=()=>{if(stop.textContent==="✕")stop.textContent="Stop?";else{delete repeats[id];local();render()}};
    box.append(info,stop);
    if(done)return [box];
    const key=id+m,line=el("div",null,"row"),amt=el("input"),add=el("button","Add now");
    amt.type="number";amt.min="0.01";amt.step="0.01";amt.value=drafts[key]??x.amount;amt.oninput=()=>drafts[key]=amt.value;amt.setAttribute("aria-label","Amount for "+x.category);
    add.onclick=()=>{const amount=Number(amt.value);if(!(amount>0))return;delete drafts[key];
      save({id:"r"+id+m,type:x.type,amount,category:x.category,note:x.note,date:m===today.slice(0,7)?today:m+"-01",at:Date.now(),repId:id,repMonth:m})};
    line.append(amt,add);return [box,line]});
  $("repeats").replaceChildren(...(rows.length?rows:[el("div","None yet. Tick “Repeat every month” when adding an entry.")]));
}
function renderYear(){
  const y=$("month").value.slice(0,4),es=entries.filter(e=>String(e.date).startsWith(y)),sum=t=>es.filter(e=>e.type===t).reduce((a,e)=>a+Number(e.amount),0);
  const by={};es.filter(e=>e.type==="expense").forEach(e=>by[e.category]=(by[e.category]||0)+Number(e.amount));
  const top=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,3);
  $("yname").textContent=y;
  $("year").replaceChildren(el("div","Income: "+fmt(sum("income"))),el("div","Spent: "+fmt(sum("expense"))),el("div","Saved: "+fmt(sum("save")-sum("withdraw"))),el("div",top.length?"Top spending: "+top.map(([c,v])=>`${c} ${fmt(v)}`).join(", "):"No spending yet"));
}
$("search").oninput=$("ftype").onchange=()=>render();

function renderCustom(){
  const old=$("lcat").value;$("lcat").replaceChildren(...allCats("expense").map(c=>el("option",c)));if(allCats("expense").includes(old))$("lcat").value=old;
  const rows=["expense","income"].flatMap(t=>custom[t].map(c=>{
    const row=el("div",null,"item");row.style.gridTemplateColumns="1fr auto";
    const del=el("button","✕");del.setAttribute("aria-label","Remove category "+c);
    del.onclick=()=>{if(del.textContent==="✕")del.textContent="Remove?";else{custom[t]=custom[t].filter(x=>x!==c);if(t==="expense")delete limits[c];local();fillCats();render()}};
    row.append(el("div",`${c} (${t})`),del);return row}));
  $("customs").replaceChildren(...rows);
}
$("cform").onsubmit=ev=>{
  ev.preventDefault();if(!ready)return;const t=$("ctype").value,n=$("cname").value.trim();if(!n)return;
  if(allCats(t).some(c=>c.toLowerCase()===n.toLowerCase())){$("status").textContent="That category already exists.";return}
  custom[t].push(n);$("cname").value="";local();fillCats();render();
};
function renderMethods(m){
  const by={};m.filter(e=>e.type==="expense").forEach(e=>{const k=e.pay||"Not set";by[k]=(by[k]||0)+Number(e.amount)});
  const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>el("div",`${k}: ${fmt(v)}`));
  $("methods").replaceChildren(...(rows.length?rows:[el("div","No expenses this month")]));
}
function renderLoans(){
  const total={lent:0,borrowed:0};
  const rows=Object.entries(loans).sort((a,b)=>(a[1].paid>=a[1].amount)-(b[1].paid>=b[1].amount)).flatMap(([id,l])=>{
    const left=Math.round((l.amount-l.paid)*100)/100;total[l.dir]+=Math.max(0,left);
    const box=el("div",null,"item");box.style.gridTemplateColumns="1fr auto";
    const info=el("div");info.append(el("div",l.dir==="lent"?`${l.name} owes you`:`You owe ${l.name}`),el("div",(left>0?`${fmt(left)} of ${fmt(l.amount)} left`:`Settled, ${fmt(l.amount)}`)+` · ${l.date}`,"mute"));
    const del=el("button","✕");del.setAttribute("aria-label","Delete record");
    del.onclick=()=>{if(del.textContent==="✕")del.textContent="Delete?";else{delete loans[id];local();render()}};
    box.append(info,del);if(left<=0)return [box];
    const line=el("div",null,"row"),amt=el("input"),b=el("button","Paid back");
    amt.type="number";amt.min="0.01";amt.step="0.01";amt.value=drafts[id]??left;amt.oninput=()=>drafts[id]=amt.value;amt.setAttribute("aria-label","Amount paid back");
    b.onclick=()=>{const v=Number(amt.value);if(!(v>0))return;l.paid=Math.min(l.amount,l.paid+v);delete drafts[id];local();render()};
    line.append(amt,b);return [box,line]});
  $("owed").textContent=`Owed to you: ${fmt(total.lent)} · You owe: ${fmt(total.borrowed)}`;
  $("loans").replaceChildren(...(rows.length?rows:[el("div","Nothing recorded")]));
}
$("loanform").onsubmit=ev=>{
  ev.preventDefault();if(!ready)return;const name=$("lname").value.trim(),amount=Number($("lmoney").value);if(!name||!(amount>0))return;
  loans["l"+Date.now()]={dir:$("ldir").value,name,amount,paid:0,date:today};$("lname").value=$("lmoney").value="";local();render();
};
function reportLines(money){
  const m=$("month").value,[y,n]=m.split("-").map(Number),x=new Date(y,n-2,1),prev=`${x.getFullYear()}-${pad(x.getMonth()+1)}`;
  const get=k=>entries.filter(e=>String(e.date).startsWith(k)),sum=(es,t)=>es.filter(e=>e.type===t).reduce((a,e)=>a+Number(e.amount),0);
  const a=get(m),b=get(prev),vs=(p,q)=>p===q?"same as last month":`${p>q?"up":"down"} ${money(Math.abs(p-q))} from last month`;
  const line=(name,p,q)=>`${name}: ${money(p)} (${vs(p,q)})`;
  const cats=[...new Set([...a,...b].filter(e=>e.type==="expense").map(e=>e.category))];
  const of=(es,c)=>sum(es.filter(e=>e.category===c),"expense");
  return [line("Income",sum(a,"income"),sum(b,"income")),line("Spent",sum(a,"expense"),sum(b,"expense")),line("Saved",sum(a,"save")-sum(a,"withdraw"),sum(b,"save")-sum(b,"withdraw")),...cats.sort((p,q)=>of(a,q)-of(a,p)).map(c=>line(c,of(a,c),of(b,c)))];
}
function renderReport(){$("report").replaceChildren(...reportLines(fmt).map(t=>el("div",t)))}
// A small text-only PDF, built here so nothing leaves the phone. Standard PDF fonts have no rupee sign.
function makePdf(lines){
  const clean=t=>t.replace(/[^\x20-\x7e]/g,"?").replace(/([\\()])/g,"\\$1");
  const pages=[];for(let i=0;i<lines.length;i+=45)pages.push(lines.slice(i,i+45));
  const objs=["<</Type/Catalog/Pages 2 0 R>>",`<</Type/Pages/Kids[${pages.map((_,i)=>4+i*2+" 0 R").join(" ")}]/Count ${pages.length}>>`,"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  pages.forEach((p,i)=>{const body="BT /F1 11 Tf 16 TL 50 790 Td "+p.map(t=>`(${clean(t)}) Tj T*`).join(" ")+" ET";
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5+i*2} 0 R>>`,`<</Length ${body.length}>>\nstream\n${body}\nendstream`)});
  let out="%PDF-1.4\n";const at=objs.map((o,i)=>{const p=out.length;out+=`${i+1} 0 obj\n${o}\nendobj\n`;return p});
  const x=out.length;out+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+at.map(p=>String(p).padStart(10,"0")+" 00000 n \n").join("");
  return out+`trailer\n<</Size ${objs.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
}
$("pdf").onclick=()=>{
  const money=v=>(v<0?"-":"")+"Rs "+Math.abs(v).toLocaleString("en-IN",{maximumFractionDigits:2});
  download(`money-report-${$("month").value}.pdf`,makePdf([`Money report ${$("month").value}`,"",...reportLines(money)]),"application/pdf");
};
function setHidden(v){hidden=v;document.body.classList.toggle("hide",v);$("hide").textContent=v?"Show amounts":"Hide amounts";localStorage.setItem("moneytracker.hide",v?"1":"")}
$("hide").onclick=()=>{setHidden(!hidden);render()};
setHidden(!!localStorage.getItem("moneytracker.hide"));
$("pform").onsubmit=async ev=>{
  ev.preventDefault();if(!ready)return;const msg=$("pmsg"),next=$("pnew").value;
  if(next.length<6||next!==$("pnew2").value){msg.textContent="New passcode needs 6 or more characters, typed the same twice.";return}
  msg.textContent="Changing…";
  try{const box=JSON.parse(localStorage.getItem(STORE));await decrypt(box,await derive($("pold").value,unb64(box.salt)))}catch(e){msg.textContent="Current passcode is wrong.";return}
  await queue;const oldKey=key,oldSalt=salt,newSalt=crypto.getRandomValues(new Uint8Array(16)),newKey=await derive(next,newSalt);
  const before=localStorage.getItem(STORE);key=newKey;salt=newSalt;await local();
  if(localStorage.getItem(STORE)===before){key=oldKey;salt=oldSalt;msg.textContent="Could not change it. Your old passcode still works.";return}
  localStorage.removeItem(FP);fpState();$("pform").reset();
  msg.textContent="Passcode changed. Download a new backup; old backups still need the old passcode. Turn fingerprint on again if you use it.";
};
$("lform").onsubmit=ev=>{
  ev.preventDefault();if(!ready)return;const v=Number($("lamt").value);
  if(v>0)limits[$("lcat").value]=v;else delete limits[$("lcat").value];
  $("lamt").value="";local();render();
};
$("gform").onsubmit=async ev=>{
  ev.preventDefault();if(!ready)return;
  const name=$("gname").value.trim(),target=Number($("gtarget").value);if(!name||!(target>0))return;
  const id="g"+Date.now();
  try{goals[id]={name,target,by:$("gdate").value};$("gdate").value="";local();fillCats();render();$("gname").value="";$("gtarget").value=""}catch(e){failed()}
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
  download(`money-${$("month").value}.csv`,["Date,Type,Category,Amount,Note,Paid by",...inMonth().map(e=>[e.date,e.type,label(e),e.amount,e.note,e.pay].map(q).join(","))].join("\n"),"text/csv");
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
  openApp();
};
function openApp(){
  active=Date.now();
  $("pass").value=$("pass2").value="";$("lock").hidden=true;$("app").hidden=false;ready=true;
  $("month").value=today.slice(0,7);$("date").value=today;fillCats();render();remind();fpState();
}
// Fingerprint: the data key is wrapped by a secret that only the phone's passkey returns (WebAuthn PRF)
const FP="moneytracker.fingerprint",rand=n=>crypto.getRandomValues(new Uint8Array(n));
const fpRead=()=>{try{return JSON.parse(localStorage.getItem(FP))}catch(e){return null}};
async function fpSecret(id,prfSalt){
  const a=await navigator.credentials.get({publicKey:{challenge:rand(32),allowCredentials:[{type:"public-key",id}],userVerification:"required",extensions:{prf:{eval:{first:prfSalt}}}}});
  const out=a.getClientExtensionResults().prf?.results?.first;
  if(!out)throw new Error("unsupported");
  return crypto.subtle.importKey("raw",out,"AES-GCM",false,["encrypt","decrypt"]);
}
function fpState(){const on=!!fpRead();$("fpon").textContent=on?"Turn off":"Turn on";$("fpopen").hidden=!on}
$("fpon").onclick=async()=>{
  if(fpRead()){localStorage.removeItem(FP);fpState();$("fpmsg").textContent="Turned off. You can also delete the saved passkey in your phone's password manager.";return}
  try{
    const c=await navigator.credentials.create({publicKey:{challenge:rand(32),rp:{name:"Money Tracker"},user:{id:rand(16),name:"Money Tracker",displayName:"Money Tracker"},pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"preferred"},extensions:{prf:{}}}});
    if(!c.getClientExtensionResults().prf?.enabled)throw new Error("unsupported");
    const prfSalt=rand(32),iv=rand(12),wrap=await fpSecret(c.rawId,prfSalt);
    const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},wrap,await crypto.subtle.exportKey("raw",key));
    localStorage.setItem(FP,JSON.stringify({id:b64(c.rawId),prfSalt:b64(prfSalt),iv:b64(iv),data:b64(data)}));
    fpState();$("fpmsg").textContent="Fingerprint unlock is on.";
  }catch(e){$("fpmsg").textContent="Could not turn it on. Your phone or browser may not support it. Your passcode still works."}
};
$("fpopen").onclick=async()=>{
  $("lockerr").textContent="";
  try{
    const f=fpRead(),box=JSON.parse(localStorage.getItem(STORE));
    const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(f.iv)},await fpSecret(unb64(f.id),unb64(f.prfSalt)),unb64(f.data));
    key=await crypto.subtle.importKey("raw",raw,"AES-GCM",true,["encrypt","decrypt"]);
    salt=unb64(box.salt);load(await decrypt(box,key));openApp();
  }catch(e){key=null;$("lockerr").textContent="Fingerprint did not work. Use your passcode."}
};
fpState();
const LOCK="moneytracker.lockafter";let active=Date.now();
const limitMs=()=>(Number(localStorage.getItem(LOCK))||120)*1000;
$("lockafter").value=String(limitMs()/1000);$("lockafter").onchange=()=>localStorage.setItem(LOCK,$("lockafter").value);
const check=()=>{if(ready&&Date.now()-active>limitMs())location.reload()};
const touch=()=>{check();active=Date.now()};
["pointerdown","keydown","input","scroll"].forEach(t=>addEventListener(t,touch,{passive:true,capture:true}));
document.addEventListener("visibilitychange",()=>{if(document.hidden)active=Date.now();else check()});
setInterval(check,5000);
navigator.storage?.persist?.();
navigator.serviceWorker?.register("sw.js");
// Ask for the fingerprint as soon as the lock screen is in view; the button stays as a fallback
let asked=false;
async function autoFingerprint(){
  if(asked||ready||!fpRead()||document.visibilityState!=="visible")return;
  asked=true;
  await $("fpopen").onclick();
  if(!ready)$("lockerr").textContent="";
}
document.addEventListener("visibilitychange",autoFingerprint);
setTimeout(autoFingerprint,300);

// Side menu
const openMenu=v=>{$("side").hidden=$("shade").hidden=!v;document.body.style.overflow=v?"hidden":""};
$("menu").onclick=()=>{$("sidemsg").textContent="";openMenu(true)};
$("close").onclick=$("shade").onclick=()=>openMenu(false);
new MutationObserver(()=>$("sidemsg").textContent=$("status").textContent).observe($("status"),{childList:true});
