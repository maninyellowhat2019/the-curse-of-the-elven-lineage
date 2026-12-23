/** One-time, additive import of the curated Telegram campaign archive (Folio v2.0). */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { config } from 'dotenv';
import postgres from 'postgres';
import { jsonBatches } from './db-batches.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DATA = resolve(ROOT, 'data/campaign-content');
const NAMESPACE = 'folio-elven-lineage-telegram-content-2026-12-16-v1'; // never change: repeat-import identity
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = new Set(['weapon','armor','shield','potion','scroll','ring','wand','rod','staff','tool','gear','treasure','misc']);
const RARITIES = new Set(['common','uncommon','rare','veryRare','legendary','artifact','varies']);
const EXPECTED = { meetings: 20, items: 42, world: 5 };
class ImportError extends Error {}
function ensure(condition, message) { if (!condition) throw new ImportError(message); }
export function key(text) { return String(text).normalize('NFKC').toLowerCase().replace(/ё/g, 'е').trim().replace(/\s+/gu, ' '); }
export function stableId(campaignId, kind, id) {
  const bytes = createHash('sha256').update(`${NAMESPACE}\0${campaignId.toLowerCase()}\0${kind}\0${id}`).digest().subarray(0,16);
  bytes[6] = (bytes[6] & 15) | 80; bytes[8] = (bytes[8] & 63) | 128;
  const h = bytes.toString('hex'); return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
function validText(value, max, label, required = false) { ensure(typeof value === 'string' && value.length <= max && (!required || value.trim()), `Некорректный текст: ${label}.`); }
function isDate(s) { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const ms = Date.parse(s+'T00:00:00Z'); return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===s; }
function distinct(rows, field, label) { ensure(new Set(rows.map(r=>r[field])).size===rows.length, `Повторяющийся ключ в данных: ${label}.`); }

export function itemProperties(item) {
  const pieces = [];
  if (item.properties.trim()) pieces.push(item.properties.trim());
  else pieces.push('Дополнительные свойства не указаны в источнике.');
  const info = [];
  if (item.attunementRequired === true) info.push(`Требуется настройка${item.attunementRestriction ? `: ${item.attunementRestriction}` : ''}.`);
  if (item.quantity != null) info.push(`Количество по исходному списку: ${item.quantity} шт. (предложенный запас, не подтверждение текущего владения).`);
  if (item.rarity == null) info.push('Редкость не указана в источнике; в каталоге отмечена как «Вариант».');
  if (item.catalogId===30) info.push('Способ активации и лимит применения именно пояса не уточнены мастером.');
  if (item.catalogId===40) info.push('Предмет указан на отдельном снимке справочника; включение в доступный ассортимент требует подтверждения.');
  if (item.catalogId===41) info.push('Начало описания на исходном снимке обрезано.');
  if (info.length) pieces.push(info.join('\n'));
  return pieces.join('\n\n');
}

async function imageData(dataDir, relative, limit) {
  ensure(typeof relative === 'string' && /^images\/[a-zA-Z0-9_@.\/-]+\.jpg$/.test(relative) && !relative.split('/').includes('..'), 'Недопустимый путь изображения в архиве.');
  const target = resolve(dataDir, relative); ensure(target.startsWith(resolve(dataDir)+sep), 'Изображение вне архива.');
  const bytes = await readFile(target);
  ensure(bytes.length>=4 && bytes[0]===0xff && bytes[1]===0xd8 && bytes[bytes.length-2]===0xff && bytes[bytes.length-1]===0xd9, `Некорректный JPEG: ${relative}`);
  const data = `data:image/jpeg;base64,${bytes.toString('base64')}`;
  ensure(data.length <= limit, `Изображение превышает лимит: ${relative}`); return data;
}

export async function loadContent(dataDir = DATA) {
  const result = {};
  for (const [kind,count] of Object.entries(EXPECTED)) {
    const rows = JSON.parse(await readFile(resolve(dataDir,kind+'.json'),'utf8'));
    ensure(Array.isArray(rows) && rows.length===count, `Ожидалось ${count} записей в ${kind}.json.`); result[kind] = rows;
  }
  const { meetings, items, world } = result;
  distinct(meetings,'meetingDate','встречи'); distinct(items,'catalogId','предметы'); distinct(world,'catalogId','статьи');
  ensure(new Set(items.map(i=>key(i.name))).size===items.length,'Повтор названия предмета.');
  ensure(new Set(world.map(w=>key(w.title))).size===world.length,'Повтор названия статьи.');
  const itemKeys = new Set(items.map(i=>i.catalogId)), worldKeys = new Set(world.map(w=>w.catalogId));
  for (const i of items) {
    ensure(Number.isInteger(i.catalogId) && KINDS.has(i.kind) && (i.rarity==null || RARITIES.has(i.rarity)), 'Некорректный тип или редкость предмета.');
    ensure(i.quantity==null || (Number.isInteger(i.quantity)&&i.quantity>0),'Некорректное количество.');
    validText(i.name,80,'название предмета',true); validText(i.description,5000,i.name); validText(i.properties,5000,i.name);
    i.importProperties = itemProperties(i); validText(i.importProperties,5000,`свойства ${i.name}`);
    i.portrait = i.imagePath ? await imageData(dataDir,i.imagePath,900_000) : '';
  }
  for (const w of world) {
    ensure(typeof w.catalogId==='string' && /^[a-z-]+$/.test(w.catalogId) && ['RACE','BESTIARY'].includes(w.type), 'Некорректный тип статьи.');
    validText(w.title,150,'название статьи',true); validText(w.summary,500,w.title); validText(w.body,30_000,w.title,true);
    ensure(Array.isArray(w.imagePaths)&&w.imagePaths.length<=6,'Слишком много изображений статьи.');
    w.images = await Promise.all(w.imagePaths.map(p=>imageData(dataDir,p,3_000_000)));
    ensure(w.images.reduce((n,x)=>n+x.length,0)<=3_300_000,'Слишком большой объём изображений статьи.');
    ensure(Array.isArray(w.links)&&w.links.length<=60,'Некорректные ссылки статей.');
    for (const l of w.links) ensure(worldKeys.has(l.target)&&l.target!==w.catalogId&&typeof l.label==='string'&&l.label.length>0&&l.label.length<=200&&!/[\[\]|\r\n]/.test(l.label)&&w.body.includes(l.label),'Некорректная ссылка в статье.');
  }
  for (const m of meetings) {
    ensure(isDate(m.meetingDate),'Некорректная дата встречи.');
    ensure(m.title===null||typeof m.title==='string','Некорректное название встречи.');
    m.importSummary = m.title ? `${m.title}\n\n${m.summary}` : m.summary;
    validText(m.importSummary,20_000,`сюжет ${m.meetingDate}`,true);
    ensure(m.links && (m.links.world??[]).every(x=>worldKeys.has(x)) && (m.links.items??[]).every(x=>itemKeys.has(x)),'Некорректная связь встречи.');
  }
  ensure(world.filter(w=>w.type==='RACE').length===4&&world.filter(w=>w.type==='BESTIARY').length===1,'Некорректное количество статей по типам.');
  return result;
}

const TABLES = { meetings:'meetings', items:'items', world:'world_articles' };
function rowLabel(kind,row) { return kind==='meetings' ? row.meetingDate : kind==='items' ? row.name : row.title; }
function sourceKey(kind,row) { return kind==='meetings' ? row.meetingDate : String(row.catalogId); }
// Keep original encounter order, unique records and the existing rules:
// exact title across types, aliases only within a matching world type.
function indexExisting(kind, records) {
  const ids = new Set(), byName = new Map(), byType = new Map();
  function add(map, name, index) {
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(index);
  }
  records.forEach((v, i) => {
    ids.add(v.id);
    add(byName, kind === 'meetings' ? v.meeting_date : key(kind === 'items' ? v.name : v.title), i);
    if (kind === 'world') add(byType, v.type+'|'+key(v.title), i);
  });
  function matches(row) {
    const primary = kind === 'meetings' ? row.meetingDate : key(rowLabel(kind,row));
    const indices = new Set(byName.get(primary));
    if (kind !== 'meetings') {
      const aliases = [...(row.aliases ?? [])];
      if (kind === 'world' && row.catalogId === 'dark-elves') aliases.push('Тёмные эльфы (дроу)');
      for (const name of new Set(aliases.map(key))) {
        const bucket = kind === 'items' ? byName.get(name) : byType.get(row.type+'|'+name);
        for (const index of bucket ?? []) indices.add(index);
      }
    }
    return [...indices].sort((a,b)=>a-b).map(i => records[i].id);
  }
  return {ids, matches};
}
/** Pure planner; deterministic identity wins over names/dates changed by the DM. */
export function planContent(content,campaignId,existing) {
  const result = {};
  for (const kind of Object.keys(TABLES)) {
    const index = indexExisting(kind,existing[kind]);
    result[kind] = content[kind].map(row=>{
      const id = stableId(campaignId,kind,sourceKey(kind,row));
      if (index.ids.has(id)) return {kind,row,id,status:'imported',label:rowLabel(kind,row)};
      const matches = index.matches(row);
      if (matches.length) return {kind,row,id,status:'existing',matches,label:rowLabel(kind,row)};
      return {kind,row,id,status:'new',label:rowLabel(kind,row)};
    });
  }
  return result;
}
function eligible(entry) {return entry && entry.status!=='existing';}
function mapById(entries) { return new Map(entries.map(e=>[String(e.row.catalogId),e])); }
export function prepareLinks(plan) {
  const world = mapById(plan.world), items=mapById(plan.items);
  const relations = new Map(), meetingWorld = [], meetingItems = [], worldBodies = new Map();
  for (const entry of plan.world.filter(e=>e.status==='new')) {
    let body=entry.row.body; const inline={};
    for (const l of entry.row.links) {
      const target=world.get(l.target); if (!eligible(target)) continue;
      const ref=createHash('sha256').update(`${entry.id}\0${target.id}\0${l.label}`).digest('hex').slice(0,12);
      // Insert opaque reference; visible label and original prose remain unchanged.
      const offset=body.indexOf(l.label); ensure(offset>=0,'Не найден текст ссылки статьи.');
      body=body.slice(0,offset)+`[[${l.label}|ref-${ref}]]`+body.slice(offset+l.label.length); inline[ref]=target.id;
      const pair=[entry.id,target.id].sort().join(':');
      if(!relations.has(pair)) relations.set(pair,{source:entry.id,target:target.id});
    }
    validText(body,30_000,entry.row.title); worldBodies.set(entry.id,{body,inline});
  }
  // Do not touch pre-existing meetings (including their links). Only known sourced entries qualify.
  for (const entry of plan.meetings.filter(e=>e.status==='new')) {
    for (const k of new Set(entry.row.links.world??[])) {const t=world.get(k);if(eligible(t)) meetingWorld.push({meeting:entry.id,target:t.id});}
    for (const k of new Set(entry.row.links.items??[])) {const t=items.get(String(k));if(eligible(t)) meetingItems.push({meeting:entry.id,target:t.id});}
  }
  return {relations:[...relations.values()],meetingWorld,meetingItems,worldBodies};
}

const requiredColumns = {
 campaigns:['id','name'], users:['id','display_name'], memberships:['user_id','campaign_id','role'],
 meetings:['id','campaign_id','created_by','meeting_date','summary','revision'],
 items:['id','campaign_id','created_by','name','kind','rarity','properties','description','weight','price_amount','price_coin','portrait_url','owner_character_id'],
 world_articles:['id','campaign_id','created_by','type','title','summary','body','visibility','parent_id','race_id','cover_url','images','inline_links'],
 world_relations:['source_id','target_id','kind'], meeting_world_links:['meeting_id','article_id'], meeting_item_links:['meeting_id','item_id'],
};
async function verifySchema(tx) {
  const columns = await tx`select table_name,column_name from information_schema.columns where table_schema='public' and table_name in ${tx(Object.keys(requiredColumns))}`;
  const found = new Set(columns.map(c=>`${c.table_name}.${c.column_name}`));
  const missing = Object.entries(requiredColumns).flatMap(([t,cs])=>cs.filter(c=>!found.has(t+'.'+c)).map(c=>t+'.'+c));
  ensure(!missing.length, 'Схема базы не соответствует Folio v2.0 (нет: '+missing.slice(0,6).join(', ')+'). Проверьте подключение и выполненные миграции, особенно 0010_folio_v2. Импорт остановлен.');
}
async function campaignsAndDMs(tx) {
  const campaigns=await tx`select id,name from public.campaigns order by name,id`;
  const dms=await tx`select m.campaign_id, u.id, u.display_name from public.memberships m join public.users u on u.id=m.user_id where m.role='DM' order by u.display_name,u.id`;
  return {campaigns,dms};
}
function chooseTarget(options,{campaigns,dms}) {
  ensure(campaigns.length>0,'В базе нет кампаний. Сначала создайте кампанию и учётную запись мастера через приложение.');
  const campaign = options.campaignId ? campaigns.find(c=>c.id.toLowerCase()===options.campaignId) : campaigns.length===1 ? campaigns[0] : null;
  ensure(campaign,'Нужно однозначно выбрать кампанию: выполните --list и укажите --campaign-id <UUID>.');
  const eligible = dms.filter(d=>d.campaign_id===campaign.id);
  const author = options.authorId ? eligible.find(d=>d.id.toLowerCase()===options.authorId) : eligible.length===1 ? eligible[0] : null;
  ensure(author, eligible.length ? 'Нужно выбрать мастера: выполните --list и укажите --author-id <UUID>.' : 'У выбранной кампании нет участника с ролью DM. Сначала назначьте мастера.');
  return {campaign,author};
}
async function existingRows(tx,campaignId) {
  return {
    meetings:await tx`select id, meeting_date::text as meeting_date from public.meetings where campaign_id=${campaignId}`,
    items:await tx`select id,name from public.items where campaign_id=${campaignId}`,
    world:await tx`select id,title,type from public.world_articles where campaign_id=${campaignId}`,
  };
}
function summarize(plan,links) {
  const counts={};for(const kind of Object.keys(TABLES)) counts[kind]={new:plan[kind].filter(e=>e.status==='new').length,imported:plan[kind].filter(e=>e.status==='imported').length,existing:plan[kind].filter(e=>e.status==='existing').length};
  return {counts,links:{meetingWorld:links.meetingWorld.length,meetingItems:links.meetingItems.length,worldRelations:links.relations.length},skipped:Object.values(plan).flat().filter(e=>e.status==='existing').map(e=>({label:e.label,kind:e.kind,ids:e.matches}))};
}
/** Public API for isolated integration tests. No DDL, DELETE, UPDATE or upsert of existing records. */
export async function executeImport(sql,content,options={}) {
  return sql.begin(options.apply ? '' : 'read only', async tx=>{
    await tx`set local lock_timeout='10s'`; await tx`set local statement_timeout='90s'`;
    await verifySchema(tx);
    const targets=await campaignsAndDMs(tx);
    if(options.list) return {targets};
    const {campaign,author}=chooseTarget(options,targets);
    if (options.apply) {
      // Serialize competing imports and prevent live write races on name/date checks.
      // No table lock is taken in read-only/dry-run mode.
      await tx`select pg_advisory_xact_lock(hashtextextended(${NAMESPACE+':'+campaign.id},0))`;
      await tx`lock table public.meetings, public.items, public.world_articles in share row exclusive mode`;
    }
    const plan=planContent(content,campaign.id,await existingRows(tx,campaign.id));
    const links=prepareLinks(plan); const result={campaign,author,visibility:options.publishWorld?'PUBLIC':'DRAFT',...summarize(plan,links)};
    if (!options.apply) return result;
    // All inserts happen under one transaction; exceptions roll back the entire batch.
    const fresh = kind => plan[kind].filter(e => e.status === 'new');
    const meetings = fresh('meetings').map(({id,row}) => ({id,day:row.meetingDate,summary:row.importSummary}));
    for (const {text} of jsonBatches(meetings)) {
      await tx`insert into public.meetings(id,campaign_id,created_by,meeting_date,summary)
        select id,${campaign.id},${author.id},day,summary from
        jsonb_to_recordset(${text}::text::jsonb) as b(id uuid,day date,summary text)`;
    }
    const items = fresh('items').map(({id,row}) => ({id,name:row.name,kind:row.kind,rarity:row.rarity??'varies',
      properties:row.importProperties,description:row.description,portrait:row.portrait}));
    for (const {text} of jsonBatches(items)) {
      await tx`insert into public.items(id,campaign_id,created_by,name,kind,rarity,properties,description,weight,price_amount,price_coin,portrait_url,owner_character_id)
        select id,${campaign.id},${author.id},name,kind,rarity,properties,description,0,0,'gp',portrait,null
        from jsonb_to_recordset(${text}::text::jsonb) as b(id uuid,name text,kind text,rarity text,properties text,description text,portrait text)`;
    }
    const world = fresh('world').map(({id,row}) => ({id,type:row.type,title:row.title,summary:row.summary,
      images:row.images,...links.worldBodies.get(id)}));
    for (const {text,count} of jsonBatches(world)) {
      const saved = await tx`insert into public.world_articles(id,campaign_id,created_by,type,title,summary,body,visibility,parent_id,race_id,cover_url,images,inline_links)
        select id,${campaign.id},${author.id},type,title,summary,body,${result.visibility},null,null,coalesce(images->>0,''),images,"inline"
        from jsonb_to_recordset(${text}::text::jsonb) as b(id uuid,type text,title text,summary text,body text,images jsonb,"inline" jsonb)
        returning jsonb_typeof(images) as gallery_type,jsonb_typeof(inline_links) as links_type`;
      ensure(saved.length===count && saved.every(row=>row.gallery_type==='array' && row.links_type==='object'),
        'Некорректный формат галереи или ссылок. Импорт отменён.');
    }
    for (const {text} of jsonBatches(links.meetingWorld)) {
      await tx`insert into public.meeting_world_links(meeting_id,article_id)
        select meeting,target from jsonb_to_recordset(${text}::text::jsonb) as b(meeting uuid,target uuid) on conflict do nothing`;
    }
    for (const {text} of jsonBatches(links.meetingItems)) {
      await tx`insert into public.meeting_item_links(meeting_id,item_id)
        select meeting,target from jsonb_to_recordset(${text}::text::jsonb) as b(meeting uuid,target uuid) on conflict do nothing`;
    }
    for (const {text} of jsonBatches(links.relations)) {
      await tx`insert into public.world_relations(source_id,target_id,kind)
        select source,target,'RELATED' from jsonb_to_recordset(${text}::text::jsonb) as b(source uuid,target uuid) on conflict do nothing`;
    }
    return result;
  });
}

export function parseArgs(args) {
  const options={apply:false,publishWorld:false,list:false,validate:false,help:false};
  for (let i=0;i<args.length;i++) {
    const arg=args[i];
    if(arg==='--apply') options.apply=true;
    else if(arg==='--dry-run') options.dry=true;
    else if(arg==='--publish-world') options.publishWorld=true;
    else if(arg==='--list') options.list=true;
    else if(arg==='--validate') options.validate=true;
    else if(arg==='--help'||arg==='-h') options.help=true;
    else if(arg==='--campaign-id'||arg==='--author-id') {
      const value=args[++i]; ensure(typeof value==='string'&&UUID.test(value),`После ${arg} нужен UUID.`); options[arg==='--campaign-id'?'campaignId':'authorId']=value.toLowerCase();
    } else throw new ImportError('Неизвестный параметр. Используйте --help.');
  }
  ensure(!(options.apply&&(options.dry||options.list||options.validate)),'--apply нельзя совмещать с --dry-run, --list или --validate.');
  ensure(!(options.list&&options.validate),'Выберите один режим: --list или --validate.');
  return options;
}
function printResult(r,apply) {
  if(r.targets) {
    for(const c of r.targets.campaigns) {
      console.log(`Кампания: ${c.name} | ${c.id}`);
      const masters=r.targets.dms.filter(d=>d.campaign_id===c.id);
      if(!masters.length) console.log('  Мастера нет.');
      for(const d of masters) console.log(`  DM: ${d.display_name} | ${d.id}`);
    }
    if(!r.targets.campaigns.length) console.log('Кампаний нет.'); return;
  }
  console.log(`\n${apply?'ИМПОРТ ЗАВЕРШЁН':'ПРЕДПРОСМОТР — БД НЕ ИЗМЕНЕНА'}\nКампания: ${r.campaign.name} (${r.campaign.id})\nАвтор: ${r.author.display_name} (${r.author.id})\nВидимость новых статей: ${r.visibility==='PUBLIC'?'Публичные (участникам кампании)':'Черновики (мастеру)'}`);
  const labels={meetings:'Игровые встречи',items:'Предметы',world:'Статьи мира'};
  for(const [k,c] of Object.entries(r.counts)) console.log(`${labels[k]}: ${apply?'добавлено':'будет добавлено'} ${c.new}; уже импортировано ${c.imported}; существующих совпадений пропущено ${c.existing}`);
  console.log(`Связи: встречи — статьи ${r.links.meetingWorld}, встречи — предметы ${r.links.meetingItems}, связанные статьи ${r.links.worldRelations}.`);
  if(r.skipped.length) {console.log('Совпадающие записи не перезаписываются:');for(const s of r.skipped) console.log(`  ${s.label} (${s.ids.length} совп.)`);}
  if(!apply) console.log('Для записи повторите команду с --apply вместо --dry-run; проверьте кампанию и автора.');
}
const HELP=`Импорт контента кампании (по умолчанию безопасный предпросмотр)\n\n  node scripts/import-campaign-content.mjs --validate\n  node scripts/import-campaign-content.mjs --list\n  node scripts/import-campaign-content.mjs --dry-run --publish-world\n  node scripts/import-campaign-content.mjs --apply --publish-world\n\n  --campaign-id UUID  выбрать кампанию при нескольких\n  --author-id UUID    выбрать мастера (DM) этой кампании\n  --publish-world     новые статьи видны участникам кампании; без флага — черновики\n  --validate          проверить данные без подключения\n  --list              показать кампании и их мастеров без записи\n  --dry-run           считать план без записи (режим по умолчанию)\n  --apply             выполнить импорт одной транзакцией\n\nDATABASE_URL из .env в корне проекта (DIRECT_URL — только запасной вариант).`;
async function main() {
  let sql;
  try {
    const options=parseArgs(process.argv.slice(2)); if(options.help){console.log(HELP);return;}
    const content=await loadContent();
    if(options.validate) { console.log(`Данные прошли проверку: ${content.meetings.length} встреч, ${content.items.length} предметов, ${content.world.length} статей; 32 изображения. БД не подключалась.`); return; }
    config({path:resolve(ROOT,'.env'),quiet:true});
    const url=process.env.DATABASE_URL||process.env.DIRECT_URL; ensure(url,'Не задан DATABASE_URL или DIRECT_URL в .env корня проекта.');
    // Use the application's target, not a separately supplied connection on the command line.
    console.log(`Подключение: ${process.env.DATABASE_URL?'DATABASE_URL':'DIRECT_URL'} (значение не выводится).`);
    sql=postgres(url,{prepare:false,max:1,connect_timeout:15,idle_timeout:15});
    printResult(await executeImport(sql,content,options),options.apply);
  } catch(error) {
    if(error instanceof ImportError) console.error(error.message);
    else if(error?.code==='55P03'||error?.code==='57014') console.error('База занята, импорт остановлен. Повторите позже; транзакция не завершена.');
    else {
      // Driver exceptions may include SQL values and connection credentials; never print them.
      const code=typeof error?.code==='string'&&/^[A-Z0-9_]{2,30}$/.test(error.code)?` (${error.code})`:'';
      console.error(`Импорт остановлен из-за ошибки подключения, файла или базы${code}. Проверьте .env, миграции и права доступа. Неподтверждённая транзакция откатится сервером; при обрыве связи проверьте результат повторным --dry-run.`);
    }
    process.exitCode=1;
  } finally {if(sql) await sql.end({timeout:5}).catch(()=>{});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) await main();
