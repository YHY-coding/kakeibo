/* ボーナス家計簿の画面。計算は logic.js(L)。データはこの端末の localStorage だけに置く */
(function(){
"use strict";
var VERSION="0.4.0", KEY="bk.v1";
var PAGES=[["入力","M12 5v14M5 12h14"],["カレンダー","M4 7h16v13H4zM4 11h16M8 4v4M16 4v4"],["目安","M4 19V9M10 19V5M16 19v-7M21 19H3"],["買い物","M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2"],["グラフ","M12 3v9h9A9 9 0 1 1 12 3z"],["設定","M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4"]];
var TODAY=todayIso(), S=load(), mo=L.ym(TODAY), selDay=null, gType="out", trKey="out", openId=null, delId=null, form, pending=null, fxKind="固定", cv=null, dueOpen=null, cdEdit=null, cdDel=null, cdGap=1;

function $(x){return document.getElementById(x)}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function btn(c,x,f){var b=el("button",c,x);b.type="button";if(f)b.addEventListener("click",f);return b}
function num(n){return Math.round(n).toLocaleString("ja-JP")}
function yen(n){return num(n)+"円"}
function md(date){return (+date.slice(5,7))+"/"+(+date.slice(8,10))}
function toast(s){var t=$("toast");t.textContent=s;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(function(){t.hidden=true},2000)}
function todayIso(){var d=new Date();return L.iso(d.getFullYear(),d.getMonth()+1,d.getDate())}
function load(){try{var t=localStorage.getItem(KEY);if(t){var o=JSON.parse(t);if(!L.check(o))return L.normalize(o)}}catch(e){}return L.blank()}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));return true}catch(e){toast("保存できませんでした");return false}}

/* 記録の1行。押すと「直す・消す」が開く */
function addRows(ul,list,withDate,dayHead){var last=null;
  list.forEach(function(e){
    if(dayHead&&e.date!==last){ul.appendChild(el("li","day",(+e.date.slice(5,7))+"月"+(+e.date.slice(8,10))+"日"));last=e.date}
    var li=el("li","tap"+(openId===e.id?" open":"")),l=el("div");l.appendChild(document.createTextNode(e.c+(e.memo?" ("+e.memo+")":"")));
    if(e.prov)l.appendChild(el("span","tag prov","仮"));
    var bits=[];if(withDate)bits.push(md(e.date));if(e.sub)bits.push("うち日用品 "+yen(e.sub));if(e.t==="in")bits.push("収入");if(e.fx!=null)bits.push("毎月");if(e.cd!=null){var cc=L.findCard(S,e.cd);bits.push(cc?cc.n:"カード")}
    if(bits.length)l.appendChild(el("small",null,bits.join(" ・")));
    li.appendChild(l);li.appendChild(el("span","yen"+(e.t==="in"?" in":""),yen(e.a)));
    li.setAttribute("role","button");li.tabIndex=0;li.setAttribute("aria-expanded",openId===e.id);
    function tog(){openId=openId===e.id?null:e.id;delId=null;renderAll()}
    li.addEventListener("click",tog);li.addEventListener("keydown",function(ev){if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();tog()}});
    ul.appendChild(li);
    if(openId===e.id){var a=el("li","acts");
      if(delId===e.id){a.appendChild(btn("mini danger","本当に消す",function(){L.removeEntry(S,e.id);openId=delId=null;save();renderAll();toast("消しました: "+e.c+" "+yen(e.a))}));
        a.appendChild(btn("mini","やめる",function(){delId=null;renderAll()}))}
      else{a.appendChild(btn("mini",e.prov?"請求額に直す":"直す",function(){form.load(e);go(0)}));
        a.appendChild(btn("mini danger","消す",function(){delId=e.id;renderAll()}))}
      ul.appendChild(a)}})}
function emptyLi(ul,text){var li=el("li");li.appendChild(el("small",null,text));ul.appendChild(li)}

