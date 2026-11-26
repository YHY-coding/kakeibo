/* ボーナス家計簿の計算部分。画面には触らない(node でテストできる)。実データは入れない */
(function(root){
"use strict";
var CATS=["食費(外食)","食費(自炊)","馬刺し","お菓子","飲み物","交通費","サッカー","日用品","交際費","趣味","医療費","クリーニング","衣服","美容室","資格代(建替)","Wifi代等","水道代","ガス代","電気代","携帯代","ジム代","仕送り","立替支払い","その他"];
var INCATS=["給料","ボーナス","経費精算","割り勘代","立て替えの戻り","家族から","その他"];
var OFTEN=["食費(自炊)","食費(外食)","お菓子","飲み物","交通費","日用品"];
/* 月収に対する目安の比率(仮置き。あとで見直す) */
var RATIO=[["食費(自炊)",0.125],["食費(外食)",0.06],["日用品",0.03],["交通費",0.04],["趣味",0.05],["交際費",0.05]];
var SPLIT_FROM="食費(自炊)", SPLIT_TO="日用品";

function blank(){return {v:1,seq:1,entries:[],income:0,carry0:0,fixed:[],skip:[],shop:{src:"bonus",amt:0,mode:"pct",pct:30,yen:0},wants:[],lastExport:null,rules:[],lastImp:null,cards:[],bills:[],lastPay:null}}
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
  if(o.cards&&!Array.isArray(o.cards))return "カードが読めません";
  if(o.bills&&!Array.isArray(o.bills))return "カードの請求額が読めません";
  return ""}
/* 足りない項目を初期値で埋め、番号(seq)がかぶらないようにする */
function normalize(o){var b=blank(),k;for(k in b)if(o[k]==null)o[k]=b[k];for(k in b.shop)if(o.shop[k]==null)o.shop[k]=b.shop[k];
  var mx=0;o.entries.forEach(function(e){if(e.id==null)e.id=0;if(e.id>mx)mx=e.id;if(e.sub==null)e.sub=0;if(e.memo==null)e.memo=""});
  o.fixed.forEach(function(f){if(f.id>mx)mx=f.id});o.cards.forEach(function(f){if(f.id>mx)mx=f.id});o.bills.forEach(function(f){if(f.id>mx)mx=f.id});
  o.entries.forEach(function(e){if(!e.id)e.id=++mx});
  if(!(o.seq>mx))o.seq=mx+1;return o}

/* ---- 明細CSVの取り込み(端末の中だけで処理する。銀行の名前や実物の明細は入れない) ---- */
/* キーワード → カテゴリー(仮置き)。上から順に、摘要に含まれていれば当てはめる */
var KW_OUT=[["スーパー","食費(自炊)"],["レストラン","食費(外食)"],["食堂","食費(外食)"],["居酒屋","食費(外食)"],["コンビニ","食費(外食)"],["カフェ","飲み物"],["ドラッグ","日用品"],["ホームセンター","日用品"],
  ["薬局","医療費"],["病院","医療費"],["クリニック","医療費"],["歯科","医療費"],["電気","電気代"],["ガス","ガス代"],["水道","水道代"],["携帯","携帯代"],["モバイル","携帯代"],["wifi","Wifi代等"],["wi-fi","Wifi代等"],["インターネット","Wifi代等"],
  ["ジム","ジム代"],["フィットネス","ジム代"],["美容","美容室"],["クリーニング","クリーニング"],["鉄道","交通費"],["電車","交通費"],["バス","交通費"],["タクシー","交通費"],["定期券","交通費"]];
var KW_IN=[["給与","給料"],["給料","給料"],["賞与","ボーナス"],["ボーナス","ボーナス"],["経費","経費精算"]];
/* 表記をそろえる(半角カナ→全角、全角英数→半角、小文字、空白をつめる) */
function nk(v){v=String(v==null?"":v);if(v.normalize)v=v.normalize("NFKC");return v.replace(/\s+/g," ").trim().toLowerCase()}
/* CSV(またはタブ区切り)を行と列に分ける。"..." の中の区切り・改行・"" に対応。空の行は捨てる */
function parseCSV(text){text=String(text).replace(/^﻿/,"");var top=text.slice(0,2000),sep=top.split("\t").length>top.split(",").length?"\t":",";
  var rows=[],row=[],cur="",q=false;function endRow(){row.push(cur);cur="";if(row.some(function(c){return c.trim()!==""}))rows.push(row);row=[]}
  for(var i=0;i<text.length;i++){var ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cur+='"';i++}else q=false}else cur+=ch}
    else if(ch==='"'&&cur==="")q=true;else if(ch===sep){row.push(cur);cur=""}else if(ch==="\n")endRow();else if(ch!=="\r")cur+=ch}
  if(cur!==""||row.length)endRow();return rows}
