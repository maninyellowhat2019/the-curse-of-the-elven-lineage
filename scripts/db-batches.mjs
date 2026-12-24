/** Limit both row count and encoded size. A single large row is indivisible. */
export function* jsonBatches(records, size = 100, maxBytes = 8 * 1024 * 1024) {
  let batch = [], bytes = 2;
  for (const record of records) {
    const json = JSON.stringify(record);
    const length = Buffer.byteLength(json) + 1;
    if (batch.length && (batch.length >= size || bytes + length > maxBytes)) {
      yield {text:"[" + batch.join(",") + "]", count:batch.length};
      batch = [];
      bytes = 2;
    }
    batch.push(json);
    bytes += length;
  }
  if (batch.length) yield {text:"[" + batch.join(",") + "]", count:batch.length};
}