function buildForm(root){
  var amt="",type="out",cat=L.CATS[0],editId=null;
  var head=el("p","warn");head.hidden=true;head.style.margin="0 0 8px";root.appendChild(head);
  var seg=el("div","seg");seg.setAttribute("role","group");seg.setAttribute("aria-label","支出か収入か");
  var bo=btn(null,"支出",function(){type="out";cat=L.CATS[0];drawChips();show()}),bi=btn(null,"収入",function(){type="in";cat=L.INCATS[0];drawChips();show()});
  seg.appendChild(bo);seg.appendChild(bi);root.appendChild(seg);
  var disp=el("div","amt"),nm=el("b","zero","0");disp.appendChild(nm);disp.appendChild(el("span",null,"円"));root.appendChild(disp);
  var cl=el("label","lab","カテゴリー");cl.htmlFor="fCat";cl.style.display="block";root.appendChild(cl);
  var sel=el("select","catsel");sel.id="fCat";sel.addEventListener("change",function(){cat=sel.value;show()});root.appendChild(sel);
  var split=el("div","split");var sl=el("label",null,"うち日用品");sl.htmlFor="fSub";split.appendChild(sl);
  var si=el("input");si.type="number";si.inputMode="numeric";si.id="fSub";si.min="0";si.placeholder="任意";split.appendChild(si);split.appendChild(el("span",null,"円"));root.appendChild(split);
  var pay="cash",cid=null,pr=el("div","payrow"),pseg=el("div","seg");pseg.setAttribute("role","group");pseg.setAttribute("aria-label","支払い方");pseg.style.cssText="margin:0;flex:1";
  var pc=btn(null,"現金",function(){pay="cash";S.lastPay=pay;save();drawPay()}),pk=btn(null,"カード",function(){pay="card";S.lastPay=pay;save();drawPay()});pseg.appendChild(pc);pseg.appendChild(pk);pr.appendChild(pseg);
  var csel=el("select");csel.setAttribute("aria-label","どのカードか");csel.style.cssText="flex:1;min-height:44px";csel.addEventListener("change",function(){cid=+csel.value;S.lastCid=cid;save()});pr.appendChild(csel);root.appendChild(pr);
  var r=el("div","row2");
  var memo=el("input");memo.type="text";memo.id="fMemo";memo.placeholder="メモ(品目やお店)";memo.setAttribute("aria-label","メモ");
  var date=el("input");date.type="date";date.id="fDate";date.value=TODAY;date.style.flex="0 0 150px";date.setAttribute("aria-label","日付");
  r.appendChild(memo);r.appendChild(date);root.appendChild(r);
  var pad=el("div","pad");
  ["1","2","3","←","-","4","5","6","00","+","7","8","9","0","×","=","÷"].forEach(function(k){var op="+-×÷=".indexOf(k)>=0;
    var b=btn(op?"op":"",k==="-"?"−":k,function(){var last=amt.slice(-1),lastOp=amt!==""&&"+-×÷".indexOf(last)>=0;
      if(k==="←")amt=amt.slice(0,-1);else if(k==="="){var v=L.calc(amt);amt=v?String(v):""}
      else if(op){if(amt==="")return;amt=lastOp?amt.slice(0,-1)+k:amt+k}
      else if(amt.length<16&&!((amt===""||lastOp)&&(k==="0"||k==="00")))amt+=k;show()});
    if(k==="←")b.setAttribute("aria-label","1文字消す");if(k==="="){b.style.gridColumn="1 / span 4";b.setAttribute("aria-label","計算する")}pad.appendChild(b)});
  root.appendChild(pad);
  var saveB=btn("save","保存",onSave);root.appendChild(saveB);
  var cancel=btn("mini","直すのをやめる",function(){reset();show()});cancel.style.cssText="width:100%;margin-top:8px;min-height:44px";root.appendChild(cancel);
  /* カテゴリーはピッカー(端末の選ぶ部品)。並びは決まった順 */
  function drawChips(){sel.textContent="";var src=(type==="in"?L.INCATS:L.CATS).slice();if(src.indexOf(cat)<0)src.push(cat);
    src.forEach(function(c){var o=el("option",null,c);o.value=c;sel.appendChild(o)});sel.value=cat}
  function show(){var v=L.calc(amt),isExp=/[+\-×÷]/.test(amt);
    nm.textContent=amt?amt.replace(/\d+/g,function(d){return Number(d).toLocaleString("ja-JP")}).replace(/-/g,"−"):"0";
    nm.classList.toggle("zero",!amt);nm.classList.toggle("long",amt.length>9);saveB.disabled=!v;
    saveB.textContent=(editId!=null?"上書き保存":"保存")+(isExp&&v?"("+yen(v)+")":"");
    split.hidden=!(type==="out"&&cat===L.SPLIT_FROM);bo.setAttribute("aria-pressed",type==="out");bi.setAttribute("aria-pressed",type==="in");
    drawPay();cancel.hidden=editId==null;head.hidden=editId==null;if(editId!=null)head.textContent="記録を直しています。直したら「上書き保存」を押します。"}
  function defPay(){pay=S.cards.length&&S.lastPay!=="cash"?"card":"cash";cid=S.lastCid!=null&&L.findCard(S,S.lastCid)?S.lastCid:null}
  function drawPay(){var ok=S.cards.length>0&&type==="out";pr.hidden=!ok;if(!ok)return;if(!L.findCard(S,cid))cid=S.cards[0].id;
    pc.setAttribute("aria-pressed",pay==="cash");pk.setAttribute("aria-pressed",pay==="card");csel.textContent="";S.cards.forEach(function(c){var o=el("option",null,c.n);o.value=c.id;csel.appendChild(o)});csel.value=cid;csel.hidden=!(pay==="card"&&S.cards.length>1)}
  function reset(){amt="";si.value="";memo.value="";date.value=TODAY;editId=null;defPay();drawPay()}
  function onSave(){var a=L.calc(amt);if(!a)return;var d=/^\d{4}-\d{2}-\d{2}$/.test(date.value)?date.value:TODAY;
    var sub=(type==="out"&&cat===L.SPLIT_FROM)?Math.min(L.int(si.value),a):0,m=memo.value.trim(),e=editId!=null?L.findEntry(S,editId):null,was=editId!=null;
    var cd=(type==="out"&&S.cards.length&&pay==="card"&&L.findCard(S,cid))?cid:null;
    if(e){e.date=d;e.t=type;e.c=cat;e.memo=m;e.a=a;e.sub=sub;if(e.prov)e.prov=false;if(cd!=null)e.cd=cd;else delete e.cd}
    else{var ne={date:d,t:type,c:cat,memo:m,a:a,sub:sub};if(cd!=null)ne.cd=cd;L.addEntry(S,ne)}
    var ok=save();reset();openId=delId=null;show();renderAll();if(ok)toast((was&&e?"直しました: ":"保存しました: ")+cat+" "+yen(a))}
  defPay();drawChips();show();
  return {refresh:function(){if(S.lastPay==null&&editId==null)defPay();drawPay()},setDate:function(d){date.value=d;memo.focus()},load:function(e){type=e.t;cat=e.c;amt=String(e.a);si.value=e.sub||"";memo.value=e.memo||"";date.value=e.date;editId=e.id;if(e.cd!=null&&L.findCard(S,e.cd)){pay="card";cid=e.cd}else pay="cash";drawChips();show()}};
}

