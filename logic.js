/* ボーナス家計簿の計算部分。画面には触らない(node でテストできる)。実データは入れない */
(function(root){
"use strict";
var CATS=["食費(外食)","食費(自炊)","馬刺し","お菓子","飲み物","交通費","サッカー","日用品","交際費","趣味","医療費","クリーニング","衣服","美容室","資格代(建替)","Wifi代等","水道代","ガス代","電気代","携帯代","ジム代","仕送り","立替支払い","その他"];
var INCATS=["給料","ボーナス","経費精算","割り勘代","立て替えの戻り","家族から","その他"];
var OFTEN=["食費(自炊)","食費(外食)","お菓子","飲み物","交通費","日用品"];
/* 月収に対する目安の比率(仮置き。社長が決めたら直す) */
var RATIO=[["食費(自炊)",0.125],["食費(外食)",0.06],["日用品",0.03],["交通費",0.04],["趣味",0.05],["交際費",0.05]];
var SPLIT_FROM="食費(自炊)", SPLIT_TO="日用品";

function blank(){return {v:1,seq:1,entries:[],income:0,carry0:0,fixed:[],skip:[],shop:{src:"bonus",amt:0,mode:"pct",pct:30,yen:0},wants:[],lastExport:null}}
function pad(n){return (n<10?"0":"")+n}
function iso(y,m,d){return y+"-"+pad(m)+"-"+pad(d)}
function ym(date){return date.slice(0,7)}
function daysIn(k){return new Date(+k.slice(0,4),+k.slice(5,7),0).getDate()}
function firstDow(k){return new Date(+k.slice(0,4),+k.slice(5,7)-1,1).getDay()}
function addMonth(k,n){var t=(+k.slice(0,4))*12+(+k.slice(5,7))-1+n;return Math.floor(t/12)+"-"+pad(t%12+1)}
function int(v){v=Math.round(Number(v));return isFinite(v)&&v>0?v:0}

function inMonth(s,k){return s.entries.filter(function(e){return ym(e.date)===k})}
function tot(s,k,t){return inMonth(s,k).reduce(function(a,e){return a+(e.t===t?e.a:0)},0)}
/* 繰越金 = はじめの額 + その月より前の(収入 − 支出) */
function carry(s,k){return s.entries.reduce(function(a,e){return ym(e.date)<k?a+(e.t==="in"?e.a:-e.a):a},s.carry0||0)}
/* カテゴリ別の合計。「うち日用品」は日用品へ回す */
function byCat(s,k,t){var r={};function add(c,a){if(a)r[c]=(r[c]||0)+a}
  inMonth(s,k).forEach(function(e){if(e.t!==t)return;var sub=e.sub||0;add(e.c,e.a-sub);add(SPLIT_TO,sub)});return r}
/* 電卓: 「1200+300×2」のような式(×÷を先に)。結果は0以上の整数 */
function calc(str){var tk=String(str).match(/\d+|[+\-×÷]/g);if(!tk)return 0;if(/[+\-×÷]/.test(tk[tk.length-1]))tk.pop();if(!tk.length||/[+\-×÷]/.test(tk[0]))return 0;
  var a=[Number(tk[0])];for(var i=1;i<tk.length;i+=2){var n=Number(tk[i+1]);if(tk[i]==="×")a[a.length-1]*=n;else if(tk[i]==="÷")a[a.length-1]=n?a[a.length-1]/n:0;else a.push(tk[i]==="-"?-n:n)}
  return Math.max(0,Math.round(a.reduce(function(x,y){return x+y},0)))}
/* 買い物: もとの額 → 残す分 → 使える額 → 買う予定を引いた空き。値段が未定(a==null)は数えず、件数だけ返す */
function wCalc(w,list){var amt=int(w.amt);
  var keep=w.mode==="pct"?Math.round(amt*Math.min(100,Math.max(0,Number(w.pct)||0))/100):Math.min(amt,int(w.yen));
  var sum=0,unk=0;list.forEach(function(g){if(!g.on)return;if(g.a!=null)sum+=g.a;else unk++});
  return {amt:amt,keep:keep,use:amt-keep,sum:sum,unk:unk,rest:amt-keep-sum}}
function budgets(income){return RATIO.map(function(r){return [r[0],Math.round(income*r[1]/100)*100]})}

/* 月ごとの推移。key は "out"(支出ぜんぶ)/"in"(収入ぜんぶ)/カテゴリー名(支出)。endK から n か月さかのぼり、古い順に返す */
function series(s,endK,n,key){var r=[];for(var i=n-1;i>=0;i--){var k=addMonth(endK,-i);r.push({k:k,v:key==="out"||key==="in"?tot(s,k,key):(byCat(s,k,"out")[key]||0)})}return r}
/* グラフの並び: 決まった順(order)のまま全部。order に無いカテゴリー(読み込んだ古い記録など)は後ろに足す */
function ordered(g,order){var r=order.map(function(c){return [c,g[c]||0]});Object.keys(g).forEach(function(c){if(order.indexOf(c)<0)r.push([c,g[c]])});return r}
function prevDay(d){var t=new Date(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)-1);return iso(t.getFullYear(),t.getMonth()+1,t.getDate())}
/* きのうの入れ忘れ。自分で入れた記録がきのうに無く、それより前には記録がある(使い始めている)とき、きのうの日付を返す */
function missedYesterday(s,today){var y=prevDay(today),has=false,older=false;
  s.entries.forEach(function(e){if(e.fx!=null)return;if(e.date===y)has=true;else if(e.date<y)older=true});return !has&&older?y:null}
function addEntry(s,e){e.id=s.seq++;s.entries.push(e);return e}
function findEntry(s,id){for(var i=0;i<s.entries.length;i++)if(s.entries[i].id===id)return s.entries[i];return null}
function removeEntry(s,id){var e=findEntry(s,id);if(!e)return false;
  if(e.fx!=null)s.skip.push(e.fx+"@"+ym(e.date)); /* 自動で入った分を消したら、同じ月には入れ直さない */
  s.entries.splice(s.entries.indexOf(e),1);return true}
function fixedEntry(s,fid,k){for(var i=0;i<s.entries.length;i++){var e=s.entries[i];if(e.fx===fid&&ym(e.date)===k)return e}return null}
/* 毎月引かれるものを、登録した月から今日までの各月に1件ずつ入れる。
   kind "仮" は前の月の額(直した額)を引き継ぎ、仮の印(prov)をつける。入れた件数を返す */
function applyFixed(s,today){var n=0,now=ym(today);
  s.fixed.forEach(function(f){var k=f.from,guard=0;
    while(k<=now&&guard++<240){var d=k+"-"+pad(Math.min(f.day,daysIn(k)));
      if(d<=today&&!fixedEntry(s,f.id,k)&&s.skip.indexOf(f.id+"@"+k)<0){
        var prev=fixedEntry(s,f.id,addMonth(k,-1)),a=f.kind==="仮"&&prev?prev.a:f.a;
        addEntry(s,{date:d,t:"out",c:f.c,memo:"",a:a,sub:0,fx:f.id,prov:f.kind==="仮"});n++}
      k=addMonth(k,1)}});
  return n}
function addFixed(s,f,today){f.id=s.seq++;f.from=ym(today);s.fixed.push(f);return f}
function removeFixed(s,id){s.fixed=s.fixed.filter(function(f){return f.id!==id})}

/* 読み込むデータの形を確かめる。だめなら理由(文字列)、よければ "" */
function check(o){if(!o||typeof o!=="object"||o.v!==1)return "このアプリの書き出しデータではありません";
  if(!Array.isArray(o.entries))return "記録が見つかりません";
  for(var i=0;i<o.entries.length;i++){var e=o.entries[i];
    if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||(e.t!=="in"&&e.t!=="out")||typeof e.c!=="string"||typeof e.a!=="number"||!isFinite(e.a)||e.a<0)return "記録の"+(i+1)+"件目が読めません"}
  if(o.fixed&&!Array.isArray(o.fixed))return "毎月引かれるものが読めません";
  if(o.wants&&!Array.isArray(o.wants))return "ほしいものが読めません";
  return ""}
