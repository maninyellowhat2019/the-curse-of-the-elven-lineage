// These URLs contain a record ID and slot, never a storage key or image data.
export function mediaUrl(kind:"items"|"characters"|"world",id:string,slot:number|"cover"=0,variant:"thumb"|"full"="thumb",updated?:Date) {
  return `/api/media/${kind}/${id}/${slot}/${variant}${updated ? "?v="+updated.getTime() : ""}`;
}
export function galleryUrls(id:string,count:number,updated:Date,variant:"thumb"|"full"="thumb") {
  return Array.from({length:Math.max(0,Math.min(6,count))},(_,i)=>mediaUrl("world",id,i,variant,updated));
}

// Both game surfaces use one private thumbnail URL. Access is still checked
// by the media route before it returns bytes or a conditional response.
export function characterThumb(id: string, version: string) {
  return version ? mediaUrl("characters", id, 0, "thumb") + "?v=" + encodeURIComponent(version) : "";
}

export const THUMB_BATCH = 8;
