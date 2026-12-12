import { createHash } from 'node:crypto';
import { it, expect } from 'vitest';
import kit from '../src/rendering/human-kit.json' with { type: 'json' };
import { humanBufferViews } from '../src/core/human-buffers.ts';
import { packHumanBuffers } from '../scripts/pack-human-buffers.ts';

it('round-trips every baked character attribute while retaining readable mesh metadata', () => {
  const { meshes, spans, bytes } = packHumanBuffers(kit);
  const raw = Uint8Array.from(bytes).buffer;
  const loaded = humanBufferViews(meshes, spans, raw);
  expect(Object.keys(loaded)).toEqual(Object.keys(kit.meshes));
  let total = 0;
  for (const [name, mesh] of Object.entries(kit.meshes)) {
    expect(loaded[name].vertices).toBe(mesh.vertices);
    expect(loaded[name].triangles).toBe(mesh.triangles);
    for (const [key, expected] of Object.entries(mesh)) {
      const value = loaded[name][key];
      if (value instanceof Uint8Array) {
        expect(value.buffer).toBe(raw);
        expect(Buffer.from(value).toString('base64')).toBe(expected);
        expect(meshes[name][key]).toBeUndefined();
        total += value.byteLength;
      } else expect(value).toEqual(expected);
    }
  }
  expect(total).toBe(bytes.length);
  expect(total).toBeGreaterThan(100000);
  expect(total + JSON.stringify({ meshes, spans }).length).toBeLessThan(
    JSON.stringify(kit.meshes).length * 0.81,
  );
  expect(() => humanBufferViews(meshes, spans, raw.slice(0, -1))).toThrow(
    'Invalid human mesh span',
  );
  expect(() => humanBufferViews(meshes, spans, new ArrayBuffer(raw.byteLength + 1))).toThrow(
    'length mismatch',
  );
});

it('rejects bad checksums, malformed attributes, overlapping spans and missing geometry', () => {
  const sign = (value: object) => ({
    meshes: { subject: value },
    sha256: createHash('sha256')
      .update(JSON.stringify({ meshes: { subject: value } }))
      .digest('hex'),
  });
  const testMesh = {
    vertices: 3,
    triangles: 1,
    position: Buffer.alloc(18).toString('base64'),
    normal: Buffer.alloc(9).toString('base64'),
    index: Buffer.alloc(6).toString('base64'),
    label: 'Unpacked text',
  };
  expect(() => packHumanBuffers({ ...sign(testMesh), sha256: 'bad' })).toThrow('checksum mismatch');
  for (const data of [
    { position: 'AAAA' },
    { index: undefined },
    { normal: 'invalid' },
    { normal: testMesh.normal + ' ' },
  ])
    expect(() => packHumanBuffers(sign({ ...testMesh, ...data }))).toThrow(
      'Invalid human mesh buffer',
    );
  const { meshes, spans, bytes } = packHumanBuffers(sign(testMesh));
  expect(meshes.subject.label).toBe('Unpacked text');
  expect(() =>
    humanBufferViews(meshes, [spans[0], ...spans], Uint8Array.from(bytes).buffer),
  ).toThrow('span');
});
