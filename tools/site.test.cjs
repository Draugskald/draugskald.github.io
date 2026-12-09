const test=require('node:test');
const assert=require('node:assert/strict');
const {adventStart,day,language,isLive,selection,render}=require('../site.js');
const data=require('../catalog.json');
test('Prague boundaries and recurring Advent',()=>{
 assert.equal(adventStart(2026),'2026-11-29');
 assert.equal(adventStart(2027),'2027-11-28');
 assert.equal(day(new Date('2026-12-24T23:00:00Z')),'2026-12-25');
 assert.equal(selection(data,'2026-11-28').hero,null);
 for(const d of ['2026-11-29','2026-12-09','2026-12-24'])assert.equal(selection(data,d).hero.id,'svetlo-na-prahu');
 assert.equal(selection(data,'2026-12-25').hero,null);
});
test('higher priority, public dates and evergreen',()=>{
 const d=structuredClone(data);
 d.offers[1]={...d.offers[0],id:'example',priority:100,window:{type:'dates',from:'2026-12-18'}};
 assert.equal(selection(d,'2026-12-17').hero.id,'svetlo-na-prahu');
 assert.equal(selection(d,'2026-12-18').hero.id,'example');
 assert.equal(selection(d,'2026-12-18').offers[0].id,'svetlo-na-prahu');
 d.offers[1].enabled=false;
 d.evergreen={...d.offers[0],id:'evergreen',window:undefined};
 assert.equal(selection(d,'2026-12-25').hero.id,'evergreen');
 assert.equal(isLive(d.merch,'2026-12-18'),false);
});
test('language and no social destinations',()=>{
 assert.equal(language('sk-SK'),'cs');assert.equal(language('cs-CZ'),'cs');assert.equal(language('en-US'),'en');assert.equal(language('de'),'en');
 for(const l of ['cs','en']){
  const s=render(data,'2026-12-09',l);
  assert.match(s,/Světlo na prahu/);
  assert.match(s,/gumroad.com\/subscribe/);
  assert.doesNotMatch(s,/facebook\.com|instagram\.com|tiktok\.com|youtube\.com|fourthwall\.com/i);
  assert.equal((s.match(/data-offer=/g)||[]).length,1);
 }
});