function renderAll(){
  var cur=L.ym(TODAY);
  /* 月の切り替え(カレンダーとグラフで共通) */
  document.querySelectorAll("[data-mon]").forEach(function(w){w.textContent="";
    var p=btn(null,"◀",function(){mo=L.addMonth(mo,-1);selDay=null;openId=delId=null;renderAll()}),n=btn(null,"▶",function(){mo=L.addMonth(mo,1);selDay=null;openId=delId=null;renderAll()});
    p.setAttribute("aria-label","前の月");n.setAttribute("aria-label","次の月");
    w.appendChild(p);w.appendChild(el("b",null,mo.slice(0,4)+"年"+(+mo.slice(5,7))+"月"));w.appendChild(n)});
  /* 入力: さいきんの記録(入れた順の新しい4件) */
  var rc=$("recent");rc.textContent="";var rec=S.entries.slice(-4).reverse();
  if(rec.length)addRows(rc,rec,true,false);else emptyLi(rc,"まだ記録がありません。上で金額を入れて「保存」を押します。");
  /* カレンダー */
  var cal=$("cal"),me=L.inMonth(S,mo);cal.textContent="";
  ["日","月","火","水","木","金","土"].forEach(function(w){cal.appendChild(el("div","w",w))});
  for(var k=0;k<L.firstDow(mo);k++)cal.appendChild(el("div","e"));
  var dn=L.daysIn(mo);
  for(var d=1;d<=dn;d++){(function(d){var ds=mo+"-"+L.pad(d),o=0,i=0;me.forEach(function(e){if(e.date===ds){if(e.t==="in")i+=e.a;else o+=e.a}});
    var b=btn(ds===TODAY?"today":"",null,function(){selDay=selDay===d?null:d;openId=delId=null;renderAll()});b.appendChild(el("b",null,d));
    b.appendChild(el("span","i",i?num(i):" "));b.appendChild(el("span","o",o?num(o):" "));
    b.setAttribute("aria-pressed",d===selDay);b.setAttribute("aria-label",(+mo.slice(5,7))+"月"+d+"日 収入"+yen(i)+" 支出"+yen(o));cal.appendChild(b)})(d)}
  var ti=L.tot(S,mo,"in"),to=L.tot(S,mo,"out"),cy=L.carry(S,mo);
  $("sIn").textContent=yen(ti);$("sOut").textContent=yen(to);$("sNet").textContent=yen(ti-to);$("sCarry").textContent=yen(cy);$("sBal").textContent=yen(cy+ti-to);
  var dl=$("daylist");dl.textContent="";var mm=+mo.slice(5,7);
  var list=me.filter(function(e){return selDay==null||e.date===mo+"-"+L.pad(selDay)}).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:b.id-a.id});
  $("dayttl").textContent=selDay==null?mm+"月の記録(新しい順)":mm+"月"+selDay+"日の記録";$("allday").hidden=selDay==null;
  if(list.length)addRows(dl,list,false,selDay==null);else emptyLi(dl,selDay==null?"この月の記録はありません":"この日の記録はありません");
  /* 目安(いつも今月) */
  var t=L.byCat(S,cur,"out"),spent=L.tot(S,cur,"out"),inc=S.income||0,rest=inc-spent,rb=$("restbar");
  $("rest").textContent=inc?yen(rest):"—";rb.style.width=inc?Math.min(100,Math.round(spent/inc*100))+"%":"0";rb.className=rest<0?"over":"";
  $("restnote").textContent=inc?"月収"+yen(inc)+"のうち "+yen(spent)+" を使用。今月は残り"+(L.daysIn(cur)-(+TODAY.slice(8,10)))+"日。":"「設定」で月収を入れると、ここに目安が出ます。今月の支出は "+yen(spent)+"。";
  var bw=$("buds");bw.textContent="";
  if(!inc)bw.appendChild(el("p","empty","月収を入れると、カテゴリごとの目安が出ます。"));
  else L.budgets(inc).forEach(function(x){var u=t[x[0]]||0,b=x[1],dv=el("div","bud"),h=el("div");h.appendChild(el("span",null,x[0]));h.appendChild(el("span","yen",yen(u)+" / "+yen(b)));dv.appendChild(h);
    var m=el("div","meter"),i=el("i",u>b?"over":"");i.style.width=(b?Math.min(100,Math.round(u/b*100)):0)+"%";m.appendChild(i);dv.appendChild(m);
    dv.appendChild(el("div","rest"+(u>b?" over":""),u>b?"目安を "+yen(u-b)+" こえています":"あと "+yen(b-u)));bw.appendChild(dv)});
  var mu=$("monthly");mu.textContent="";
  if(!S.fixed.length)emptyLi(mu,"まだありません。「設定」の「毎月引かれるもの」から足します。");
  S.fixed.forEach(function(f){var e=L.fixedEntry(S,f.id,cur),li=el("li"),l=el("div");l.appendChild(document.createTextNode(f.c+" "));
    l.appendChild(el("span","tag"+(f.kind==="固定"?" fix":""),f.kind==="固定"?"毎月同じ":(e&&!e.prov?"直した":"仮")));
    l.appendChild(el("small",null,!e?"今月は"+f.day+"日に入ります":f.kind==="固定"?"今月の分は入っています":e.prov?"前の月と同じ額で入れています":"今月の請求額に直しました"));
    var r=el("div");r.style.textAlign="right";r.appendChild(el("div","yen",yen(e?e.a:f.a)));
    if(e&&e.prov)r.appendChild(btn("mini","請求額に直す",function(){form.load(e);go(0)}));
    li.appendChild(l);li.appendChild(r);mu.appendChild(li)});
  /* 入れ忘れの知らせ */
  var ms=L.missedYesterday(S,TODAY);$("missed").hidden=!ms;if(ms)$("missedTxt").textContent="きのう("+md(ms)+")の記録がまだありません。";
  /* グラフ: 並びは毎月同じ(カテゴリーの決まった順)。0円も同じ場所に並べる */
  var tr=gType==="tr";$("gOut").setAttribute("aria-pressed",gType==="out");$("gIn").setAttribute("aria-pressed",gType==="in");$("gTr").setAttribute("aria-pressed",tr);
  $("pieCard").hidden=tr;$("trCard").hidden=!tr;
  if(!tr){var gsum=L.tot(S,mo,gType),arr=L.ordered(L.byCat(S,mo,gType),gType==="out"?L.CATS:L.INCATS);
    var svg=$("pie");svg.textContent="";var off=0,C=2*Math.PI*15.9155,NS="http://www.w3.org/2000/svg",lg=$("legend");lg.textContent="";
    arr.forEach(function(x,i){var p=gsum?x[1]/gsum:0,col="var(--c"+(i%7+1)+")";
      if(x[1]){var c=document.createElementNS(NS,"circle");c.setAttribute("cx",21);c.setAttribute("cy",21);c.setAttribute("r",15.9155);c.setAttribute("fill","none");c.setAttribute("stroke-width",7);
        c.style.stroke=col;c.setAttribute("stroke-dasharray",Math.max(0,p*C-(p<1?0.4:0))+" "+C);c.setAttribute("stroke-dashoffset",-off*C);svg.appendChild(c);off+=p}
      var li=el("li",x[1]?"":"zero"),l=el("div"),sw=el("span","sw");sw.style.background=col;l.appendChild(sw);l.appendChild(document.createTextNode(x[0]));
      var r=el("span","yen",yen(x[1]));r.appendChild(el("span","pc",(p*100).toFixed(1)+"%"));li.appendChild(l);li.appendChild(r);lg.appendChild(li)});
    $("pietotal").textContent=yen(gsum)}
  else{var ts=$("trSel");if(!ts.options.length){[["out","支出ぜんぶ"],["in","収入ぜんぶ"]].concat(L.CATS.map(function(c){return [c,c]})).forEach(function(o){var e=el("option",null,o[1]);e.value=o[0];ts.appendChild(e)})}
    ts.value=trKey;var se=L.series(S,mo,12,trKey),mx=se.reduce(function(a,x){return Math.max(a,x.v)},0),tl=$("trList");tl.textContent="";
    se.slice().reverse().forEach(function(x){var li=el("li"),m=el("div","meter"),i=el("i");i.style.width=(mx?x.v/mx*100:0)+"%";if(trKey==="in")i.style.background="var(--in)";m.appendChild(i);
      li.appendChild(el("span","tm",x.k.slice(2,4)+"/"+(+x.k.slice(5,7))));li.appendChild(m);li.appendChild(el("span","yen",yen(x.v)));tl.appendChild(li)});
    var tsum=se.reduce(function(a,x){return a+x.v},0),used=se.filter(function(x){return x.v>0}).length;
    $("trNote").textContent="上が新しい月。12か月の合計 "+yen(tsum)+(used?"、記録がある"+used+"か月の平均 "+yen(tsum/used):"")+"。"}
  renderDues();if(form)form.refresh();renderSettings();
}