/* 足りない項目を初期値で埋め、番号(seq)がかぶらないようにする */
function normalize(o){var b=blank(),k;for(k in b)if(o[k]==null)o[k]=b[k];for(k in b.shop)if(o.shop[k]==null)o.shop[k]=b.shop[k];
  var mx=0;o.entries.forEach(function(e){if(e.id==null)e.id=0;if(e.id>mx)mx=e.id;if(e.sub==null)e.sub=0;if(e.memo==null)e.memo=""});
  o.fixed.forEach(function(f){if(f.id>mx)mx=f.id});
  o.entries.forEach(function(e){if(!e.id)e.id=++mx});
  if(!(o.seq>mx))o.seq=mx+1;return o}

var L={CATS:CATS,INCATS:INCATS,OFTEN:OFTEN,RATIO:RATIO,SPLIT_FROM:SPLIT_FROM,blank:blank,pad:pad,iso:iso,ym:ym,daysIn:daysIn,firstDow:firstDow,addMonth:addMonth,int:int,
  inMonth:inMonth,tot:tot,carry:carry,byCat:byCat,calc:calc,wCalc:wCalc,budgets:budgets,addEntry:addEntry,findEntry:findEntry,removeEntry:removeEntry,
  series:series,ordered:ordered,prevDay:prevDay,missedYesterday:missedYesterday,fixedEntry:fixedEntry,applyFixed:applyFixed,addFixed:addFixed,removeFixed:removeFixed,check:check,normalize:normalize};
if(typeof module!=="undefined"&&module.exports)module.exports=L;else root.L=L;
})(typeof self!=="undefined"?self:this);
