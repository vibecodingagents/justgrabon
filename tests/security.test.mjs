import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const { outputFiles } = await build({
  entryPoints: ["src/lib/uploads.ts"], bundle: true, format: "esm", write: false,
  platform: "neutral",
});
const { coverType, productExtension, safeZip, digest } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));
function zip(name, data = Buffer.from("planner")) {
  const n=Buffer.from(name);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20,4);
  local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(n.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,6);
  central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(n.length,28);
  const start=local.length+n.length+data.length;
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+n.length,12);end.writeUInt32LE(start,16);
  return Buffer.concat([local,n,data,central,n,end]);
}
test("new uploads validate extension, image signature, ZIP paths and unsafe executable types", async () => {
  assert.equal(coverType(Buffer.from("<svg>"),"image/png"),null);
  assert.equal(coverType(Uint8Array.from([137,80,78,71,13,10,26,10]),"image/png"),"png");
  assert.equal(productExtension("planner.pdf",Buffer.from("%PDF-1.7")),"pdf");
  assert.equal(productExtension("planner.pdf",Buffer.from("MZ")) ,null);
  assert.equal(productExtension("notes.txt",Buffer.from("welcome")),"txt");
  assert.equal(productExtension("bad.exe",Buffer.from("MZ")),null);
  assert.equal(safeZip(zip("planner.txt")),true);
  for(const name of ["../planner.txt","/planner.txt","C:planner.txt","bad.EXE","nested.zip","macro.docm"]) assert.equal(safeZip(zip(name)),false,name);
  assert.equal(safeZip(zip("planner.txt").subarray(0,-1)),false);
  const data=Uint8Array.from([97,98,99]);
  assert.equal(await digest(data.buffer),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
