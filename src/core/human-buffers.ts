export type HumanBufferSpan = [mesh: string, attribute: string, offset: number, bytes: number];

/** Collect immutable views into the shared download. Each BufferGeometry
 * still makes its own copy on demand, including unaligned 16-bit streams.
 * Reject incomplete data before publishing any of the mesh records. */
export function humanBufferViews(
  records: Record<string, Record<string, unknown>>,
  spans: readonly HumanBufferSpan[],
  buffer: ArrayBuffer,
) {
  const meshes: typeof records = {};
  for (const [name, mesh] of Object.entries(records)) meshes[name] = { ...mesh };
  let end = 0;
  for (const [name, key, offset, length] of spans) {
    if (
      !Object.hasOwn(meshes, name) ||
      Object.hasOwn(meshes[name], key) ||
      offset !== end ||
      !Number.isSafeInteger(length) ||
      length <= 0 ||
      offset + length > buffer.byteLength
    )
      throw new Error(`Invalid human mesh span ${name}.${key}`);
    meshes[name][key] = new Uint8Array(buffer, offset, length);
    end += length;
  }
  if (end !== buffer.byteLength) throw new Error('Human mesh buffer length mismatch');
  return meshes;
}
