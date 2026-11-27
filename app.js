(() => {
'use strict';
const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money0 = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const pct = (v, d=2) => v==null || !isFinite(v) ? '—' : (v>=0?'+':'') + (v*100).toFixed(d) + '%';
const signed = v => (v>=0?'+':'−') + money.format(Math.abs(v));
const cls = v => v>0.0000001 ? 'up' : v< -0.0000001 ? 'down' : '';
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const { synth, DATASETS, parseCSV, sma, rsi, prevMax, prevMin, STRATS, backtest, metrics } = window.PaperDeskCore;


function dsBars(k){const ds=DATASETS[k];return ds._b||(ds._b=ds.bars())}
function renderTape(){
  const items=Object.keys(DATASETS).map(k=>[DATASETS[k].name,dsBars(k)]);
  if(D.csv)items.push([D.csv.name,D.csv.bars]);
  const html=items.map(([n,b])=>{const l=b.at(-1).c,ch=l/b.at(-2).c-1;return `<span><b>${n}</b> ${l.toFixed(2)} <em class="${cls(ch)}">${ch>=0?'▲':'▼'} ${pct(ch)}</em></span><span class="sep">✦</span>`}).join('')+'<span>PAPER MONEY ONLY</span><span class="sep">✦</span>';
  $('tape').innerHTML=html.repeat(4);
}
const D={key:'trend',name:'SIM-TRND',bars:dsBars('trend'),real:false};

/* ---------- Indicators ---------- */

/* ---------- Charts ---------- */
function niceTicks(min,max,count){const span=max-min||1,raw=span/count,mag=10**Math.floor(Math.log10(raw)),n=raw/mag,step=(n<1.5?1:n<3?2:n<7?5:10)*mag,out=[];for(let v=Math.ceil(min/step)*step;v<=max+step*1e-6;v+=step)out.push(+v.toPrecision(12));return out}
function canvasCtx(cv){const r=cv.getBoundingClientRect(),dpr=window.devicePixelRatio||1;cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return{ctx,w:r.width,h:r.height}}
const PAD={l:6,r:62,t:10,b:24};
function axisLabel(v){const a=Math.abs(v);if(a>=1e6)return '$'+(v/1e6).toFixed(a>=1e7?0:1)+'M';if(a>=1e4)return '$'+(v/1e3).toFixed(a>=1e5?0:1)+'k';if(a>=100)return '$'+v.toFixed(0);return '$'+v.toFixed(a>=10?1:2)}

/* Draws a price or value chart. spec: {dates, from, to, candles?: bars, lines:[{data,color,width,dash,fill}], marks, hline, hover} */
function drawChart(cv, spec){
  const {ctx,w,h}=canvasCtx(cv);
  const col={grid:cssVar('--grid'),muted:cssVar('--muted'),fg:cssVar('--fg'),up:cssVar('--up'),down:cssVar('--down'),accent:cssVar('--accent'),surface:cssVar('--surface'),line:cssVar('--line')};
  const from=spec.from,to=spec.to,n=to-from+1;
  let lo=Infinity,hi=-Infinity;
  for(let i=from;i<=to;i++){
    if(spec.candles){lo=Math.min(lo,spec.candles[i].l);hi=Math.max(hi,spec.candles[i].h)}
    for(const L of spec.lines||[]){const v=L.data[i];if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v)}}
  }
  if(spec.hline!=null){lo=Math.min(lo,spec.hline);hi=Math.max(hi,spec.hline)}
  const padv=(hi-lo)*0.06||hi*0.05||1;lo-=padv;hi+=padv;
  const pw=w-PAD.l-PAD.r,ph=h-PAD.t-PAD.b;
  const step=pw/n;
  const X=i=>PAD.l+(i-from+0.5)*step;
  const Y=v=>PAD.t+(hi-v)/(hi-lo)*ph;
  ctx.font=`11px ${cssVar('--font-mono')}`;ctx.textBaseline='middle';
  // grid + y labels
  for(const t of niceTicks(lo,hi,5)){const y=Y(t);if(y<PAD.t||y>PAD.t+ph)continue;ctx.strokeStyle=col.grid;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(PAD.l,Math.round(y)+.5);ctx.lineTo(PAD.l+pw,Math.round(y)+.5);ctx.stroke();ctx.fillStyle=col.muted;ctx.textAlign='left';ctx.fillText(axisLabel(t),PAD.l+pw+8,y)}
  // x labels
  const labels=Math.max(2,Math.min(6,Math.floor(pw/110)));ctx.textBaseline='alphabetic';
  for(let k=0;k<labels;k++){const i=Math.round(from+(n-1)*k/(labels-1));const x=X(i);ctx.fillStyle=col.muted;ctx.textAlign=k===0?'left':k===labels-1?'right':'center';const d=spec.dates[i];ctx.fillText(n>260?d.slice(0,7):d.slice(2),k===0?Math.max(x,PAD.l):k===labels-1?Math.min(x,PAD.l+pw):x,h-6)}
  ctx.save();ctx.beginPath();ctx.rect(PAD.l,PAD.t,pw,ph);ctx.clip();
  // candles or close line
  if(spec.candles){
    const b=spec.candles;
    if(step>=3){
      const bw=Math.max(1,Math.min(10,step*0.62));
      for(let i=from;i<=to;i++){const c=b[i],up=c.c>=c.o,x=X(i);ctx.strokeStyle=ctx.fillStyle=up?col.up:col.down;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(x)+.5,Y(c.h));ctx.lineTo(Math.round(x)+.5,Y(c.l));ctx.stroke();const y1=Y(Math.max(c.o,c.c)),y2=Y(Math.min(c.o,c.c));ctx.fillRect(x-bw/2,y1,bw,Math.max(1,y2-y1))}
    } else {
      ctx.strokeStyle=col.fg;ctx.lineWidth=1.25;ctx.beginPath();for(let i=from;i<=to;i++){const x=X(i),y=Y(b[i].c);i===from?ctx.moveTo(x,y):ctx.lineTo(x,y)}ctx.stroke();
    }
  }
  for(const L of spec.lines||[]){
    const c=L.color||col.accent;ctx.strokeStyle=c;if(L.holo){const g=ctx.createLinearGradient(PAD.l,0,PAD.l+pw,0);g.addColorStop(0,cssVar('--accent-2'));g.addColorStop(.5,cssVar('--accent'));g.addColorStop(1,cssVar('--accent-3'));ctx.strokeStyle=g}if(L.glow){ctx.shadowColor=c;ctx.shadowBlur=16}ctx.lineWidth=L.width||1.5;ctx.setLineDash(L.dash||[]);ctx.beginPath();let started=false,firstX=0,lastX=0;
    for(let i=from;i<=to;i++){const v=L.data[i];if(v==null){continue}const x=X(i),y=Y(v);if(!started){ctx.moveTo(x,y);started=true;firstX=x}else ctx.lineTo(x,y);lastX=x}
    ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;
    if(L.fill&&started){ctx.lineTo(lastX,PAD.t+ph);ctx.lineTo(firstX,PAD.t+ph);ctx.closePath();const g=ctx.createLinearGradient(0,PAD.t,0,PAD.t+ph);g.addColorStop(0,cssVar('--accent-soft'));g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fill()}
    if(L.endDot){const v=L.data[to];if(v!=null){ctx.fillStyle=c;ctx.beginPath();ctx.arc(X(to),Y(v),3.5,0,Math.PI*2);ctx.fill()}}
  }
  if(spec.hline!=null){ctx.strokeStyle=col.accent;ctx.setLineDash([5,4]);ctx.lineWidth=1;const y=Math.round(Y(spec.hline))+.5;ctx.beginPath();ctx.moveTo(PAD.l,y);ctx.lineTo(PAD.l+pw,y);ctx.stroke();ctx.setLineDash([])}
  // trade markers
  for(const m of spec.marks||[]){
    if(m.i<from||m.i>to)continue;const x=X(m.i),b=spec.candles?spec.candles[m.i]:null;
    if(m.type==='buy'){const y=(b?Y(b.l):Y(m.px))+9;ctx.fillStyle=col.up;ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x-5,y+3);ctx.lineTo(x+5,y+3);ctx.closePath();ctx.fill()}
    else if(m.type==='sell'||m.type==='short'){const y=(b?Y(b.h):Y(m.px))-9;ctx.fillStyle=col.down;ctx.beginPath();ctx.moveTo(x,y+6);ctx.lineTo(x-5,y-3);ctx.lineTo(x+5,y-3);ctx.closePath();ctx.fill()}
    else {ctx.strokeStyle=col.fg;ctx.fillStyle=col.surface;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,Y(m.px),3.5,0,Math.PI*2);ctx.fill();ctx.stroke()}
  }
  // hover crosshair
  if(spec.hover!=null&&spec.hover>=from&&spec.hover<=to){const x=Math.round(X(spec.hover))+.5;ctx.strokeStyle=col.muted;ctx.lineWidth=1;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(x,PAD.t);ctx.lineTo(x,PAD.t+ph);ctx.stroke();ctx.setLineDash([])}
  ctx.restore();
  // frame
  ctx.strokeStyle=col.line;ctx.lineWidth=1;ctx.strokeRect(PAD.l+.5,PAD.t+.5,pw-1,ph-1);
  return {indexAt:x=>Math.max(from,Math.min(to,Math.floor((x-PAD.l)/step)+from))};
}
function attachHover(cv, getState, onHover){
  const handler=e=>{const st=getState();if(!st||!st.geom)return;const r=cv.getBoundingClientRect();const pt=e.touches?e.touches[0]:e;onHover(st.geom.indexAt(pt.clientX-r.left))};
  cv.addEventListener('mousemove',handler);cv.addEventListener('touchmove',handler,{passive:true});
  cv.addEventListener('mouseleave',()=>onHover(null));
}