/* 日付: 2026/11/3・2026-11-03・2026年11月3日・20261103(後ろに時刻があってもよい)。読めなければ null */
function csvDate(v){v=nk(v);var m=v.match(/^(\d{4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/)||v.match(/^(\d{4})(\d{2})(\d{2})$/);if(!m)return null;
  var y=+m[1],mo=+m[2],d=+m[3];if(y<1990||y>2100||mo<1||mo>12||d<1)return null;var k=y+"-"+pad(mo);return d>daysIn(k)?null:k+"-"+pad(d)}
/* 金額: 「1,200」「¥1,200」「-1200」「▲1,200」「(1,200)」「1200円」。符号つきの整数。数字が無ければ null */
function csvAmt(v){v=nk(v);if(!/\d/.test(v))return null;var neg=/^[\\¥円 ]*[-−▲△(]/.test(v),n=Math.round(Number(v.replace(/[^\d.]/g,"")));return isFinite(n)?(neg?-n:n):null}
/* 列の当たりをつける。start=明細が始まる行、date/memo=列の番号、mode "one"(金額1列)/"two"(出金と入金)、
   sign "plusOut"(プラスが支出。カードの明細)/"minusOut"(マイナスが支出) */
function guessMap(rows){var start=-1,i,j;for(i=0;i<rows.length&&start<0;i++)for(j=0;j<rows[i].length;j++)if(csvDate(rows[i][j])){start=i;break}
  if(start<0)return null;var data=rows.slice(start,start+30),n=0;data.forEach(function(r){if(r.length>n)n=r.length});
  var head=start>0?rows[start-1]:null,H=[];for(j=0;j<n;j++)H.push(head&&head[j]!=null?nk(head[j]):"");
  function score(f){var r=[];for(var c=0;c<n;c++){var k=0;data.forEach(function(row){if(row[c]!=null&&f(row[c]))k++});r.push(k)}return r}
  function best(sc,skip){var b=-1;for(var c=0;c<n;c++)if(skip.indexOf(c)<0&&sc[c]>0&&(b<0||sc[c]>sc[b]))b=c;return b}
  function byName(re,skip){for(var c=0;c<n;c++)if(skip.indexOf(c)<0&&re.test(H[c]))return c;return -1}
  var dc=best(score(csvDate),[]),isNum=score(function(v){return csvAmt(v)!=null&&!csvDate(v)&&!/[^\d\s,.\-−▲△()\\¥円+]/.test(nk(v))});
  var bal=byName(/残高/,[dc]),skip=[dc];if(bal>=0)skip.push(bal);
  var oc=byName(/出金|支払|引出|引落/,skip),ic=byName(/入金|預入|預り/,skip),mode="one",ac=-1;
  if(oc>=0&&ic>=0&&oc!==ic)mode="two";else{ac=byName(/金額/,skip);if(ac<0)ac=oc>=0?oc:best(isNum,skip);oc=ic=-1}
  var used=skip.concat([ac,oc,ic]),mc=byName(/摘要|内容|利用先|支払先|店|取引|名称/,used);
  if(mc<0)mc=best(score(function(v){v=nk(v);return v!==""&&csvAmt(v)==null&&!csvDate(v)}),used);
  if(mc<0)mc=best(score(function(v){return nk(v)!==""&&!csvDate(v)}),used);
  var neg=false;if(ac>=0)data.forEach(function(r){var a=csvAmt(r[ac]);if(a!=null&&a<0)neg=true});
  return {start:start,cols:n,head:head,date:dc,memo:mc,mode:mode,amt:ac,out:oc,inn:ic,sign:neg?"minusOut":"plusOut"}}
/* 摘要からカテゴリーを決める。直したことのある摘要(rules)が最優先、次にキーワード、どれでもなければ「その他」 */
function autoCat(s,memo,t){var k=nk(memo),i,R=s.rules||[];for(i=0;i<R.length;i++)if(R[i].t===t&&R[i].k===k)return [R[i].c,"rule"];
  var K=t==="in"?KW_IN:KW_OUT;for(i=0;i<K.length;i++)if(k.indexOf(K[i][0])>=0)return [K[i][1],"kw"];return ["その他","none"]}
function learn(s,memo,t,c){var k=nk(memo);if(!k)return;s.rules=(s.rules||[]).filter(function(r){return !(r.t===t&&r.k===k)});s.rules.push({k:k,t:t,c:c});if(s.rules.length>500)s.rules.shift()}
function dupKey(e){return e.date+"|"+e.t+"|"+e.a}
/* 取り込む前の一覧を作る。読めない行は err、いまある記録と「同じ日・同じ種類・同じ金額」の行は dup(件数ぶんだけ)。on=取り込むか */
function buildImport(s,rows,m){var have={},out=[];s.entries.forEach(function(e){var k=dupKey(e);have[k]=(have[k]||0)+1});
  for(var i=m.start;i<rows.length;i++){var r=rows[i],it={line:i+1,date:csvDate(r[m.date]),t:"out",a:0,memo:String(r[m.memo]==null?"":r[m.memo]).replace(/\s+/g," ").trim().slice(0,40),c:"その他",c0:"その他",how:"none",dup:false,err:"",on:false},v;
    if(m.mode==="two"){var o=csvAmt(r[m.out]),n=csvAmt(r[m.inn]);if(o){it.a=Math.abs(o)}else if(n){it.t="in";it.a=Math.abs(n)}}
    else{v=csvAmt(r[m.amt]);if(v){it.a=Math.abs(v);it.t=(v>0)===(m.sign==="plusOut")?"out":"in"}}
    if(!it.date)it.err="日付が読めません";else if(!it.a)it.err="金額が読めません";
    else{var g=autoCat(s,it.memo,it.t);it.c=it.c0=g[0];it.how=g[1];var k=dupKey(it);if(have[k]>0){have[k]--;it.dup=true}it.on=!it.dup}
    out.push(it)}
  return out}
/* チェックのついた行を記録に足す。カテゴリーを直した行は、摘要ごと覚える。足した件数を返す */
function commitImport(s,items,cd){var b=s.seq,n=0;items.forEach(function(it){if(!it.on||it.err)return;
  if(it.c!==it.c0)learn(s,it.memo,it.t,it.c);var e={date:it.date,t:it.t,c:it.c,memo:it.memo,a:it.a,sub:0,imp:b};if(cd!=null&&it.t==="out")e.cd=cd;addEntry(s,e);n++});
  if(n)s.lastImp=b;return n}
function lastImportCount(s){return s.lastImp==null?0:s.entries.filter(function(e){return e.imp===s.lastImp}).length}
function undoImport(s){if(s.lastImp==null)return 0;var b=s.lastImp,n=s.entries.length;s.entries=s.entries.filter(function(e){return e.imp!==b});s.lastImp=null;return n-s.entries.length}

/* ---- クレジットカードの引き落とし予定 ----
   カード = {id,n:名前,close:締め日(0=月末),pay:引き落とし日,gap:締め月から何か月後(1=翌月,2=翌々月),prov:締め日が仮}
   カードで払った支出には cd(カードの番号)をつける。締め日までの分を、まとめて引き落とし日の予定にする */
function findCard(s,id){for(var i=0;i<s.cards.length;i++)if(s.cards[i].id===id)return s.cards[i];return null}
function payDateIn(c,pm){return pm+"-"+pad(Math.min(c.pay||27,daysIn(pm)))}
function cardCycle(c,date){var m=ym(date),cl=c.close>0?Math.min(c.close,daysIn(m)):daysIn(m),cm=(+date.slice(8,10))<=cl?m:addMonth(m,1),pm=addMonth(cm,c.gap||1);return {close:cm,pm:pm,date:payDateIn(c,pm)}}
function addCard(s,c){c.id=s.seq++;s.cards.push(c);return c}
function removeCard(s,id){s.cards=s.cards.filter(function(c){return c.id!==id});s.bills=s.bills.filter(function(b){return b.cid!==id})}
/* 手で入れた請求額(その引き落とし日の合計を、記録からの計算より優先する)。a が null なら取り消す */
function setBill(s,cid,date,a){s.bills=s.bills.filter(function(b){return !(b.cid===cid&&b.date===date)});if(a!=null)s.bills.push({id:s.seq++,cid:cid,date:date,a:int(a)})}
/* 今日以降に引かれる予定。引き落とし日ごと・カードごと。amt=請求額があればそれ、なければ記録の合計 */
function dues(s,today){var map={},order=[];function slot(c,d){var k=c.id+"|"+d;if(!map[k]){map[k]={cid:c.id,name:c.n,date:d,calc:0,cnt:0,bill:null,amt:0,prov:!!c.prov};order.push(k)}return map[k]}
  s.entries.forEach(function(e){if(e.cd==null||e.t!=="out")return;var c=findCard(s,e.cd);if(!c)return;var x=slot(c,cardCycle(c,e.date).date);x.calc+=e.a;x.cnt++});
  s.bills.forEach(function(b){var c=findCard(s,b.cid);if(c)slot(c,b.date).bill=b});
  return order.map(function(k){var x=map[k];x.amt=x.bill?x.bill.a:x.calc;return x}).filter(function(x){return x.date>=today}).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:a.cid-b.cid})}
/* 今日までの残高(繰越金のはじめの額 + 今日までの収入 − 支出)。カード払いも使った日に引いてある */
function bal(s,today){return s.entries.reduce(function(a,e){return e.date<=today?a+(e.t==="in"?e.a:-e.a):a},s.carry0||0)}

var L={CATS:CATS,INCATS:INCATS,OFTEN:OFTEN,RATIO:RATIO,SPLIT_FROM:SPLIT_FROM,blank:blank,pad:pad,iso:iso,ym:ym,daysIn:daysIn,firstDow:firstDow,addMonth:addMonth,int:int,
  inMonth:inMonth,tot:tot,carry:carry,byCat:byCat,calc:calc,wCalc:wCalc,budgets:budgets,addEntry:addEntry,findEntry:findEntry,removeEntry:removeEntry,
  series:series,ordered:ordered,prevDay:prevDay,missedYesterday:missedYesterday,fixedEntry:fixedEntry,applyFixed:applyFixed,addFixed:addFixed,removeFixed:removeFixed,check:check,normalize:normalize,findCard:findCard,payDateIn:payDateIn,cardCycle:cardCycle,addCard:addCard,removeCard:removeCard,setBill:setBill,dues:dues,bal:bal,
  nk:nk,parseCSV:parseCSV,csvDate:csvDate,csvAmt:csvAmt,guessMap:guessMap,autoCat:autoCat,learn:learn,buildImport:buildImport,commitImport:commitImport,lastImportCount:lastImportCount,undoImport:undoImport};
if(typeof module!=="undefined"&&module.exports)module.exports=L;else root.L=L;
})(typeof self!=="undefined"?self:this);
