// Fixed operation names only. Do not log query parameters, credentials or user text.
export async function timedRead<T>(operation:string,query:PromiseLike<T>):Promise<T>{
 const start=Date.now();
 try {
  const result=await query,elapsedMs=Date.now()-start;
  if(elapsedMs>=750||process.env.PERF_LOG==="1")console.info("[perf]",{operation,elapsedMs});
  return result;
 } catch {
  console.warn("[perf] failed",{operation,elapsedMs:Date.now()-start});
  throw new Error("Не удалось получить данные");
 }
}