/* カードの引き落とし予定 */
function renderDues(){var ds=L.dues(S,TODAY),ul=$("dues"),tot=0,has=S.cards.length>0;ul.textContent="";ds.forEach(function(x){tot+=x.amt});$("dueTot").textContent=has?yen(tot):"—";$("dueAdd").hidden=!has;
  if(!has)emptyLi(ul,"「設定」でカードを登録すると、ここに引き落とし予定が出ます。");else if(!ds.length)emptyLi(ul,"これから引かれる予定はありません。入力で「カード」を選んで保存すると、ここに出ます。");
  ds.forEach(function(x){var key=x.cid+"|"+x.date,open=dueOpen===key,li=el("li","tap"+(open?" open":"")),l=el("div");l.appendChild(document.createTextNode(md(x.date)+" "+x.name));
    l.appendChild(el("small",null,x.bill?"請求額を入れた金額(記録の合計は "+yen(x.calc)+")":x.cnt+"件の記録の合計"+(x.prov?"(締め日が仮なので、ずれることがあります)":"")));
    li.appendChild(l);li.appendChild(el("span","yen",yen(x.amt)));li.setAttribute("role","button");li.tabIndex=0;li.setAttribute("aria-expanded",open);
    function tog(){dueOpen=open?null:key;renderDues()}li.addEventListener("click",tog);li.addEventListener("keydown",function(ev){if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();tog()}});ul.appendChild(li);
    if(open){var ed=el("li","dedit"),inp=el("input");inp.type="number";inp.inputMode="numeric";inp.min="0";inp.value=x.amt;inp.setAttribute("aria-label","請求額");ed.appendChild(inp);
      ed.appendChild(btn("mini go","この額にする",function(){var v=Math.round(Number(inp.value));if(!isFinite(v)||v<0||inp.value===""){toast("金額を入れてください");return}L.setBill(S,x.cid,x.date,v);dueOpen=null;save();renderAll();toast("請求額を入れました: "+yen(v))}));
      if(x.bill)ed.appendChild(btn("mini","記録の合計に戻す",function(){L.setBill(S,x.cid,x.date,null);dueOpen=null;save();renderAll();toast("記録の合計に戻しました")}));ul.appendChild(ed)}});
  var b=L.bal(S,TODAY),nt=$("dueNote");nt.className="note";
  nt.textContent=has?"口座にあるお金の見込み "+yen(b+tot)+"(残高 "+yen(b)+" + まだ引かれていないカード "+yen(tot)+")。引き落としが全部終わると "+yen(b)+" の見込みです。"+(b<0?"マイナスは、お金が足りない見込みです。":"")+" ※カードを登録する前の記録には、カードの印がありません。そのぶんは、上で請求額を足します。":"";
  var dc=$("dueCard"),dd=$("dueDate"),pv=dc.value;dc.textContent="";S.cards.forEach(function(c){var o=el("option",null,c.n);o.value=c.id;dc.appendChild(o)});if(pv&&L.findCard(S,+pv))dc.value=pv;fillDueDates()}
function fillDueDates(){var dc=$("dueCard"),dd=$("dueDate"),c=L.findCard(S,+dc.value),pv=dd.value;dd.textContent="";if(!c)return;
  for(var i=0;i<8;i++){var d=L.payDateIn(c,L.addMonth(L.ym(TODAY),i-1));if(d<TODAY)continue;var o=el("option",null,md(d)+" 引き落とし");o.value=d;dd.appendChild(o)}if(pv)dd.value=pv}

