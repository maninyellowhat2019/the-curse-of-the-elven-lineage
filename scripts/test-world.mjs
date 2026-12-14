// Run with Node.js >= 22.13: node --test scripts/test-world.mjs
// Tests the actual dependency-free TypeScript modules without a live database.
import { strict as assert } from 'node:assert';
import { test, after } from 'node:test';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const temp = await mkdtemp(join(tmpdir(), 'dnd-world-tests-'));
after(() => rm(temp, { recursive: true, force: true }));
for (const name of ['world-meta', 'world-input', 'world-text']) {
  const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
  const js = stripTypeScriptTypes(source).replace(/from "\.\/world-meta"/g, 'from "./world-meta.mjs"');
  await writeFile(join(temp, `${name}.mjs`), js);
}
const meta = await import(pathToFileURL(join(temp, 'world-meta.mjs')).href);
const input = await import(pathToFileURL(join(temp, 'world-input.mjs')).href);
const { tokenizeWorldText } = await import(pathToFileURL(join(temp, 'world-text.mjs')).href);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const dm = { userId: uuid(1), role: 'DM' };
const author = { userId: uuid(2), role: 'PLAYER' };
const player = { userId: uuid(3), role: 'PLAYER' };
const valid = (type = 'RACE') => ({ ...input.emptyWorldArticleInput(type), title: 'Эльфы' });
const image = 'data:image/jpeg;base64,AAAA';
const node = (id, type, parentId = null, raceId = null) => ({ id, type, parentId, raceId });
const success = (raw, ...args) => { const result = input.parseWorldArticleInput(raw, ...args); assert.equal(result.ok, true, result.error); return result.value; };
const failure = (raw, ...args) => assert.equal(input.parseWorldArticleInput(raw, ...args).ok, false);

test('visibility matrix: public, own/other draft, secret including former author', () => {
  for (const [visibility, expected] of [['PUBLIC', [true,true,true]], ['DRAFT', [true,true,false]], ['SECRET', [true,false,false]]]) {
    assert.deepEqual([dm, author, player].map(v => meta.canReadWorldVisibility(v, { createdBy: author.userId, visibility })), expected);
  }
});
test('all seven approved types and exact parent/link matrix', () => {
  const expected = {
    RACE:[[],false,false,false,false], STATE:[['RACE'],false,true,false,true],
    LOCATION:[['RACE','STATE','LOCATION'],true,true,true,true], DEITY:[['RACE'],false,false,false,false], HISTORY:[[],true,true,true,true],
    CHARACTER:[[],true,true,true,true], BESTIARY:[[],false,false,false,false],
  };
  assert.deepEqual(meta.WORLD_TYPE_ORDER, Object.keys(expected));
  for (const [type, rules] of Object.entries(expected)) {
    assert.deepEqual([meta.worldParentTypes(type),meta.WORLD_RACE_FIELD_TYPES.has(type),meta.WORLD_DEITY_LINK_TYPES.has(type),meta.WORLD_CHARACTER_LINK_TYPES.has(type),meta.WORLD_ITEM_LINK_TYPES.has(type)],rules);
    assert.equal(meta.worldTypeRequiresParent(type),rules[0].length > 0);
  }
});
test('hidden parent and race identifiers are removed from options', () => {
  const rows = [node('r','RACE'),node('town','LOCATION','hidden','hidden'),node('loc','LOCATION','r','r')];
  assert.deepEqual(meta.visibleWorldHierarchy(rows),[rows[0],node('town','LOCATION'),rows[2]]);
  assert.equal(rows[1].parentId,'hidden');
});
test('ancestor check includes all intermediate nodes and terminates on cycles', () => {
  const rows = [node('a','LOCATION','c'),node('b','LOCATION','a'),node('c','LOCATION','b')];
  assert.deepEqual([...meta.worldAncestorIds(rows,'b')],['b','a','c']);
});
test('race scope includes the race itself, explicit references and geographic descendants', () => {
  const rows = [node('r','RACE'),node('s','STATE','r','r'),node('l','LOCATION','s'),node('t','LOCATION','l'),node('g','DEITY','r','r'),node('h','HISTORY',null,'r'),node('b','BESTIARY'),node('r2','RACE'),node('x','LOCATION','hidden')];
  assert.deepEqual(meta.worldRaceScope(rows,'r'),{articleIds:['r','s','l','t','g','h'],habitatIds:['r','l','t']});
  assert.deepEqual(meta.worldRaceScope(rows,'hidden'),{articleIds:[],habitatIds:[]});
  assert.deepEqual(meta.worldRaceScope(rows,'s'),{articleIds:[],habitatIds:[]});
});
test('UUIDs and enum keys are checked without prototype fallbacks', () => {
  assert.equal(meta.isWorldId(uuid(4)),true); assert.equal(meta.isWorldId('invalid'),false);
  assert.equal(meta.isWorldArticleType('toString'),false); assert.equal(meta.isWorldVisibility('__proto__'),false);
});
test('draft defaults and ordinary creation', () => {
  assert.equal(success(valid()).visibility,'DRAFT');
  assert.equal(success({...valid(),title:'  Эльфы  '}).title,'Эльфы');
});
test('parent mandatory on create, optional only for server-validated edit preservation', () => {
  failure(valid('STATE'));
  assert.equal(success({...valid('STATE'),parentId:uuid(4)}).parentId,uuid(4));
  assert.equal(success(valid('STATE'),true).parentId,null);
  assert.equal(success({...valid('RACE'),parentId:uuid(4)}).parentId,null);
});
test('invalid text, visibility, UUID, and link arrays fail instead of silently truncating', () => {
  for (const patch of [{title:''},{title:'а'.repeat(151)},{summary:'а'.repeat(501)},{body:'а'.repeat(30001)},{visibility:'WRONG'},{type:'toString'},{parentId:'bad'},{raceId:'bad'},{tagIds:['bad']},{tagIds:Array.from({length:61},(_,i)=>uuid(i))},{body:null},{images:null}]) failure({...valid(),...patch});
  assert.deepEqual(success({...valid(),tagIds:[uuid(1),uuid(1)]}).tagIds,[uuid(1)]);
});
test('six images, valid formats only, new image budget enforced', () => {
  assert.equal(success({...valid(),images:Array(6).fill(image)}).images.length,6);
  failure({...valid(),images:Array(7).fill(image)});
  failure({...valid(),images:['data:image/svg+xml;base64,AAAA']});
  failure({...valid(),images:['data:image/jpeg;base64,'+'A'.repeat(1_800_000),'data:image/jpeg;base64,'+'A'.repeat(1_800_000)]});
});
test('existing gallery references support reorder/remove without upload and reject forged indices', () => {
  const old = ['data:image/jpeg;base64,AAAA','data:image/png;base64,BBBB'];
  assert.deepEqual(success({...valid(),images:[{existing:1},{existing:0},image]},true,old).images,[old[1],old[0],image]);
  for (const idx of [-1,2,0.5,'0']) failure({...valid(),images:[{existing:idx}]},true,old);
  failure({...valid(),images:[{existing:0}]},false,old);
});
test('auto-links choose the longest title, respect Russian case and word boundaries', () => {
  const parts=tokenizeWorldText('Лесной Союз, лес; леса и Лес.',[{id:'1',title:'Лес'},{id:'2',title:'Лесной союз'}],'self');
  assert.deepEqual(parts.filter(p=>p.targetId).map(p=>[p.text,p.targetId]),[['Лесной Союз','2'],['лес','1'],['Лес','1']]);
  assert.equal(parts.map(p=>p.text).join(''),'Лесной Союз, лес; леса и Лес.');
});
test('short, self, hidden, and ambiguous titles do not become links', () => {
  const text='Я, Лес, Союз, Секрет, Лесной союз.';
  const titles=[{id:'a',title:'Я'},{id:'b',title:'Лес'},{id:'c',title:'лес'},{id:'self',title:'Союз'},{id:'self',title:'Лесной союз'}];
  const parts=tokenizeWorldText(text,titles,'self'); assert.equal(parts.some(p=>p.targetId),false); assert.equal(parts.map(p=>p.text).join(''),text);
});
test('auto-links treat regex metacharacters as literal title characters', () => {
  const text='Орден (Луна). Орден Луна.';
  const parts=tokenizeWorldText(text,[{id:'a',title:'Орден (Луна)'}],'self');
  assert.deepEqual(parts.filter(p=>p.targetId).map(p=>p.text),['Орден (Луна)']);
});

