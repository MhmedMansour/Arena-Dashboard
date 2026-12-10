import test from "node:test";
import assert from "node:assert/strict";
import { createDxfWorkCopy, parseCarpetDxf, setDxfLayerVisibility } from "../src/utils/carpetDxf";

const sampleDxf = [
  "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "0", "ENDSEC",
  "0", "SECTION", "2", "ENTITIES",
  "0", "LINE", "8", "CARPET-A", "10", "0", "20", "0", "11", "10", "21", "0",
  "0", "CIRCLE", "8", "CARPET-B", "10", "5", "20", "5", "40", "2",
  "0", "ENDSEC", "0", "EOF", "",
].join("\n");

test("ASCII DXF editor parses independent entities and their layers", () => {
  const entities = parseCarpetDxf(sampleDxf);
  assert.equal(entities.length, 2);
  assert.deepEqual(entities.map(entity => [entity.id, entity.type, entity.layer]), [
    ["e-0", "LINE", "CARPET-A"], ["e-1", "CIRCLE", "CARPET-B"],
  ]);
});

test("work-copy export omits hidden/deleted entities without mutating original DXF", async () => {
  const original = sampleDxf;
  const entities = parseCarpetDxf(original);
  const output = await createDxfWorkCopy(original, entities, ["e-0"], []).text();
  assert.equal(original, sampleDxf);
  assert.ok(!output.includes("CARPET-A"));
  assert.ok(output.includes("CARPET-B"));
  const deletedCopy = await createDxfWorkCopy(original, entities, [], ["e-1"]).text();
  assert.ok(deletedCopy.includes("CARPET-A"));
  assert.ok(!deletedCopy.includes("CARPET-B"));
});

test("layer visibility targets only that layer and leaves deleted records untouched", () => {
  const entities = parseCarpetDxf(sampleDxf);
  assert.deepEqual(setDxfLayerVisibility(entities, [], ["e-1"], "CARPET-A", true), ["e-0"]);
  assert.deepEqual(setDxfLayerVisibility(entities, ["e-0", "e-1"], [], "CARPET-A", false), ["e-1"]);
});

test("legacy POLYLINE and its VERTEX records are handled as one selectable work-copy entity", async () => {
  const drawing = [
    "0", "SECTION", "2", "ENTITIES", "0", "POLYLINE", "8", "RUGS", "66", "1", "70", "1",
    "0", "VERTEX", "8", "RUGS", "10", "0", "20", "0",
    "0", "VERTEX", "8", "RUGS", "10", "4", "20", "0",
    "0", "VERTEX", "8", "RUGS", "10", "4", "20", "3",
    "0", "SEQEND", "8", "RUGS", "0", "ENDSEC", "0", "EOF", "",
  ].join("\n");
  const entities = parseCarpetDxf(drawing);
  assert.equal(entities.length, 1);
  assert.equal(entities[0].type, "POLYLINE");
  assert.equal(entities[0].pairs.filter(pair => pair.code === "0" && pair.value === "VERTEX").length, 3);
  const work = await createDxfWorkCopy(drawing, entities, [], ["e-0"]).text();
  assert.ok(!work.includes("VERTEX"));
  assert.ok(work.includes("ENDSEC"));
});

test("DXF parser safely declines a drawing without an ENTITIES section", () => {
  assert.deepEqual(parseCarpetDxf("0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n"), []);
});