/* 買い物 */
function renderWants(){var W=S.shop,r=L.wCalc(W,S.wants);
  $("wSrcB").setAttribute("aria-pressed",W.src==="bonus");$("wSrcS").setAttribute("aria-pressed",W.src==="save");
  $("wAmtLab").textContent=W.src==="bonus"?"ボーナスの額":"貯金の額";
  $("wModeP").setAttribute("aria-pressed",W.mode==="pct");$("wModeY").setAttribute("aria-pressed",W.mode==="yen");$("wUnit").textContent=W.mode==="pct"?"%":"円";
  $("wKeepNote").textContent=r.amt?"残す分は "+yen(r.keep)+"("+(r.keep/r.amt*100).toFixed(r.keep*100%r.amt?1:0)+"%)。"+yen(r.amt)+" − "+yen(r.keep)+" = "+yen(r.use):"上に額を入れると、使える額が出ます。";
  $("wUse").textContent=yen(r.use);
  var bar=$("wBar"),buy=Math.min(r.sum,r.use);bar.textContent="";
  [["k",r.keep],["b",buy]].forEach(function(x){if(!r.amt||!x[1])return;var i=el("i",x[0]);i.style.width=(x[1]/r.amt*100)+"%";bar.appendChild(i)});
  bar.setAttribute("aria-label","残す分 "+yen(r.keep)+"、買う予定 "+yen(r.sum)+"、空き "+yen(Math.max(0,r.rest)));
  var key=$("wKey");key.textContent="";
  [["--ac","残す",r.keep],["--c3","買う予定",r.sum],["--bar","空き",Math.max(0,r.rest)]].forEach(function(x){var s=el("span"),sw=el("span","sw");sw.style.background="var("+x[0]+")";s.appendChild(sw);s.appendChild(document.createTextNode(x[1]+" "+yen(x[2])));key.appendChild(s)});
  $("wRestLab").textContent=r.rest<0?"買う予定が、使える額をこえています":"買う予定を引いて、まだ空いている額";
  $("wRest").textContent=r.rest<0?yen(-r.rest)+" たりません":yen(r.rest);$("wRest").className="big"+(r.rest<0?" over":"");
  $("wRestNote").textContent=r.unk?"値段が未定のものが"+r.unk+"件あります(まだ数えていません)。"+(r.rest>0?"この "+yen(r.rest)+" が、それに回せる上限です。":""):"";
  var ul=$("wants");ul.textContent="";
  if(!S.wants.length){var e0=el("li");e0.style.display="block";e0.appendChild(el("small",null,"まだありません。下の「ほしいものを足す」から入れます。値段は空のままでも足せます。"));ul.appendChild(e0)}
  S.wants.forEach(function(g,ix){var li=el("li"),ck=btn("ck","✓",function(){g.on=!g.on;save();renderWants()});ck.setAttribute("aria-pressed",!!g.on);ck.setAttribute("aria-label","今回買う: "+g.n);li.appendChild(ck);
    var nm=el("div");nm.style.overflowWrap="anywhere";nm.appendChild(document.createTextNode(g.n));nm.appendChild(el("small",null,"いつ: "+g.w+" ・優先度: "+g.p));li.appendChild(nm);
    var und=g.a==null;li.appendChild(und?el("span","tag und","値段は未定"):el("span","yen",yen(g.a)));
    var st=el("div","st"),msg,cls="";
    if(und)msg=g.on?"値段が決まったら入れます":"今回は見送り";
    else if(g.on)msg=r.rest<0?"買う予定に入っています(合計がこえています)":"買う予定に入っています";
    else if(r.rest>=g.a){msg="入れても足ります(空きは "+yen(r.rest-g.a)+" に)";cls="ok"}
    else{msg="入れると "+yen(g.a-r.rest)+" たりません";cls="ng"}
    st.appendChild(el("small",cls,msg));
    if(und){var pb=el("label","price","値段 "),pi=el("input");pi.type="number";pi.inputMode="numeric";pi.min="0";pi.placeholder="決まったら";pi.id="wP"+ix;
      pi.addEventListener("change",function(){var v=L.int(pi.value);if(v){g.a=v;save();renderWants();toast(g.n+" の値段を入れました: "+yen(v))}});pb.appendChild(pi);pb.appendChild(document.createTextNode("円"));st.appendChild(pb)}
    var del=btn("del","消す",function(){S.wants.splice(ix,1);save();renderWants();toast("消しました: "+g.n)});del.setAttribute("aria-label",g.n+" をリストから消す");st.appendChild(del);
    li.appendChild(st);ul.appendChild(li)})}
function initWants(){var W=S.shop,amt=$("wAmt"),keep=$("wKeep"),pri="中";
  function fill(){amt.value=W.amt||"";keep.value=W[W.mode]||""}fill();initWants.fill=fill;
  amt.addEventListener("input",function(){S.shop.amt=L.int(amt.value);save();renderWants()});
  keep.addEventListener("input",function(){S.shop[S.shop.mode]=Math.max(0,Number(keep.value)||0);save();renderWants()});
  $("wSrcB").addEventListener("click",function(){S.shop.src="bonus";save();renderWants()});$("wSrcS").addEventListener("click",function(){S.shop.src="save";save();renderWants()});
  $("wModeP").addEventListener("click",function(){S.shop.mode="pct";keep.value=S.shop.pct||"";save();renderWants()});$("wModeY").addEventListener("click",function(){S.shop.mode="yen";keep.value=S.shop.yen||"";save();renderWants()});
  var pw=$("wPri");function drawPri(){pw.textContent="";["高","中","低"].forEach(function(p){var b=btn("chip",p,function(){pri=p;drawPri()});b.setAttribute("aria-pressed",p===pri);pw.appendChild(b)})}drawPri();
  $("wAdd").addEventListener("click",function(){var n=$("wName").value.trim(),v=L.int($("wPrice").value);
    if(!n){toast("なまえを入れてください");$("wName").focus();return}
    S.wants.push({n:n,w:$("wWhen").value.trim()||"未定",p:pri,a:v||null,on:true});$("wName").value="";$("wPrice").value="";$("wWhen").value="";
    save();renderWants();toast("足しました: "+n+(v?" "+yen(v):"(値段は未定)"))})}