test('breadcrumbs reuse visible catalogue and stop at hidden ancestors', () => {
  const rows = [
    { ...node('r', 'RACE'), title: 'Эльфы' },
    { ...node('s', 'STATE', 'r'), title: 'Лесной союз' },
    { ...node('x', 'LOCATION', 's'), title: 'Священная роща' },
    { ...node('h', 'LOCATION', 'hidden'), title: 'Видимая локация' },
  ];
  assert.deepEqual(meta.worldPathFromOptions(rows, 'x').map(row => row.id), ['r','s','x']);
  assert.deepEqual(meta.worldPathFromOptions(rows, 'h').map(row => row.id), ['h']);
  assert.deepEqual(meta.worldPathFromOptions(rows, 'missing'), []);
});
test('breadcrumbs terminate on malformed cyclic hierarchies', () => {
  const rows = [{ ...node('a','LOCATION','b'), title:'A' }, { ...node('b','LOCATION','a'), title:'B' }];
  assert.deepEqual(meta.worldPathFromOptions(rows,'a').map(row=>row.id), ['b','a']);
});
test('SQL aggregate text decoding handles empty lists and Cyrillic', () => {
  assert.deepEqual(meta.decodeWorldRows('[]'), []);
  const rows = [{ id: uuid(4), title: 'Эльфы', parentId: null }];
  assert.deepEqual(meta.decodeWorldRows(JSON.stringify(rows)), rows);
  assert.throws(() => meta.decodeWorldRows('{}'));
  assert.throws(() => meta.decodeWorldRows('bad'));
});

test('legacy stored types are rejected on save after the real type merge', () => {
  failure({...valid('SETTLEMENT'), parentId: uuid(4)});
  failure(valid('LEGEND'));
  assert.equal(success({...valid('LOCATION'),parentId:uuid(4)}).type, 'LOCATION');
  assert.equal(success(valid('HISTORY')).type, 'HISTORY');
});