/* ---------- Paper trading ---------- */
const START_AT=60;
const P={i:START_AT,startI:START_AT,start:10000,cash:10000,pos:0,avg:0,realized:0,fees:0,trades:[],marks:[],timer:null,hover:null,geom:null};
const pNum=(id,def)=>{const v=parseFloat($(id).value);return isFinite(v)&&v>=0?v:def};

function paperReset(msg){
  paperStop();
  const startAt=Math.min(START_AT,D.bars.length-20);
  Object.assign(P,{i:startAt,startI:startAt,start:Math.max(100,pNum('pCap',10000)),pos:0,avg:0,realized:0,fees:0,trades:[],marks:[],hover:null});
  P.cash=P.start;
  setStatus(msg||'',msg?'ok':'');
  renderPaper();
}
function price(){return D.bars[P.i].c}
function equity(){return P.cash+P.pos*price()}
function setStatus(t,kind){const el=$('pStatus');el.textContent=t;el.className='status'+(kind?' '+kind:'')}

function trade(side, qty){
  qty=Math.floor(qty);
  if(!(qty>0)){setStatus('Enter a whole number of shares above zero.','err');return}
  const slip=pNum('pSlip',0)/1e4, fee=pNum('pComm',0), px=side>0?price()*(1+slip):price()*(1-slip), q=side*qty;
  let pos=P.pos,avg=P.avg,realized=P.realized,cash=P.cash-q*px-fee;
  if(pos===0||Math.sign(pos)===Math.sign(q)){avg=(avg*Math.abs(pos)+px*qty)/(Math.abs(pos)+qty);pos+=q}
  else{const closing=Math.min(qty,Math.abs(pos));realized+=closing*(px-avg)*Math.sign(pos);const old=pos;pos+=q;if(pos===0)avg=0;else if(Math.sign(pos)!==Math.sign(old))avg=px}
  const eqAfter=cash+pos*price();
  if(pos>0&&cash< -1e-9){setStatus(`Not enough cash. ${qty} shares cost ${money.format(qty*px+fee)} and you have ${money.format(P.cash)}.`,'err');return}
  if(pos<0&&!$('pShort').checked){setStatus('You can only sell shares you own. Turn on short selling in Account settings to sell more.','err');return}
  if(pos<0&&Math.abs(pos)*price()>eqAfter+1e-9){setStatus('That short would be larger than your account value.','err');return}
  realized-=fee;
  const pnl=realized-P.realized;
  Object.assign(P,{pos,avg,cash,realized,fees:P.fees+fee});
  P.trades.unshift({d:D.bars[P.i].d,side,qty,px,fee,pnl});
  P.marks.push({i:P.i,type:side>0?'buy':'sell',px});
  setStatus(`${side>0?'Bought':'Sold'} ${qty} at ${money.format(px)}.`,'ok');
  renderPaper();
}
function maxQty(){
  const slip=pNum('pSlip',0)/1e4,fee=pNum('pComm',0),px=price()*(1+slip);
  if(P.pos<0)return Math.abs(P.pos);
  return Math.max(0,Math.floor((P.cash-fee)/px));
}
function nextBar(){
  if(P.i>=D.bars.length-1){paperStop();setStatus('That was the last day of data. Start over to try again.','ok');return false}
  P.i++;renderPaper();return true;
}
function paperPlay(){if(P.timer){paperStop();return}$('pPlay').textContent='Pause';const tick=()=>{if(!nextBar())return;P.timer=setTimeout(tick,+$('pSpeed').value)};P.timer=setTimeout(tick,+$('pSpeed').value)}
function paperStop(){clearTimeout(P.timer);P.timer=null;$('pPlay').textContent='Play'}

