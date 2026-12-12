import { createHash } from 'node:crypto';
import type { HumanBufferSpan } from '../src/core/human-buffers.ts';

// Sizes of the quantised arrays from author-humans.ts in bytes per
// vertex (per triangle for indices). Do not pack text or unknown fields.
const strides = {
  position: 6,
  normal: 3,
  index: 6,
  joints: 4,
  weights: 4,
  cloth: 1,
  standing: 6,
  standingNormal: 3,
  tags: 3,
  zone: 1,
  surface: 3,
};

/** Keep the human-readable manifest in JavaScript and emit the raw numeric
 * buffers once. This also avoids hundreds of atob conversions at startup. */
export function packHumanBuffers(input: { sha256: string; meshes: Record<string, object> }) {
  const { sha256, ...document } = input;
  if (createHash('sha256').update(JSON.stringify(document)).digest('hex') !== sha256)
    throw new Error('Human mesh manifest checksum mismatch');
  const meshes: Record<string, Record<string, unknown>> = {};
  const spans: HumanBufferSpan[] = [];
  const parts: Buffer[] = [];
  let offset = 0;
  for (const [name, mesh] of Object.entries(input.meshes)) {
    const record: Record<string, unknown> = { ...mesh };
    const vertices = Number(record.vertices),
      triangles = Number(record.triangles);
    if (
      !Number.isSafeInteger(vertices) ||
      vertices < 1 ||
      vertices >= 65536 ||
      !Number.isSafeInteger(triangles) ||
      triangles < 1
    )
      throw new Error(`Bad human mesh counts for ${name}`);
    for (const [field, size] of Object.entries(strides)) {
      const encoded = record[field];
      if (encoded === undefined && field !== 'position' && field !== 'normal' && field !== 'index')
        continue;
      const block = typeof encoded === 'string' ? Buffer.from(encoded, 'base64') : null;
      const count = field === 'index' ? triangles : vertices;
      if (!block || block.byteLength !== size * count || block.toString('base64') !== encoded)
        throw new Error(`Invalid human mesh buffer ${name}.${field}`);
      parts.push(block);
      spans.push([name, field, offset, block.length]);
      delete record[field];
      offset += block.length;
    }
    meshes[name] = record;
  }
  return { meshes, spans, bytes: Buffer.concat(parts, offset) };
}
