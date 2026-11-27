/* Paper Desk core: price data, CSV parsing, indicators, strategies and the backtest engine.
   No DOM access, so it runs in the browser (window.PaperDeskCore) and in Node (require). */
(function (root) {
'use strict';

/* ---------- Data ---------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function gauss(r){let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function tradingDays(start,n){const out=[],d=new Date(start+'T00:00:00Z');while(out.length<n){const w=d.getUTCDay();if(w&&w!==6)out.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+1)}return out}
function synth(o){
  const r=mulberry32(o.seed), dates=tradingDays('2023-01-02',o.n), bars=[];
  let c=o.start, drift=0, left=0;
  for(let i=0;i<o.n;i++){
    if(left<=0){drift=o.drifts[Math.floor(r()*o.drifts.length)];left=o.minLen+Math.floor(r()*o.spread)}
    left--;
    const mu=drift+(o.revert?o.revert*(Math.log(o.start)-Math.log(c)):0);
    const op=c*Math.exp(gauss(r)*o.vol*0.3);
    const cl=op*Math.exp(mu+gauss(r)*o.vol);
    const hi=Math.max(op,cl)*Math.exp(Math.abs(gauss(r))*o.vol*0.45);
    const lo=Math.min(op,cl)*Math.exp(-Math.abs(gauss(r))*o.vol*0.45);
    bars.push({d:dates[i],o:op,h:hi,l:lo,c:cl});
    c=cl;
  }
  return bars;
}
const DATASETS={
  trend:{name:'SIM-TRND',bars:()=>synth({seed:7,n:756,start:50,vol:.016,drifts:[.0016,.0009,-.0013],minLen:50,spread:120})},
  chop:{name:'SIM-CHOP',bars:()=>synth({seed:21,n:756,start:80,vol:.015,drifts:[.0005,-.0005],minLen:10,spread:20,revert:.04})},
  wild:{name:'SIM-WILD',bars:()=>synth({seed:99,n:756,start:25,vol:.032,drifts:[.003,-.0028,.0005],minLen:20,spread:60})},
};

function splitCSV(line){const out=[];let cur='',q=false;for(const ch of line){if(ch==='"'){q=!q}else if(ch===','&&!q){out.push(cur);cur=''}else cur+=ch}out.push(cur);return out.map(s=>s.trim())}
function isoDate(s){
  s=s.trim();
  let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if(m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if(m) return `${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`;
  m=s.match(/^(\d{4})(\d{2})(\d{2})$/); if(m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
function parseCSV(text){
  const lines=text.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());
  if(lines.length<2) throw new Error('The file is empty.');
  const head=splitCSV(lines[0]).map(h=>h.toLowerCase().replace(/[<>]/g,''));
  const find=(...names)=>head.findIndex(h=>names.includes(h));
  const di=find('date','timestamp','time','datetime','day');
  const ci=find('close','close/last','adj close','adj_close','price','last');
  if(di<0||ci<0) throw new Error('Couldn\'t find a Date column and a Close column in the header row.');
  const oi=find('open'),hi=find('high'),li=find('low');
  const num=s=>parseFloat(String(s).replace(/[$,\s]/g,''));
  const bars=[];
  for(const line of lines.slice(1)){
    const f=splitCSV(line), d=isoDate(f[di]||''), c=num(f[ci]);
    if(!d||!isFinite(c)||c<=0) continue;
    const g=i=>{const v=i>=0?num(f[i]):NaN;return isFinite(v)&&v>0?v:c};
    const o=g(oi);
    bars.push({d,o,h:Math.max(g(hi),o,c),l:Math.min(g(li),o,c),c});
  }
  bars.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  if(bars.length<80) throw new Error(`Found ${bars.length} usable rows. Load at least 80 days of prices.`);
  return bars;
}

/* ---------- Indicators ---------- */
function sma(a,n){const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o}
function rsi(a,n){const o=new Array(a.length).fill(null);let g=0,l=0;for(let i=1;i<a.length;i++){const ch=a[i]-a[i-1],up=Math.max(ch,0),dn=Math.max(-ch,0);if(i<=n){g+=up;l+=dn;if(i===n){g/=n;l/=n;o[i]=l===0?100:100-100/(1+g/l)}}else{g=(g*(n-1)+up)/n;l=(l*(n-1)+dn)/n;o[i]=l===0?100:100-100/(1+g/l)}}return o}
function prevMax(b,n,k){const o=new Array(b.length).fill(null);for(let i=n;i<b.length;i++){let m=-Infinity;for(let j=i-n;j<i;j++)m=Math.max(m,b[j][k]);o[i]=m}return o}
function prevMin(b,n,k){const o=new Array(b.length).fill(null);for(let i=n;i<b.length;i++){let m=Infinity;for(let j=i-n;j<i;j++)m=Math.min(m,b[j][k]);o[i]=m}return o}

/* ---------- Strategies ---------- */
const STRATS={
  sma:{desc:'Holds the stock while its fast moving average is above the slow one. With shorting on, holds a short position while the fast average is below.',
    params:[{k:'fast',label:'Fast average (days)',v:20,min:2},{k:'slow',label:'Slow average (days)',v:50,min:3}],
    check:p=>p.fast>=p.slow?'The fast average needs fewer days than the slow one.':null,
    run(b,p,sh){const C=b.map(x=>x.c),f=sma(C,p.fast),s=sma(C,p.slow);return{target:C.map((_,i)=>f[i]==null||s[i]==null?0:f[i]>s[i]?1:sh?-1:0),overlays:[{name:`${p.fast}-day average`,data:f,color:'accent'},{name:`${p.slow}-day average`,data:s,color:'warn'}]}}},
  rsi:{desc:'Buys after a sharp drop, when RSI falls below the entry level, and sells once RSI recovers past the exit level. With shorting on, it mirrors this after sharp rises.',
    params:[{k:'period',label:'RSI length (days)',v:14,min:2},{k:'entry',label:'Buy when RSI below',v:30,min:1,max:50},{k:'exit',label:'Sell when RSI above',v:55,min:1,max:99}],
    check:p=>p.exit<=p.entry?'The exit level needs to be above the entry level.':null,
    run(b,p,sh){const r=rsi(b.map(x=>x.c),p.period),t=[];let s=0;for(let i=0;i<b.length;i++){const v=r[i];if(v!=null){if(s===0){if(v<p.entry)s=1;else if(sh&&v>100-p.entry)s=-1}else if(s===1&&v>p.exit)s=0;else if(s===-1&&v<100-p.exit)s=0}t.push(s)}return{target:t,overlays:[]}}},
  breakout:{desc:'Buys when the close beats the highest high of the entry window, and exits when it drops below the lowest low of the exit window. A classic trend-following rule.',
    params:[{k:'entry',label:'Entry window (days)',v:55,min:2},{k:'exit',label:'Exit window (days)',v:20,min:2}],
    check:()=>null,
    run(b,p,sh){const up=prevMax(b,p.entry,'h'),dn=prevMin(b,p.exit,'l'),lowE=prevMin(b,p.entry,'l'),upX=prevMax(b,p.exit,'h'),t=[];let s=0;for(let i=0;i<b.length;i++){const c=b[i].c;if(up[i]!=null&&dn[i]!=null){if(s===0){if(c>up[i])s=1;else if(sh&&c<lowE[i])s=-1}else if(s===1&&c<dn[i])s=0;else if(s===-1&&c>upX[i])s=0}t.push(s)}return{target:t,overlays:[{name:`${p.entry}-day high`,data:up,color:'up'},{name:`${p.exit}-day low`,data:dn,color:'down'}]}}},
  hold:{desc:'Buys on the first day and never sells. Use it as the benchmark every other rule has to beat.',params:[],check:()=>null,run(b){return{target:b.map(()=>1),overlays:[]}}},
};

/* ---------- Backtest engine ---------- */
/* Signals in target[i] are decided at bar i's close and filled at bar i+1's open. */
function backtest(bars,target,cfg){
  const n=bars.length,slip=cfg.slip/1e4,eq=[],trades=[],marks=[];
  let cash=cfg.cap,pos=0,entry=null,inMkt=0;
  for(let i=0;i<n;i++){
    if(i>0){
      const want=target[i-1]||0,cur=Math.sign(pos),o=bars[i].o;
      if(want!==cur){
        if(pos!==0){const px=pos>0?o*(1-slip):o*(1+slip);cash+=pos*px-cfg.fee;trades.push({side:pos>0?'Long':'Short',inD:entry.d,outD:bars[i].d,inPx:entry.px,outPx:px,qty:Math.abs(pos),pnl:(px-entry.px)*pos-2*cfg.fee,ret:(px/entry.px-1)*Math.sign(pos)});marks.push({i,type:'exit',px:o});pos=0;entry=null}
        if(want!==0){const px=want>0?o*(1+slip):o*(1-slip),qty=Math.floor((cash*cfg.size-cfg.fee)/px);if(qty>0){pos=want*qty;cash-=pos*px+cfg.fee;entry={d:bars[i].d,px};marks.push({i,type:want>0?'buy':'short',px:o})}}
      }
    }
    if(pos!==0)inMkt++;
    eq.push(cash+pos*bars[i].c);
  }
  if(pos!==0){const px=bars[n-1].c;trades.push({side:pos>0?'Long':'Short',inD:entry.d,outD:'still open',inPx:entry.px,outPx:px,qty:Math.abs(pos),pnl:(px-entry.px)*pos-cfg.fee,ret:(px/entry.px-1)*Math.sign(pos),open:true})}
  const bpx=bars[1].o*(1+slip),bq=Math.floor((cfg.cap-cfg.fee)/bpx),bc=cfg.cap-bq*bpx-cfg.fee;
  const bh=bars.map((b,i)=>i===0?cfg.cap:bc+bq*b.c);
  return{eq,bh,trades,marks,m:metrics(eq,trades,inMkt),mb:metrics(bh,null,n-1)};
}
function metrics(eq,trades,inMkt){
  const n=eq.length,s=eq[0],e=eq[n-1],yrs=(n-1)/252;let peak=s,mdd=0,sum=0,sq=0;const r=[];
  for(let i=0;i<n;i++){peak=Math.max(peak,eq[i]);mdd=Math.min(mdd,eq[i]/peak-1);if(i){const x=eq[i]/eq[i-1]-1;r.push(x);sum+=x}}
  const mean=sum/r.length;for(const x of r)sq+=(x-mean)**2;const sd=Math.sqrt(sq/(r.length-1));
  const closed=trades?trades.filter(t=>!t.open):[];
  return{total:e/s-1,cagr:e>0?Math.pow(e/s,1/yrs)-1:-1,mdd,sharpe:sd>0?mean/sd*Math.sqrt(252):0,trades:closed.length,win:closed.length?closed.filter(t=>t.pnl>0).length/closed.length:null,exposure:inMkt/(n-1),end:e};
}

const api = { mulberry32, gauss, tradingDays, synth, DATASETS, splitCSV, isoDate, parseCSV, sma, rsi, prevMax, prevMin, STRATS, backtest, metrics };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.PaperDeskCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
