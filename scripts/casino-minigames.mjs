const MODULE_ID = "dcc-clubs";
const SYSTEMAI_SETTINGS_ID = "dcc-systemai";
const GAMES = [["hazard-wheel","Hazard Wheel"],["house-challenge","House Challenge"],["crown-and-cinders","Crown & Cinders"],["last-call","Last Call"],["pair-of-kings","Pair of Kings"],["wheel-of-fortune","Wheel of Fortune"]];
const d6 = () => Math.floor(Math.random()*6)+1;
const d12 = () => Math.floor(Math.random()*12)+1;
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => `${n} credits`;
function post(title, body) { return ChatMessage.create({speaker:{alias:"Desperado Casino Dealer"},content:`<h2>${title}</h2>${body}`}); }
function prompt(title, content, buttons) {
  return new Promise(resolve => new Dialog({title,content,buttons:Object.fromEntries(Object.entries(buttons).map(([k,v])=>[k,{label:v.label,callback:html=>resolve(v.run(html))}])),default:Object.keys(buttons)[0],close:()=>resolve(null)}).render(true));
}
function parsePlayers(raw,min,max,minStake,maxStake,side=false) {
  const players=raw.split("\n").map(line=>{
    const [name,stakeText,sideText,callText]=line.split("|").map(x=>x.trim());
    return {name,stake:Number(stakeText),side:sideText?Number(sideText):0,call:callText||""};
  }).filter(p=>p.name);
  if(players.length<min||players.length>max||players.some(p=>!Number.isInteger(p.stake)||p.stake<minStake||p.stake>maxStake||!Number.isInteger(p.side)||p.side<0||p.side>(side?5:0))) throw new Error(`Enter ${min}–${max} players, stakes ${minStake}–${maxStake}, and side stakes 0–5 where used.`);
  return players;
}
async function playerSetup(title,desc,min,max,minStake,maxStake,side=false) {
  const sample=side?"Player 1 | 10 | 2 | 4\nPlayer 2 | 10 | 0 | ":"Player 1 | 10\nPlayer 2 | 10";
  const raw=await prompt(title,`<p>${desc}</p><p>One player per line: <code>Name | stake${side?" | side stake | exact result or low/middle/high":""}</code></p><textarea name="players" style="width:100%;height:120px">${sample}</textarea>`,{go:{label:"Start",run:h=>h.find("[name=players]").val()}});
  if(raw===null)return null;
  try{return parsePlayers(raw,min,max,minStake,maxStake,side);}catch(e){ui.notifications.error(e.message);return playerSetup(title,desc,min,max,minStake,maxStake,side);}
}
async function hazardWheel(){
  const ps=await playerSetup("Hazard Wheel","Independent wagers; main stake 10–50. Optional exact-result side wager 0–5.",1,20,10,50,true);if(!ps)return;
  const r=d6(),rows=ps.map(p=>{const main=r===1?0:r<=3?p.stake:r<=5?Math.floor(p.stake*1.25):Math.floor(p.stake*1.5);const side=p.side&&Number(p.call)===r?p.side*4:0;return `<tr><td>${esc(p.name)}</td><td>${p.stake}</td><td>${main}</td><td>${side}</td></tr>`;}).join("");
  post("Hazard Wheel",`<p>Shared 1d6 result: <b>${r}</b>.</p><table><tr><th>Player</th><th>Stake</th><th>Main return</th><th>Exact side return</th></tr>${rows}</table><p>Returns include stake. Exact-result side wager pays 4× total return. GM distributes credits.</p>`);
}
async function wheelFortune(){
  const ps=await playerSetup("Wheel of Fortune","Independent wagers; main stake 5–50. Optional color side wager 0–5; call low, middle, or high.",1,20,5,50,true);if(!ps)return;
  const r=d12(),band=r<=5?"Empty purse":r<=8?"Fortune's favor":r<=10?"Silver prize":r===11?"Golden prize":"Grand fortune",mult=r<=5?0:r<=8?1:r<=10?1.5:r===11?3:5,group=r<=4?"low":r<=8?"middle":"high";
  const rows=ps.map(p=>{const main=Math.floor(p.stake*mult),side=p.side&&p.call.toLowerCase()===group?p.side*2:0;return `<tr><td>${esc(p.name)}</td><td>${p.stake}</td><td>${main}</td><td>${side}</td></tr>`;}).join("");
  post("Wheel of Fortune",`<p>Shared 1d12 result: <b>${r} — ${band}</b> (${group}).</p><table><tr><th>Player</th><th>Stake</th><th>Main return</th><th>Color side return</th></tr>${rows}</table><p>Main returns include stake; matching low (1–4), middle (5–8), or high (9–12) side bets return 2× stake total.</p>`);
}
async function houseChallenge(){
  const x=await prompt("House Challenge",'<p>Two contestants stake equally (10–100). Enter their agreed contest check totals.</p><label>Contestant A <input name="a"></label><label>Contestant B <input name="b"></label><label>Stake each <input name="stake" type="number" min="10" max="100" value="10"></label><label>A check total <input name="ra" type="number"></label><label>B check total <input name="rb" type="number"></label>',{resolve:{label:"Resolve",run:h=>({a:h.find("[name=a]").val(),b:h.find("[name=b]").val(),stake:Number(h.find("[name=stake]").val()),ra:Number(h.find("[name=ra]").val()),rb:Number(h.find("[name=rb]").val())})}});
  if(!x)return;if(!x.a||!x.b||!Number.isInteger(x.stake)||x.stake<10||x.stake>100||!Number.isFinite(x.ra)||!Number.isFinite(x.rb))return ui.notifications.error("Enter two names, a valid stake, and both check totals.");
  const pot=x.stake*2,fee=Math.floor(pot*.1);
  if(x.ra===x.rb){
    const sd=await prompt("House Challenge — Tie","Play a different-approach sudden-death check or split the pot?",{sudden:{label:"Sudden death",run:()=>true},split:{label:"Split pot",run:()=>false}});
    if(!sd)return post("House Challenge — Tie",`<p>Split ${money(pot)}; house fee waived.</p>`);
    const y=await prompt("House Challenge — Sudden Death",`<p>Enter new check totals using a different agreed approach.</p><label>${esc(x.a)} <input name="a" type="number"></label><label>${esc(x.b)} <input name="b" type="number"></label>`,{resolve:{label:"Resolve",run:h=>({a:Number(h.find("[name=a]").val()),b:Number(h.find("[name=b]").val())})}});
    if(!y||!Number.isFinite(y.a)||!Number.isFinite(y.b))return ui.notifications.error("Enter both sudden-death check totals.");
    if(y.a===y.b)return post("House Challenge — Second Tie",`<p>Split ${money(pot)}; house fee waived.</p>`);
    const winner=y.a>y.b?x.a:x.b;return post("House Challenge — Sudden Death",`<p>${esc(x.a)}: ${y.a}; ${esc(x.b)}: ${y.b}. <b>${esc(winner)}</b> receives ${money(pot-fee)} after the 10% fee.</p>`);
  }
  const winner=x.ra>x.rb?x.a:x.b;post("House Challenge",`<p>${esc(x.a)}: ${x.ra}; ${esc(x.b)}: ${x.rb}.</p><p><b>${esc(winner)}</b> receives ${money(pot-fee)} after the 10% house fee (${money(fee)}).</p>`);
}
async function crownAndCinders(){
  const ps=await playerSetup("Crown & Cinders","2–8 players; stake 5–20. Each player chooses call, raise once by one stake, or fold.",2,8,5,20);if(!ps)return;
  const target=d6()+d6(),out=[];
  for(const p of ps){
    const choice=await prompt(`Crown & Cinders — ${p.name}`,`<p>Dealer target is <b>${target}</b>.</p>`,{call:{label:"Call",run:()=>"call"},raise:{label:"Raise",run:()=>"raise"},fold:{label:"Fold",run:()=>"fold"}});
    if(choice!=="call"&&choice!=="raise"){out.push(`<li>${esc(p.name)} folded; loses ${money(p.stake)}.</li>`);continue;}
    const committed=p.stake*(choice==="raise"?2:1),total=d6()+d6(),base=total>target?committed*2:total===target?committed:0,bonus=total===12?p.stake:0,ret=base+bonus;
    out.push(`<li>${esc(p.name)} rolled ${total}; committed ${committed}; return ${ret}${bonus?` (includes natural-12 bonus of ${bonus})`:""}.</li>`);
  }
  post("Crown & Cinders",`<p>Dealer target: <b>${target}</b>.</p><ul>${out.join("")}</ul><p>Higher wins at 2× committed; tie pushes; lower loses. GM handles natural-12 bonus and credit distribution.</p>`);
}
async function lastCall(){
  const ps=await playerSetup("Last Call","1–6 independent players; stake 5–25. Bank or press after each roll; maximum four presses after the opening roll.",1,6,5,25);if(!ps)return;
  const out=[];
  for(const p of ps){let total=0,presses=0,ret=0,reason="";while(true){const die=d6();total+=die;if(die===1){reason="natural 1 — lost";break;}if(total>=21){reason="bust — lost";break;}
    const bank=await prompt(`Last Call — ${p.name}`,`<p>Rolled ${die}; running total <b>${total}</b>.</p>`,{bank:{label:"Bank",run:()=>"bank"},press:{label:"Press",run:()=>"press"}});
    if(bank!=="press"){ret=total>=15?p.stake*2:p.stake;reason=`banked at ${total}`;break;}
    if(presses>=4){ret=total>=15?p.stake*2:p.stake;reason="maximum presses reached; auto-banked";break;}presses++;
  }out.push(`<li>${esc(p.name)}: ${reason}; total ${total}; return ${money(ret)}.</li>`);}
  post("Last Call",`<ul>${out.join("")}</ul><p>Bank at 2–14 returns 1×; bank at 15–20 returns 2×; natural 1 or 21+ returns 0.</p>`);
}
async function pairOfKings(){
  const x=await prompt("Pair of Kings",'<p>Two players, equal stakes 10–40. Enter Personality totals for initiative. The tool secretly rolls each 2d6 hand.</p><label>Player A <input name="a"></label><label>Player B <input name="b"></label><label>Stake each <input name="stake" type="number" min="10" max="40" value="20"></label><label>A Personality <input name="pa" type="number"></label><label>B Personality <input name="pb" type="number"></label>',{deal:{label:"Deal",run:h=>({a:h.find("[name=a]").val(),b:h.find("[name=b]").val(),stake:Number(h.find("[name=stake]").val()),pa:Number(h.find("[name=pa]").val()),pb:Number(h.find("[name=pb]").val())})}});
  if(!x)return;if(!x.a||!x.b||!Number.isInteger(x.stake)||x.stake<10||x.stake>40||!Number.isFinite(x.pa)||!Number.isFinite(x.pb))return ui.notifications.error("Enter two names, valid equal stakes, and Personality totals.");
  const a=d6()+d6(),b=d6()+d6(),first=x.pa>=x.pb?x.a:x.b,second=first===x.a?x.b:x.a;
  const firstRaise=await prompt("Pair of Kings — Betting",`<p>${esc(first)} has initiative. Raise 5 credits or stand?</p>`,{raise:{label:"Raise 5",run:()=>true},stand:{label:"Stand",run:()=>false}});
  let raiser=firstRaise?first:null;
  if(!raiser){const secondRaise=await prompt("Pair of Kings — Betting",`<p>${esc(second)} may raise 5 credits or stand.</p>`,{raise:{label:"Raise 5",run:()=>true},stand:{label:"Stand",run:()=>false}});if(secondRaise)raiser=second;}
  let pot=x.stake*2+(raiser?5:0);
  if(raiser){const opponent=raiser===x.a?x.b:x.a;const called=await prompt("Pair of Kings — Response",`<p>${esc(opponent)}: call the 5-credit raise or fold?</p>`,{call:{label:"Call",run:()=>true},fold:{label:"Fold",run:()=>false}});if(!called){const fee=Math.floor(pot*.1);return post("Pair of Kings",`<p>${esc(opponent)} folded. ${esc(raiser)} receives ${money(pot-fee)} after the 10% fee.</p>`);}pot+=5;}
  const fee=Math.floor(pot*.1);
  if(a===b){const sd=await prompt("Pair of Kings — Tie","Play sudden death (1d6 each, one reroll if tied) or split?",{sudden:{label:"Sudden death",run:()=>true},split:{label:"Split pot",run:()=>false}});if(!sd)return post("Pair of Kings — Tie",`<p>Split ${money(pot)}; house fee waived.</p>`);let da=d6(),db=d6();if(da===db){da=d6();db=d6();}if(da===db)return post("Pair of Kings — Second Tie",`<p>Dice tied twice. Split ${money(pot)}.</p>`);const winner=da>db?x.a:x.b;return post("Pair of Kings — Sudden Death",`<p>${esc(x.a)} rolled ${da}; ${esc(x.b)} rolled ${db}. ${esc(winner)} receives ${money(pot-fee)}.</p>`);}
  const winner=a>b?x.a:x.b;post("Pair of Kings — Reveal",`<p>${esc(x.a)}: ${a}; ${esc(x.b)}: ${b}.</p><p><b>${esc(winner)}</b> receives ${money(pot-fee)} after the 10% fee.</p>`);
}
async function runGame(id){if(!game.user.isGM)return ui.notifications.warn("Only the GM can operate casino games.");try{if(id==="hazard-wheel")return await hazardWheel();if(id==="wheel-of-fortune")return await wheelFortune();if(id==="house-challenge")return await houseChallenge();if(id==="crown-and-cinders")return await crownAndCinders();if(id==="last-call")return await lastCall();if(id==="pair-of-kings")return await pairOfKings();}catch(e){console.error("DCC Clubs | Casino minigame",e);ui.notifications.error(e.message);}}
class CasinoMinigamesMenu extends FormApplication{
  static get defaultOptions(){return foundry.utils.mergeObject(super.defaultOptions,{id:"dcc-clubs-casino-games",title:"Desperado Casino Minigames",width:460,height:"auto"});}
  async _renderInner(){const root=document.createElement("div");root.innerHTML='<h2>Desperado Casino</h2><p>GM-operated game workflows. Credit transfers remain under GM control.</p>'+GAMES.map(([id,name])=>`<p><button type="button" data-game="${id}" style="width:100%">Run ${name}</button></p>`).join("");root.querySelectorAll("button").forEach(button=>button.addEventListener("click",()=>runGame(button.dataset.game)));return root;}
  async _updateObject(){}
}
Hooks.once("init",()=>game.settings.registerMenu(SYSTEMAI_SETTINGS_ID,"dccClubsCasinoMinigames",{name:"Desperado Casino Minigames",label:"Open Casino Minigames",hint:"Run GM-assisted casino games.",icon:"fas fa-dice",type:CasinoMinigamesMenu,restricted:true}));
