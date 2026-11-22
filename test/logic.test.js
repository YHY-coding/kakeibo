/* 計算部分のテスト。数字はすべて架空。実行: node test/logic.test.js */
var L=require("../logic.js"),assert=require("assert"),n=0;
function t(name,f){f();n++;console.log("ok "+n+" "+name)}
function mk(){var s=L.blank();s.carry0=12000;
  L.addEntry(s,{date:"2026-10-20",t:"in",c:"給料",memo:"",a:200000,sub:0});
  L.addEntry(s,{date:"2026-10-25",t:"out",c:"食費(外食)",memo:"",a:50000,sub:0});
  L.addEntry(s,{date:"2026-11-01",t:"out",c:"食費(自炊)",memo:"スーパー",a:3120,sub:400});
  L.addEntry(s,{date:"2026-11-02",t:"out",c:"日用品",memo:"",a:1480,sub:0});
  L.addEntry(s,{date:"2026-11-20",t:"in",c:"給料",memo:"",a:200000,sub:0});
  return s}

t("月の合計",function(){var s=mk();assert.strictEqual(L.tot(s,"2026-11","out"),4600);assert.strictEqual(L.tot(s,"2026-11","in"),200000);assert.strictEqual(L.tot(s,"2026-12","out"),0)});
t("繰越金=はじめの額+前の月までの差し引き",function(){var s=mk();assert.strictEqual(L.carry(s,"2026-10"),12000);assert.strictEqual(L.carry(s,"2026-11"),162000);assert.strictEqual(L.carry(s,"2026-12"),162000+200000-4600)});
t("うち日用品は日用品へ回る。合計は変わらない",function(){var c=L.byCat(mk(),"2026-11","out");assert.strictEqual(c["食費(自炊)"],2720);assert.strictEqual(c["日用品"],1880);assert.strictEqual(c["食費(自炊)"]+c["日用品"],4600)});
t("電卓",function(){assert.strictEqual(L.calc("1200+300×2"),1800);assert.strictEqual(L.calc("1000÷3"),333);assert.strictEqual(L.calc("500-900"),0);assert.strictEqual(L.calc("120+"),120);assert.strictEqual(L.calc(""),0);assert.strictEqual(L.calc("10÷0"),0)});
var W=[{n:"コート",a:28000,on:true},{n:"イヤホン",a:15000,on:true},{n:"ベッド",a:null,on:true},{n:"旅行",a:60000,on:false}];
t("買い物 例1: 400,000・30%",function(){var r=L.wCalc({amt:400000,mode:"pct",pct:30,yen:0},W);assert.deepStrictEqual([r.keep,r.use,r.sum,r.unk,r.rest],[120000,280000,43000,1,237000])});
t("買い物 例2: 650,000・残す500,000・旅行も",function(){var w=JSON.parse(JSON.stringify(W));w[3].on=true;var r=L.wCalc({amt:650000,mode:"yen",pct:30,yen:500000},w);assert.deepStrictEqual([r.keep,r.use,r.sum,r.rest],[500000,150000,103000,47000])});
t("買い物 例3: 333,333・33%(四捨五入)",function(){var w=JSON.parse(JSON.stringify(W));w[3].on=true;var r=L.wCalc({amt:333333,mode:"pct",pct:33,yen:0},w);assert.deepStrictEqual([r.keep,r.use,r.rest],[110000,223333,120333])});
t("買い物: 残す額がもとの額より大きい・足りない・空",function(){assert.strictEqual(L.wCalc({amt:1000,mode:"yen",yen:5000},[]).use,0);assert.strictEqual(L.wCalc({amt:50000,mode:"pct",pct:0},W).rest,7000);assert.strictEqual(L.wCalc({amt:40000,mode:"pct",pct:0},W).rest,-3000);assert.strictEqual(L.wCalc({amt:"",mode:"pct",pct:30},W).use,0)});
t("月の計算: 日数・曜日・月送り",function(){assert.strictEqual(L.daysIn("2026-02"),28);assert.strictEqual(L.daysIn("2028-02"),29);assert.strictEqual(L.firstDow("2026-11"),0);assert.strictEqual(L.firstDow("2026-10"),4);assert.strictEqual(L.addMonth("2026-12",1),"2027-01");assert.strictEqual(L.addMonth("2026-01",-1),"2025-12");assert.strictEqual(L.addMonth("2026-11",0),"2026-11")});
t("目安の配分",function(){assert.deepStrictEqual(L.budgets(200000)[0],["食費(自炊)",25000]);assert.strictEqual(L.budgets(0)[0][1],0)});
t("毎月引かれるもの: 日が来たら1件。2回目は増えない",function(){var s=L.blank();L.addFixed(s,{c:"携帯代",a:3500,day:5,kind:"固定"},"2026-11-03");
  assert.strictEqual(L.applyFixed(s,"2026-11-03"),0);assert.strictEqual(L.applyFixed(s,"2026-11-05"),1);assert.strictEqual(L.applyFixed(s,"2026-11-30"),0);
  assert.strictEqual(s.entries[0].date,"2026-11-05");assert.strictEqual(s.entries[0].prov,false);
  assert.strictEqual(L.applyFixed(s,"2027-02-10"),3);assert.strictEqual(L.tot(s,"2027-01","out"),3500);assert.strictEqual(s.entries.length,4)});