function renderPaper(){
  const b=D.bars,i=P.i,px=b[i].c,eq=equity(),ret=eq/P.start-1;
  $('pTicker').textContent=D.name;
  $('pBarInfo').textContent=`${b[i].d} · day ${i-P.startI+1} of ${b.length-P.startI}`;
  $('pEquity').textContent=money.format(eq);
  $('pReturn').textContent=`${signed(eq-P.start)} (${pct(ret)})`;$('pReturn').className='mono '+cls(ret);
  $('pCash').textContent=money.format(P.cash);
  $('pPos').textContent=P.pos===0?'None':(P.pos>0?'':'Short ')+Math.abs(P.pos).toLocaleString();
  $('pAvg').textContent=P.pos===0?'—':money.format(P.avg);
  const un=P.pos*(px-P.avg);$('pUnreal').textContent=P.pos===0?'—':signed(un);$('pUnreal').className=cls(un);
  $('pReal').textContent=signed(P.realized);$('pReal').className=cls(P.realized);
  $('pFees').textContent=money.format(P.fees);
  const bh=px/b[P.startI].c-1;$('pBH').textContent=pct(bh);$('pBH').className=cls(bh);
  const prev=i>0?b[i-1].c:px,ch=px/prev-1;
  $('pPrice').innerHTML=`${money.format(px)} <span class="${cls(ch)}">${pct(ch)}</span>`;
  $('pNext').disabled=i>=b.length-1;
  $('pFlat').disabled=P.pos===0;
  const tb=$('pTrades');
  tb.innerHTML=P.trades.length?P.trades.map(t=>`<tr><td>${t.d}</td><td class="l"><span class="side ${t.side>0?'b':'s'}">${t.side>0?'Buy':'Sell'}</span></td><td>${t.qty.toLocaleString()}</td><td>${money.format(t.px)}</td><td>${money.format(t.fee)}</td><td class="${cls(t.pnl)}">${Math.abs(t.pnl)<0.005?'—':signed(t.pnl)}</td></tr>`).join(''):`<tr><td colspan="6" class="empty">No trades yet. Pick a number of shares and press Buy.</td></tr>`;
  drawPaper();
}
function drawPaper(){
  const from=Math.max(0,P.i-119);
  P.geom=drawChart($('pChart'),{dates:D.bars.map(x=>x.d),from,to:P.i,candles:D.bars,marks:P.marks,hline:P.pos!==0?P.avg:null,hover:P.hover});
  const k=P.hover??P.i,c=D.bars[k];
  $('pReadout').textContent=`${c.d}  O ${c.o.toFixed(2)}  H ${c.h.toFixed(2)}  L ${c.l.toFixed(2)}  C ${c.c.toFixed(2)}`+(P.pos!==0&&P.hover==null?`   · dashed line = your average cost`:'');
}
attachHover($('pChart'),()=>P,k=>{P.hover=k;drawPaper()});

