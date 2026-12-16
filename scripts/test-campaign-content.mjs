import { test } from 'node:test';
import assert from 'node:assert/strict';
import {loadContent,stableId,key,planContent,prepareLinks,parseArgs} from './import-campaign-content.mjs';
const data=await loadContent();
const campaign='10000000-0000-4000-8000-000000000001';
const empty={meetings:[],items:[],world:[]};

test('all curated records and images fit the v2.0 limits',()=>{
 assert.equal(data.meetings.length,20);assert.equal(data.items.length,42);assert.equal(data.world.length,5);
 assert.equal(data.items.filter(x=>x.portrait).length,5);assert.equal(data.world.flatMap(x=>x.images).length,27);
 assert.match(data.meetings.find(x=>x.meetingDate==='2025-11-04').importSummary,/^Башня\n\n/);
 assert.match(data.items.find(x=>x.catalogId===16).importProperties,/11 шт/);
 assert.match(data.items.find(x=>x.catalogId===30).importProperties,/лимит применения/);
 assert.equal(data.items.find(x=>x.catalogId===27).portrait,'');
});
test('IDs stable by campaign and source, not display name',()=>{
 const id=stableId(campaign,'items','3');assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.equal(id,stableId(campaign,'items','3'));assert.notEqual(id,stableId(campaign,'world','3'));assert.notEqual(id,stableId('20000000-0000-4000-8000-000000000001','items','3'));
 assert.equal(key('  ТЁМНЫЕ  Эльфы '),'темные эльфы');
});
test('plan skips existing date/name/alias and previously imported rows even when renamed',()=>{
 const existing={meetings:[{id:'m',meeting_date:data.meetings[0].meetingDate}],items:[{id:'i',name:'  МАСЛО ИЗБИЕНИЯ '},{id:stableId(campaign,'items','3'),name:'Переименованный доспех'}],world:[{id:'w',title:'Дроу',type:'RACE'}]};
 const plan=planContent(data,campaign,existing);
 assert.equal(plan.meetings[0].status,'existing');assert.equal(plan.items.find(x=>x.row.catalogId===19).status,'existing');assert.equal(plan.items.find(x=>x.row.catalogId===3).status,'imported');assert.equal(plan.world.find(x=>x.row.catalogId==='dark-elves').status,'existing');
 const links=prepareLinks(plan);assert.equal(links.meetingWorld.length,0);assert.equal(links.relations.length,0);assert.ok(![...links.worldBodies.values()].some(e=>e.body.includes('[[дроу|ref-')));
});
test('links are curated and retain original article text; repeated run does not restore deleted links',()=>{
 const first=planContent(data,campaign,empty), links=prepareLinks(first);assert.equal(links.meetingWorld.length,8);assert.equal(links.meetingItems.length,5);assert.equal(links.relations.length,2);
 for(const a of first.world){const body=links.worldBodies.get(a.id).body;assert.equal(body.replace(/\[\[([^|]+)\|ref-[a-f0-9]{12}\]\]/g,'$1'),a.row.body);}
 const prior={meetings:first.meetings.map(x=>({id:x.id,meeting_date:x.row.meetingDate})),items:first.items.map(x=>({id:x.id,name:x.row.name})),world:first.world.map(x=>({id:x.id,title:x.row.title,type:x.row.type}))};
 const second=planContent(data,campaign,prior), none=prepareLinks(second);assert.equal(none.meetingWorld.length+none.meetingItems.length+none.relations.length,0);assert.ok(Object.values(second).flat().every(e=>e.status==='imported'));
});
test('CLI is dry by default and rejects unsafe conflicting modes or invalid ID',()=>{
 assert.equal(parseArgs([]).apply,false);assert.equal(parseArgs(['--dry-run','--publish-world']).publishWorld,true);
 assert.throws(()=>parseArgs(['--apply','--dry-run']));assert.throws(()=>parseArgs(['--apply','--list']));assert.throws(()=>parseArgs(['--campaign-id','wrong']));assert.throws(()=>parseArgs(['--reset']));
});
