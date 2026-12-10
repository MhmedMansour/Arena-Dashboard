export type DxfPair = { code: string; value: string; raw: string };
export type DxfEntity = { id: string; type: string; layer: string; pairs: DxfPair[] };

function readPairs(text: string): DxfPair[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const pairs: DxfPair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    pairs.push({ code: lines[i].trim(), value: lines[i + 1].trim(), raw: `${lines[i]}\n${lines[i + 1]}\n` });
  }
  return pairs;
}

/** Parse basic ASCII DXF entity records from ENTITIES, leaving the input bytes/text untouched. */
export function parseCarpetDxf(text: string): DxfEntity[] {
  const pairs = readPairs(text);
  let start = -1;
  let end = -1;
  for (let i = 0; i < pairs.length - 1; i++) {
    if (pairs[i].code === "0" && pairs[i].value === "SECTION" && pairs[i + 1].code === "2" && pairs[i + 1].value === "ENTITIES") {
      start = i + 2;
      break;
    }
  }
  if (start < 0) return [];
  for (let i = start; i < pairs.length; i++) {
    if (pairs[i].code === "0" && pairs[i].value === "ENDSEC") { end = i; break; }
  }
  if (end < 0) end = pairs.length;
  const records: DxfEntity[] = [];
  let record: DxfPair[] = [];
  const flush = () => {
    if (!record.length) return;
    records.push({ id: "", type: record[0].value, layer: record.find(pair => pair.code === "8")?.value || "0", pairs: record });
    record = [];
  };
  for (const pair of pairs.slice(start, end)) {
    if (pair.code === "0") flush();
    record.push(pair);
  }
  flush();
  const entities: DxfEntity[] = [];
  for (let i = 0; i < records.length; i++) {
    const current = records[i];
    if (current.type === "POLYLINE") {
      const grouped = [...current.pairs];
      while (records[i + 1]?.type === "VERTEX") grouped.push(...records[++i].pairs);
      if (records[i + 1]?.type === "SEQEND") grouped.push(...records[++i].pairs);
      entities.push({ ...current, pairs: grouped });
    } else if (current.type !== "VERTEX" && current.type !== "SEQEND") {
      entities.push(current);
    }
  }
  return entities.map((entity, index) => ({ ...entity, id: `e-${index}` }));
}

/** Create a modified operational copy. Hidden/deleted records are omitted; original input is never mutated. */
export function setDxfLayerVisibility(entities: DxfEntity[], hiddenIds: string[], deletedIds: string[], layer: string, hide: boolean): string[] {
  const ids = entities.filter(entity => entity.layer === layer && !deletedIds.includes(entity.id)).map(entity => entity.id);
  return hide ? Array.from(new Set([...hiddenIds, ...ids])) : hiddenIds.filter(id => !ids.includes(id));
}

export function createDxfWorkCopy(text: string, entities: DxfEntity[], hiddenIds: string[], deletedIds: string[]): Blob {
  const excluded = new Set([...hiddenIds, ...deletedIds]);
  const kept = entities.filter(entity => !excluded.has(entity.id));
  const pairs = readPairs(text);
  let start = -1;
  let end = -1;
  for (let i = 0; i < pairs.length - 1; i++) {
    if (pairs[i].code === "0" && pairs[i].value === "SECTION" && pairs[i + 1].code === "2" && pairs[i + 1].value === "ENTITIES") { start = i + 2; break; }
  }
  if (start < 0) return new Blob([text], { type: "application/dxf" });
  for (let i = start; i < pairs.length; i++) {
    if (pairs[i].code === "0" && pairs[i].value === "ENDSEC") { end = i; break; }
  }
  if (end < 0) return new Blob([text], { type: "application/dxf" });
  const before = pairs.slice(0, start).map(pair => pair.raw).join("");
  const endSection = pairs[end].raw;
  const after = pairs.slice(end + 1).map(pair => pair.raw).join("");
  return new Blob([before, kept.map(entity => entity.pairs.map(pair => pair.raw).join("")).join(""), endSection, after], { type: "application/dxf" });
}