$('pNext').onclick=()=>{paperStop();nextBar()};
$('pPlay').onclick=paperPlay;
$('pReset').onclick=()=>paperReset('Started a fresh session.');
$('pBuy').onclick=()=>trade(1,+$('pQty').value);
$('pSell').onclick=()=>trade(-1,+$('pQty').value);
$('pMax').onclick=()=>{$('pQty').value=maxQty()||1};
$('pFlat').onclick=()=>{if(P.pos)trade(P.pos>0?-1:1,Math.abs(P.pos))};
document.addEventListener('keydown',e=>{
  if(location.hash==='#backtest'||e.metaKey||e.ctrlKey||e.altKey)return;
  const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='SELECT'||t.tagName==='TEXTAREA'))return;
  if(e.key==='ArrowRight'){e.preventDefault();paperStop();nextBar()}
  else if(e.key===' '&&t.tagName!=='BUTTON'){e.preventDefault();paperPlay()}
  else if(e.key==='b'||e.key==='B')trade(1,+$('pQty').value);
  else if(e.key==='s'||e.key==='S')trade(-1,+$('pQty').value);
});

/* ---------- Backtest ---------- */
const B={geomE:null,geomP:null,hover:null,res:null};
const stratParams={};

function renderParams(){
  const key=$('bStrat').value,S=STRATS[key];
  $('bDesc').textContent=S.desc;
  stratParams[key]=stratParams[key]||Object.fromEntries(S.params.map(p=>[p.k,p.v]));
  $('bParams').innerHTML=S.params.map((p,idx)=>`<div class="field${S.params.length%2&&idx===S.params.length-1?' full':''}"><label class="label" for="bp-${key}-${p.k}">${p.label}</label><input type="number" id="bp-${key}-${p.k}" data-k="${p.k}" value="${stratParams[key][p.k]}" min="${p.min}" ${p.max?`max="${p.max}"`:''} step="1"></div>`).join('');
  $('bParams').querySelectorAll('input').forEach(el=>el.addEventListener('input',()=>{const v=parseFloat(el.value);if(isFinite(v))stratParams[key][el.dataset.k]=v;runBacktest()}));
}