/* 設定 */
function renderSettings(){var ul=$("fxList");ul.textContent="";
  if(!S.fixed.length)emptyLi(ul,"まだありません。下で足すと、毎月その日に自動で記録されます。");
  S.fixed.forEach(function(f){var li=el("li"),l=el("div");l.appendChild(document.createTextNode(f.c));l.appendChild(el("small",null,"毎月"+f.day+"日 ・"+(f.kind==="固定"?"毎月同じ額":"毎月変わる(前の月の額で仮に入れる)")));
    var r=el("div");r.style.textAlign="right";r.appendChild(el("div","yen",yen(f.a)));
    r.appendChild(btn("del","やめる",function(){L.removeFixed(S,f.id);save();renderAll();toast("やめました: "+f.c+"(入力ずみの記録は残ります)")}));li.appendChild(l);li.appendChild(r);ul.appendChild(li)});
  var cl=$("cdList");cl.textContent="";if(!S.cards.length)emptyLi(cl,"まだありません。下で足すと、入力の画面で「カード」を選べます。");
  S.cards.forEach(function(c){var li=el("li"),l=el("div");l.appendChild(document.createTextNode(c.n+" "));if(c.prov)l.appendChild(el("span","tag prov","締め日 仮"));
    l.appendChild(el("small",null,"締め日 "+(c.close?c.close+"日":"月末")+(c.prov?"(仮)":"")+" ・引き落とし "+(c.gap===2?"翌々月":"翌月")+c.pay+"日"));
    var r=el("div");r.style.cssText="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end";
    if(cdDel===c.id){r.appendChild(btn("mini danger","本当にやめる",function(){L.removeCard(S,c.id);cdDel=null;if(cdEdit===c.id)cdFormReset();save();renderAll();toast("やめました: "+c.n+"(記録は残ります。入れた請求額は消えます)")}));r.appendChild(btn("mini","やめない",function(){cdDel=null;renderSettings()}))}
    else{r.appendChild(btn("mini","直す",function(){cdEdit=c.id;cdGap=c.gap||1;$("cdName").value=c.n;$("cdClose").value=c.prov?"x":String(c.close);$("cdPay").value=c.pay;renderSettings()}));r.appendChild(btn("mini danger","やめる",function(){cdDel=c.id;renderSettings()}))}
    li.appendChild(l);li.appendChild(r);cl.appendChild(li)});
  $("cdG1").setAttribute("aria-pressed",cdGap===1);$("cdG2").setAttribute("aria-pressed",cdGap===2);$("cdAdd").textContent=cdEdit!=null?"直して保存":"カードを足す";$("cdCancel").hidden=cdEdit==null;
  $("fxK1").setAttribute("aria-pressed",fxKind==="固定");$("fxK2").setAttribute("aria-pressed",fxKind==="仮");
  $("fxNote").textContent=fxKind==="固定"?"携帯代など。1回足せば、毎月同じ額で入ります。":"電気代など。前の月と同じ額で仮に入れておき、請求額が分かったら直します。";
  $("exInfo").textContent="記録 "+S.entries.length+"件。"+(S.lastExport?"最後の書き出し: "+S.lastExport.replace(/-/g,"/"):"まだ書き出していません")+"。端末の故障や、ホーム画面のアイコンを消したときに備えて、ときどき書き出しておきます。";
  $("ver").textContent="ボーナス家計簿 "+VERSION+" ・データはこの端末の中だけにあります";renderCsv()}

/* 明細CSVの取り込み。cv={rows:CSVの行, map:列の対応, items:取り込む前の一覧} */
function cvCol(c){var m=cv.map,h=m.head&&m.head[c]?String(m.head[c]).trim():"",ex=String((cv.rows[m.start]||[])[c]||"").trim();
  return (c+1)+"列目"+(h?" "+h.slice(0,10):"")+(ex?"(例 "+ex.slice(0,10)+")":"")}
function cvFill(id,v){var sel=$(id);sel.textContent="";for(var c=0;c<cv.map.cols;c++){var o=el("option",null,cvCol(c));o.value=c;sel.appendChild(o)}sel.value=v>=0?v:0}
function cvRebuild(){cv.items=L.buildImport(S,cv.rows,cv.map);renderCsv()}
function renderCsv(){var u=L.lastImportCount(S);$("cvUndoBox").hidden=!u||!!cv;$("cvUndo").textContent="直前の取り込みを取り消す("+u+"件)";
  $("cvBox").hidden=!cv;if(!cv)return;var m=cv.map,one=m.mode==="one";
  cvFill("cvDate",m.date);cvFill("cvMemo",m.memo);cvFill("cvAmt",m.amt);cvFill("cvOut",m.out);cvFill("cvIn",m.inn);
  $("cvM1").setAttribute("aria-pressed",one);$("cvM2").setAttribute("aria-pressed",!one);$("cvOne").hidden=!one;$("cvTwo").hidden=one;
  $("cvS1").setAttribute("aria-pressed",m.sign==="plusOut");$("cvS2").setAttribute("aria-pressed",m.sign==="minusOut");
  var cc=$("cvCard");cc.textContent="";var o0=el("option",null,"カードではない(口座・現金)");o0.value="";cc.appendChild(o0);S.cards.forEach(function(c){var o=el("option",null,c.n);o.value=c.id;cc.appendChild(o)});cc.value=cv.cd==null?"":String(cv.cd);$("cvCardRow").hidden=!S.cards.length;
  var ul=$("cvList");ul.textContent="";
  cv.items.forEach(function(it){
    if(it.err){ul.appendChild(el("li","bad",it.line+"行目は取り込みません("+it.err+")"));return}
    var li=el("li",it.on?null:"off"),r1=el("div","r1"),lb=el("label"),cb=el("input"),r2=el("div","r2"),sel=el("select");
    cb.type="checkbox";cb.checked=it.on;cb.addEventListener("change",function(){it.on=cb.checked;li.className=it.on?"":"off";cvSum()});
    lb.appendChild(cb);lb.appendChild(el("span",null,md(it.date)+" "+(it.memo||"(摘要なし)")));r1.appendChild(lb);r1.appendChild(el("span","yen"+(it.t==="in"?" in":""),yen(it.a)));
    var src=(it.t==="in"?L.INCATS:L.CATS).slice();if(src.indexOf(it.c)<0)src.push(it.c);
    src.forEach(function(c){var o=el("option",null,c);o.value=c;sel.appendChild(o)});sel.value=it.c;sel.setAttribute("aria-label","カテゴリー");
    sel.addEventListener("change",function(){it.c=sel.value});r2.appendChild(sel);
    if(it.t==="in")r2.appendChild(el("span","tag fix","収入"));
    if(it.dup)r2.appendChild(el("span","tag","重複かも"));else if(it.how==="rule")r2.appendChild(el("span","tag und","前に直した分類"));
    li.appendChild(r1);li.appendChild(r2);ul.appendChild(li)});
  cvSum()}