t("毎月引かれるもの: 仮登録は前の月の直した額を引き継ぐ",function(){var s=L.blank();L.addFixed(s,{c:"電気代",a:6200,day:15,kind:"仮"},"2026-11-01");
  L.applyFixed(s,"2026-11-20");var e=s.entries[0];assert.strictEqual(e.prov,true);e.a=7100;e.prov=false;
  L.applyFixed(s,"2026-12-20");var e2=L.fixedEntry(s,s.fixed[0].id,"2026-12");assert.strictEqual(e2.a,7100);assert.strictEqual(e2.prov,true)});
t("毎月引かれるもの: 31日は月末に寄せる。消した月は入れ直さない",function(){var s=L.blank();L.addFixed(s,{c:"仕送り",a:20000,day:31,kind:"固定"},"2027-02-01");
  L.applyFixed(s,"2027-02-28");assert.strictEqual(s.entries[0].date,"2027-02-28");
  L.removeEntry(s,s.entries[0].id);assert.strictEqual(L.applyFixed(s,"2027-02-28"),0);assert.strictEqual(s.entries.length,0);
  assert.strictEqual(L.applyFixed(s,"2027-03-31"),1)});
t("読み込みの確認と番号の付け直し",function(){var s=mk(),o=JSON.parse(JSON.stringify(s));assert.strictEqual(L.check(o),"");
  assert.notStrictEqual(L.check({v:2,entries:[]}),"");assert.notStrictEqual(L.check(null),"");assert.notStrictEqual(L.check({v:1,entries:[{date:"11/21",t:"out",c:"x",a:1}]}),"");assert.notStrictEqual(L.check({v:1,entries:[{date:"2026-11-21",t:"out",c:"x",a:-1}]}),"");
  var m=L.normalize({v:1,entries:[{date:"2026-11-21",t:"out",c:"その他",a:100},{id:7,date:"2026-11-21",t:"out",c:"その他",a:200}]});
  assert.strictEqual(m.entries[0].id,8);assert.strictEqual(m.seq,9);assert.strictEqual(m.shop.pct,30);assert.deepStrictEqual(m.wants,[])});
t("書き出し→読み込みで同じ数字になる",function(){var s=mk(),o=L.normalize(JSON.parse(JSON.stringify(s)));assert.strictEqual(L.carry(o,"2026-12"),L.carry(s,"2026-12"));assert.strictEqual(o.entries.length,s.entries.length)});
t("推移: 月ごと・カテゴリーごと(古い順)",function(){var s=mk();assert.deepStrictEqual(L.series(s,"2026-11",3,"out").map(function(x){return x.v}),[0,50000,4600]);
  assert.deepStrictEqual(L.series(s,"2026-11",2,"in").map(function(x){return x.v}),[200000,200000]);assert.deepStrictEqual(L.series(s,"2026-11",2,"日用品").map(function(x){return x.v}),[0,1880]);assert.strictEqual(L.series(s,"2027-01",3,"out")[0].k,"2026-11")});
t("グラフの並びは決まった順。0円も並ぶ。知らないカテゴリーは後ろ",function(){var o=L.ordered({"日用品":5,"食費(外食)":9,"むかしの":3},L.CATS);assert.strictEqual(o.length,25);assert.deepStrictEqual(o[0],["食費(外食)",9]);assert.deepStrictEqual(o[1],["食費(自炊)",0]);assert.deepStrictEqual(o[24],["むかしの",3]);
  var sum=o.reduce(function(a,x){return a+x[1]},0);assert.strictEqual(sum,17)});
t("きのうの入れ忘れ",function(){var s=mk();assert.strictEqual(L.missedYesterday(s,"2026-11-03"),null);assert.strictEqual(L.missedYesterday(s,"2026-11-04"),"2026-11-03");assert.strictEqual(L.missedYesterday(s,"2026-11-21"),null);
  assert.strictEqual(L.missedYesterday(L.blank(),"2026-11-21"),null);assert.strictEqual(L.prevDay("2026-03-01"),"2026-02-28");assert.strictEqual(L.prevDay("2027-01-01"),"2026-12-31");
  var f=L.blank();L.addFixed(f,{c:"携帯代",a:1,day:1,kind:"固定"},"2026-11-01");L.applyFixed(f,"2026-11-02");L.addEntry(f,{date:"2026-10-30",t:"out",c:"その他",memo:"",a:1,sub:0});assert.strictEqual(L.missedYesterday(f,"2026-11-02"),"2026-11-01")});
console.log("all "+n+" passed");