function runBacktest(){
  const key=$('bStrat').value,S=STRATS[key],p=stratParams[key]||{};
  const err=S.check(p);$('bStatus').textContent=err||'';
  if(err)return;
  const cfg={cap:Math.max(100,pNum('bCap',10000)),size:Math.min(100,Math.max(1,pNum('bSize',100)))/100,fee:pNum('bComm',0),slip:pNum('bSlip',0)};
  const sig=S.run(D.bars,p,$('bShort').checked);
  B.res={...backtest(D.bars,sig.target,cfg),overlays:sig.overlays,cfg};
  renderBacktest();
}
function renderBacktest(){
  const {m,mb,trades}=B.res;
  const card=(label,v,sub,c)=>`<div class="metric"><span class="label">${label}</span><span class="v ${c||''}">${v}</span><span class="s">${sub}</span></div>`;
  $('bMetrics').innerHTML=[
    card('Total return',pct(m.total,1),`Buy & hold ${pct(mb.total,1)}`,cls(m.total)),
    card('Ending value',money0.format(m.end),`from ${money0.format(B.res.cfg.cap)}`),
    card('Yearly return',pct(m.cagr,1),`Buy & hold ${pct(mb.cagr,1)}`,cls(m.cagr)),
    card('Worst drop',pct(m.mdd,1),`Buy & hold ${pct(mb.mdd,1)}`,m.mdd<-0.0001?'down':''),
    card('Sharpe ratio',m.sharpe.toFixed(2),`Buy & hold ${mb.sharpe.toFixed(2)}`),
    card('Trades',m.trades.toString(),trades.some(t=>t.open)?'plus 1 still open':'all closed'),
    card('Win rate',m.win==null?'—':Math.round(m.win*100)+'%','of closed trades'),
    card('Time invested',Math.round(m.exposure*100)+'%','of trading days'),
  ].join('');
  const leg=B.res.overlays.map(o=>`<span><i style="background:var(--${o.color})"></i>${o.name}</span>`).join('');
  $('bPriceLegend').innerHTML=`<span><span class="up">▲</span> buy</span>${$('bShort').checked?'<span><span class="down">▼</span> short</span>':''}<span>○ exit</span>${leg}`;
  $('bTrades').innerHTML=trades.length?trades.slice().reverse().map(t=>`<tr><td class="l"><span class="side ${t.side==='Long'?'b':'s'}">${t.side}</span></td><td class="l">${t.inD}</td><td class="l">${t.outD}</td><td>${t.qty.toLocaleString()}</td><td>${money.format(t.inPx)}</td><td>${money.format(t.outPx)}</td><td class="${cls(t.ret)}">${pct(t.ret,1)}</td><td class="${cls(t.pnl)}">${signed(t.pnl)}</td></tr>`).join(''):`<tr><td colspan="8" class="empty">This rule never triggered on this data. Try shorter windows or different levels.</td></tr>`;
  drawBacktest();
}
function drawBacktest(){
  if(!B.res||$('view-backtest').hidden)return;
  const dates=D.bars.map(x=>x.d),to=D.bars.length-1,{eq,bh,marks,overlays}=B.res;
  B.geomE=drawChart($('bEquity'),{dates,from:0,to,lines:[{data:bh,color:cssVar('--muted'),width:1.25,dash:[4,3]},{data:eq,color:cssVar('--accent'),width:2.5,fill:true,endDot:true,holo:true,glow:true}],hover:B.hover});
  B.geomP=drawChart($('bPrice'),{dates,from:0,to,candles:D.bars,lines:overlays.map(o=>({data:o.data,color:cssVar('--'+o.color),width:1.25})),marks,hover:B.hover});
  const k=B.hover??to;
  $('bEqReadout').textContent=`${dates[k]}  Strategy ${money.format(eq[k])}  ·  Buy & hold ${money.format(bh[k])}`;
  const c=D.bars[k];$('bPxReadout').textContent=`${dates[k]}  Close ${c.c.toFixed(2)}`+overlays.map(o=>o.data[k]!=null?`  ·  ${o.name} ${o.data[k].toFixed(2)}`:'').join('');
}
const bHover=k=>{B.hover=k;drawBacktest()};
attachHover($('bEquity'),()=>({geom:B.geomE}),bHover);
attachHover($('bPrice'),()=>({geom:B.geomP}),bHover);
$('bStrat').addEventListener('change',()=>{renderParams();runBacktest()});
['bCap','bSize','bComm','bSlip'].forEach(id=>$(id).addEventListener('input',runBacktest));
$('bShort').addEventListener('change',runBacktest);