function cvSum(){var n=0,o=0,i=0,d=0,b=0;cv.items.forEach(function(it){if(it.err){b++;return}if(it.dup)d++;if(it.on){n++;if(it.t==="in")i+=it.a;else o+=it.a}});
  $("cvSum").textContent="チェックのついた "+n+"件を取り込みます(支出 "+yen(o)+" ・収入 "+yen(i)+")。"+(d?"すでに同じ日・同じ金額の記録がある "+d+"件は「重複かも」として、チェックを外してあります。":"")+(b?"読めない行が "+b+"件あります。":"")+"カテゴリーは違う所だけ直します。直した分類は次から使います。";
  var g=$("cvGo");g.textContent=n+"件を取り込む";g.disabled=!n}
function cvDecode(buf){try{return new TextDecoder("utf-8",{fatal:true}).decode(buf)}catch(e){try{return new TextDecoder("shift_jis").decode(buf)}catch(e2){return new TextDecoder().decode(buf)}}}
function initCsv(){
  $("cvFile").addEventListener("change",function(){var f=$("cvFile").files[0];if(!f)return;var rd=new FileReader();
    rd.onerror=function(){toast("ファイルを読めませんでした")};
    rd.onload=function(){var rows=L.parseCSV(cvDecode(rd.result)).slice(0,3000),m=L.guessMap(rows);
      if(!m){cv=null;renderCsv();toast("日付のある行が見つかりませんでした(明細のCSVではないようです)");return}
      cv={rows:rows,map:m,items:[],cd:null};cvRebuild()};
    rd.readAsArrayBuffer(f)});
  [["cvDate","date"],["cvMemo","memo"],["cvAmt","amt"],["cvOut","out"],["cvIn","inn"]].forEach(function(p){$(p[0]).addEventListener("change",function(){if(!cv)return;cv.map[p[1]]=+$(p[0]).value;cvRebuild()})});
  function mode(v){if(!cv)return;var m=cv.map;m.mode=v;if(v==="one"&&m.amt<0)m.amt=m.out>=0?m.out:0;if(v==="two"){if(m.out<0)m.out=m.amt>=0?m.amt:0;if(m.inn<0)m.inn=Math.min(m.cols-1,m.out+1)}cvRebuild()}
  $("cvM1").addEventListener("click",function(){mode("one")});$("cvM2").addEventListener("click",function(){mode("two")});
  $("cvS1").addEventListener("click",function(){if(cv){cv.map.sign="plusOut";cvRebuild()}});$("cvS2").addEventListener("click",function(){if(cv){cv.map.sign="minusOut";cvRebuild()}});
  $("cvCard").addEventListener("change",function(){if(cv)cv.cd=$("cvCard").value===""?null:+$("cvCard").value});
  $("cvNo").addEventListener("click",function(){cv=null;$("cvFile").value="";renderCsv()});
  $("cvGo").addEventListener("click",function(){if(!cv)return;var n=L.commitImport(S,cv.items,S.cards.length&&cv.cd!=null&&L.findCard(S,cv.cd)?cv.cd:null);if(!n)return;if(!save()){L.undoImport(S);return}
    cv=null;$("cvFile").value="";renderAll();toast(n+"件を取り込みました")});
  $("cvUndo").addEventListener("click",function(){var n=L.undoImport(S);save();renderAll();toast(n?"取り消しました: "+n+"件":"取り消す記録がありません")})}
function cdFormReset(){cdEdit=null;cdGap=1;$("cdName").value="";$("cdClose").value="0";$("cdPay").value=27}
function initCards(){var cs=$("cdClose");[["0","末日"]].concat(Array.apply(null,Array(31)).map(function(_,i){return [String(i+1),(i+1)+"日"]})).concat([["x","あとで入れる(月末として仮に計算)"]]).forEach(function(o){var e=el("option",null,o[1]);e.value=o[0];cs.appendChild(e)});cs.value="0";
  $("cdG1").addEventListener("click",function(){cdGap=1;renderSettings()});$("cdG2").addEventListener("click",function(){cdGap=2;renderSettings()});
  $("cdAdd").addEventListener("click",function(){var n=$("cdName").value.trim(),p=L.int($("cdPay").value),cv=$("cdClose").value;if(!n){toast("カードの名前を入れてください");$("cdName").focus();return}if(p<1||p>31){toast("引き落とし日は1〜31で入れてください");$("cdPay").focus();return}
    var o={n:n.slice(0,20),close:cv==="x"?0:+cv,pay:p,gap:cdGap,prov:cv==="x"};
    if(cdEdit!=null){var c=L.findCard(S,cdEdit);if(c){c.n=o.n;c.close=o.close;c.pay=o.pay;c.gap=o.gap;c.prov=o.prov}toast("直しました: "+o.n)}else{L.addCard(S,o);toast("足しました: "+o.n)}
    cdFormReset();save();renderAll()});
  $("cdCancel").addEventListener("click",function(){cdFormReset();renderSettings()});
  $("dueCard").addEventListener("change",fillDueDates);
  $("dueBtn").addEventListener("click",function(){var cidv=+$("dueCard").value,d=$("dueDate").value,v=$("dueAmt").value;if(!L.findCard(S,cidv)||!d)return;if(v===""||!isFinite(Number(v))||Number(v)<0){toast("請求額を入れてください");$("dueAmt").focus();return}
    L.setBill(S,cidv,d,Math.round(Number(v)));$("dueAmt").value="";save();renderAll();toast("請求額を足しました: "+md(d)+" "+yen(Math.round(Number(v))))})}
