// Prints what a .glb is made of: npx tsx scripts/glbinfo.ts public/models/goblin.glb
import { readFileSync } from 'node:fs';
import { readGlb } from '../src/render/models/glbHeader';

for (const path of process.argv.slice(2)) {
  const buf = readFileSync(path);
  const g = readGlb(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
  const j = g.json;
  const size = (view: number) => j.bufferViews[view].byteLength as number;
  const accSize = (a: number) => {
    const acc = j.accessors[a];
    const comp: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
    const n: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
    return acc.count * comp[acc.componentType] * n[acc.type];
  };
  let img = 0;
  const imgs: string[] = [];
  for (const im of j.images ?? []) {
    img += size(im.bufferView);
    imgs.push(`${im.name ?? '?'} ${im.mimeType} ${(size(im.bufferView) / 1024).toFixed(0)}K`);
  }
  let mesh = 0;
  const attrs: string[] = [];
  let tris = 0;
  for (const m of j.meshes ?? [])
    for (const p of m.primitives) {
      for (const [k, a] of Object.entries(p.attributes as Record<string, number>)) {
        mesh += accSize(a);
        attrs.push(`${k}:${j.accessors[a].componentType}/${(accSize(a) / 1024).toFixed(0)}K`);
      }
      mesh += accSize(p.indices);
      tris += j.accessors[p.indices].count / 3;
    }
  let anim = 0;
  const clips: string[] = [];
  for (const a of j.animations ?? []) {
    const seen = new Set<number>();
    let s = 0;
    for (const sm of a.samplers) for (const k of [sm.input, sm.output]) if (!seen.has(k)) (seen.add(k), (s += accSize(k)));
    anim += s;
    const end = Math.max(...a.samplers.map((sm: { input: number }) => j.accessors[sm.input].max[0]));
    clips.push(`${a.name} ${end.toFixed(2)}s ${a.channels.length}ch ${(s / 1024).toFixed(0)}K`);
  }
  console.log(`${path}: ${(buf.length / 1024).toFixed(0)} KB, ${tris} tris, ${j.accessors[j.meshes[0].primitives[0].attributes.POSITION].count} verts`);
  console.log(`  images ${(img / 1024).toFixed(0)}K: ${imgs.join(', ')}`);
  console.log(`  mesh ${(mesh / 1024).toFixed(0)}K: ${attrs.join(' ')}`);
  console.log(`  anim ${(anim / 1024).toFixed(0)}K: ${clips.join(', ')}`);
  console.log(`  bones ${j.skins?.[0]?.joints.length}: ${j.skins?.[0]?.joints.map((n: number) => j.nodes[n].name).join(' ')}`);
  console.log(`  extras ${JSON.stringify(j.nodes.find((n: { extras?: unknown }) => n.extras)?.extras)}`);
}