/* ---------- Data source + routing ---------- */
function setData(key,bars,name,real,info){
  Object.assign(D,{key,bars,name,real});
  $('srcPill').classList.toggle('real',real);
  $('srcPillText').textContent=real?`Your data · ${bars.length} days`:'Simulated prices';
  if(info)$('dataInfo').textContent=info;
  paperReset(`Loaded ${name}. Starting a fresh session.`);
  B.hover=null;runBacktest();
}
$('dataset').addEventListener('change',e=>{const k=e.target.value;if(k==='csv'&&D.csv)setData('csv',D.csv.bars,D.csv.name,true,`${D.csv.name}: ${D.csv.bars.length} days, ${D.csv.bars[0].d} to ${D.csv.bars.at(-1).d}.`);else if(DATASETS[k])setData(k,dsBars(k),DATASETS[k].name,false,'Simulated prices are made up and generated the same way each time. Load a CSV to practice on a real stock\'s history.')});
$('csvFile').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=()=>{try{const bars=parseCSV(rd.result),name=f.name.replace(/\.csv$/i,'').toUpperCase().slice(0,24);D.csv={bars,name};const opt=$('dataset').querySelector('option[value=csv]');opt.disabled=false;opt.textContent=`${name} · your CSV`;$('dataset').value='csv';renderTape();setData('csv',bars,name,true,`${name}: ${bars.length} days, ${bars[0].d} to ${bars.at(-1).d}.`)}catch(err){$('dataInfo').textContent=`Couldn't use ${f.name}. ${err.message}`;$('dataInfo').style.color='var(--down)';return}$('dataInfo').style.color=''};
  rd.onerror=()=>{$('dataInfo').textContent=`Couldn't read ${f.name}.`};
  rd.readAsText(f);e.target.value='';
});
function route(){
  const bt=location.hash==='#backtest';
  $('view-paper').hidden=bt;$('view-backtest').hidden=!bt;
  $('tab-paper').setAttribute('aria-selected',String(!bt));$('tab-backtest').setAttribute('aria-selected',String(bt));
  if(bt){paperStop();drawBacktest()}else drawPaper();
}
window.addEventListener('hashchange',route);
let rz;new ResizeObserver(()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(()=>{if($('view-paper').hidden)drawBacktest();else drawPaper()})}).observe(document.querySelector('.wrap'));
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{drawPaper();drawBacktest()});
new MutationObserver(()=>{drawPaper();drawBacktest()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

renderTape();
renderParams();
paperReset();
runBacktest();
route();
})();