function initSettings(){var inc=$("sIncome"),car=$("sCarry"),sel=$("fxCat");
  function fill(){inc.value=S.income||"";car.value=S.carry0||""}fill();initSettings.fill=fill;
  inc.addEventListener("change",function(){S.income=L.int(inc.value);save();renderAll();toast("月収を保存しました")});
  car.addEventListener("change",function(){var v=Math.round(Number(car.value));S.carry0=isFinite(v)?v:0;save();renderAll();toast("繰越金のはじめの額を保存しました")});
  L.CATS.forEach(function(c){var o=el("option",null,c);o.value=c;sel.appendChild(o)});sel.value="携帯代";
  $("fxK1").addEventListener("click",function(){fxKind="固定";renderSettings()});$("fxK2").addEventListener("click",function(){fxKind="仮";renderSettings()});
  $("fxAdd").addEventListener("click",function(){var a=L.int($("fxAmt").value),d=L.int($("fxDay").value);
    if(!a){toast("金額を入れてください");$("fxAmt").focus();return}if(d<1||d>31){toast("日は1〜31で入れてください");$("fxDay").focus();return}
    L.addFixed(S,{c:sel.value,a:a,day:d,kind:fxKind},TODAY);var n=L.applyFixed(S,TODAY);$("fxAmt").value="";save();renderAll();
    toast("足しました: "+sel.value+(n?"(今月の分も記録しました)":"(今月は"+d+"日に入ります)"))});
  /* 書き出し */
  $("exBtn").addEventListener("click",function(){S.lastExport=TODAY;save();var txt=JSON.stringify(S,null,1),name="kakeibo_"+TODAY+".json";
    $("exOut").value=txt;$("exBox").hidden=false;$("imBox").hidden=true;renderSettings();
    try{var f=new File([txt],name,{type:"application/json"});if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).catch(function(){});return}}catch(e){}
    try{var a=el("a");a.href=URL.createObjectURL(new Blob([txt],{type:"application/json"}));a.download=name;document.body.appendChild(a);a.click();a.remove()}catch(e2){}});
  $("exCopy").addEventListener("click",function(){var t=$("exOut");function fb(){t.focus();t.select();toast("選びました。コピーを押してください")}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t.value).then(function(){toast("コピーしました")},fb);else fb()});
  /* 読み込み */
  function offer(txt){var o;try{o=JSON.parse(txt)}catch(e){toast("読めませんでした(書き出したデータではないようです)");return}
    var why=L.check(o);if(why){toast(why);return}pending=o;
    $("imMsg").textContent="記録 "+o.entries.length+"件のデータに置きかえます。いまこの端末にある記録 "+S.entries.length+"件は消えます。";$("imConfirm").hidden=false}
  $("imBtn").addEventListener("click",function(){$("imBox").hidden=!$("imBox").hidden;$("exBox").hidden=true;$("imConfirm").hidden=true;pending=null});
  $("imFile").addEventListener("change",function(){var f=$("imFile").files[0];if(!f)return;var rd=new FileReader();rd.onload=function(){offer(String(rd.result))};rd.onerror=function(){toast("ファイルを読めませんでした")};rd.readAsText(f)});
  $("imRead").addEventListener("click",function(){var t=$("imText").value.trim();if(!t){toast("先に文字を貼ってください");return}offer(t)});
  $("imNo").addEventListener("click",function(){pending=null;$("imConfirm").hidden=true});
  $("imYes").addEventListener("click",function(){if(!pending)return;S=L.normalize(pending);pending=null;save();$("imConfirm").hidden=true;$("imBox").hidden=true;$("imText").value="";$("imFile").value="";afterReplace();toast("読み込みました: 記録 "+S.entries.length+"件")});
  /* やり直し */
  $("rsBtn").addEventListener("click",function(){$("rsConfirm").hidden=false});$("rsNo").addEventListener("click",function(){$("rsConfirm").hidden=true});
  $("rsYes").addEventListener("click",function(){S=L.blank();save();$("rsConfirm").hidden=true;$("exBox").hidden=true;afterReplace();toast("すべて消しました")})}
function afterReplace(){cv=null;$("cvFile").value="";openId=delId=null;selDay=null;mo=L.ym(TODAY);L.applyFixed(S,TODAY);save();initSettings.fill();initWants.fill();renderAll();renderWants()}

function go(i){for(var k=0;k<PAGES.length;k++)$("p"+k).hidden=k!==i;
  document.querySelectorAll("#tabs button").forEach(function(b,k){b.setAttribute("aria-selected",k===i)});$("ttl").textContent=PAGES[i][0];window.scrollTo(0,0)}
function init(){var tb=$("tabs");
  PAGES.forEach(function(p,i){var b=btn(null,null,function(){go(i)});b.setAttribute("role","tab");
    var NS="http://www.w3.org/2000/svg",sv=document.createElementNS(NS,"svg"),pa=document.createElementNS(NS,"path");sv.setAttribute("viewBox","0 0 24 24");sv.setAttribute("aria-hidden","true");pa.setAttribute("d",p[1]);sv.appendChild(pa);
    b.appendChild(sv);b.appendChild(el("span",null,p[0]));tb.appendChild(b)});
  $("gOut").addEventListener("click",function(){gType="out";renderAll()});$("gIn").addEventListener("click",function(){gType="in";renderAll()});$("gTr").addEventListener("click",function(){gType="tr";renderAll()});
  $("trSel").addEventListener("change",function(){trKey=$("trSel").value;renderAll()});
  $("missedBtn").addEventListener("click",function(){var y=L.missedYesterday(S,TODAY);if(y){form.setDate(y);toast("日付をきのうにしました")}});
  $("allday").addEventListener("click",function(){selDay=null;renderAll()});
  form=buildForm($("form"));initWants();initSettings();initCards();initCsv();
  if(L.applyFixed(S,TODAY))save();
  /* カードだけ足すリンク: 開くと、記録はそのままでカードを足す(同じ名前は足さない)。#addcards=JSON */
  try{var hm=/^#addcards=(.+)$/.exec(location.hash);if(hm){var arr=JSON.parse(decodeURIComponent(hm[1])),ad=0;
    arr.forEach(function(c){if(!c||typeof c.n!=="string"||!c.n)return;if(S.cards.some(function(x){return x.n===c.n}))return;
      var pay=Math.max(1,Math.min(31,Math.round(+c.pay)||27));L.addCard(S,{n:c.n.slice(0,20),close:0,pay:pay,gap:c.gap===2?2:1,prov:true});ad++});
    if(ad)save();history.replaceState(null,"",location.pathname+location.search);setTimeout(function(){toast(ad?"カードを"+ad+"枚足しました":"カードは登録ずみです")},300)}}catch(e){}
  renderAll();renderWants();go(0);
  /* 日付が変わったら(開きっぱなしのとき)、今日を取り直す */
  document.addEventListener("visibilitychange",function(){if(document.hidden)return;var t=todayIso();if(t!==TODAY){TODAY=t;if(L.applyFixed(S,TODAY))save();renderAll()}});
  if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1"))navigator.serviceWorker.register("sw.js").catch(function(){});
}
init();
})();
