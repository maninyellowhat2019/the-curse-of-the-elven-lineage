import {test} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {storageConfig,storeImage,parseReference,thumbnail,inspectImage,digest,assertPrivateBucket,getStored} from "../src/lib/media-storage.mjs";
const campaign="11111111-1111-4111-8111-111111111111";
const bytes=await sharp({create:{width:1600,height:1200,channels:3,background:"#807442"}}).jpeg().toBuffer();
const url="data:image/jpeg;base64,"+bytes.toString("base64");
const config={url:"https://example.supabase.co",key:"test-key"};
test("legacy bytes stay compatible until storage configured",async()=>assert.equal(await storeImage(url,campaign,null),url));
test("thumbnail downscales without modifying original",async()=>{
 const preview=await thumbnail(bytes),meta=await sharp(preview).metadata();
 assert.equal(meta.width,320);assert.equal(meta.height,240);assert.equal(meta.format,"webp");
 assert.deepEqual((await inspectImage(url)).bytes,bytes);
});
test("reject non-image, SVG and invalid reference",async()=>{
 await assert.rejects(inspectImage("data:image/svg+xml;base64,AAAA"));
 await assert.rejects(inspectImage("data:image/jpeg;base64,AAAA"));
 assert.equal(parseReference("storage:v1:../../secret:jpeg",campaign),null);
 assert.equal(parseReference("storage:v1:"+digest(bytes)+":jpeg","other"),null);
 assert.throws(()=>storageConfig({SUPABASE_URL:config.url}));
});
test("storage uploads full and preview, scoped by campaign; failed upload cannot yield reference",async()=>{
 const originalFetch=globalThis.fetch;
 const calls=[],objects=new Map();let isPublic=false,fail=false;
 globalThis.fetch=async (target,options)=>{
  calls.push([target,options]);assert.equal(options.headers.Authorization,"Bearer test-key");
  if(target.includes("/bucket/"))return Response.json({public:isPublic});
  if(options.method==="POST"){if(fail)return new Response(null,{status:500});objects.set(target.split("/object/")[1],Buffer.from(options.body));return Response.json({});}
  const value=objects.get(target.split("/object/authenticated/")[1]);return new Response(value??null,{status:value?200:404});
 };
 try{
  const ref=await storeImage(url,campaign,config),paths=parseReference(ref,campaign);
  assert.equal(ref,"storage:v1:"+digest(bytes)+":jpeg");
  assert.ok(paths.original.startsWith(campaign+"/"));
  assert.deepEqual(Buffer.from(await (await getStored(config,paths.original)).arrayBuffer()),bytes);
  assert.equal((await sharp(Buffer.from(await (await getStored(config,paths.thumb)).arrayBuffer())).metadata()).width,320);
  assert.equal(calls.filter(([,o])=>o.method==="POST").length,2);
  assert.equal(await storeImage(ref,campaign,config),ref);
  isPublic=true;await assert.rejects(assertPrivateBucket(config));await assert.rejects(storeImage(url,campaign,config));
  isPublic=false;fail=true;await assert.rejects(storeImage(url,campaign,config));
 }finally{globalThis.fetch=originalFetch;}
});

test("new Supabase secret key takes precedence; legacy is compatible",()=>{
 assert.deepEqual(storageConfig({SUPABASE_URL:config.url,SUPABASE_SECRET_KEY:"sb_secret_test",SUPABASE_SERVICE_ROLE_KEY:"test-key"}),{url:config.url,key:"sb_secret_test"});
 assert.deepEqual(storageConfig({SUPABASE_URL:config.url,SUPABASE_SERVICE_ROLE_KEY:"test-key"}),config);
 assert.throws(()=>storageConfig({SUPABASE_URL:config.url,SUPABASE_SECRET_KEY:"sb_publishable_test"}));
 assert.throws(()=>storageConfig({SUPABASE_SECRET_KEY:"sb_secret_test"}));
 assert.throws(()=>storageConfig({SUPABASE_URL:config.url,SUPABASE_SECRET_KEY:"sb_secret_"}));
 assert.throws(()=>storageConfig({SUPABASE_URL:config.url,SUPABASE_SERVICE_ROLE_KEY:"sb_publishable_test"}));
});
test("opaque secret goes only in apikey on all Storage requests",async()=>{
 const originalFetch=globalThis.fetch, secret={url:config.url,key:"sb_secret_test"};
 const objects=new Map();let calls=0;
 globalThis.fetch=async (target,options)=>{
  calls++;assert.equal(options.headers.apikey,secret.key);
  assert.equal(options.headers.Authorization,undefined);
  assert.equal(options.redirect,"error");
  if(target.includes("/bucket/"))return Response.json({public:false});
  if(options.method==="POST"){
   objects.set(target.split("/object/")[1],Buffer.from(options.body));
   return Response.json({});
  }
  const value=objects.get(target.split("/object/authenticated/")[1]);return new Response(value??null,{status:value?200:404});
 };
 try{
  const ref=await storeImage(url,campaign,secret),path=parseReference(ref,campaign);
  assert.deepEqual(Buffer.from(await (await getStored(secret,path.original)).arrayBuffer()),bytes);
  assert.equal((await sharp(Buffer.from(await (await getStored(secret,path.thumb)).arrayBuffer())).metadata()).width,320);
  assert.equal(calls,5);
 }finally{globalThis.fetch=originalFetch;}
});
