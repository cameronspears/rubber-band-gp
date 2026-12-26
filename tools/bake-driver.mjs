// Run node tools/bake-driver.mjs after regenerating seated.js or poses.js.
// The model tools and file:// launches keep using those original scripts.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { deepStrictEqual } from 'node:assert';

const lib = name => new URL('../lib/' + name, import.meta.url);
const read = name => readFileSync(lib(name + '.js'), 'utf8');
const models = Function(read('seated') + read('poses') + '\nreturn { seatedScan, fittedHand };')();
const blocks = [];
let offset = 0;
const header = JSON.stringify(models, (_, value) => {
  if (typeof value !== 'string') return value;
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value) throw Error('Expected model bytes');
  let block = bytes, stride = 0, size = gzipSync(bytes).length;
  // Adjacent vertices often have nearly equal coordinates. Separate the
  // two bytes of each difference so long runs of high bytes compress well.
  if (bytes.length % 2 === 0) {
    const words = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    for (const step of [1, 2, 3]) {
      const out = Buffer.alloc(bytes.length);
      for (let i = 0; i < words.length; i++) {
        const delta = words[i] - (words[i - step] || 0);
        out[i] = delta;
        out[i + words.length] = delta >>> 8;
      }
      const length = gzipSync(out).length;
      if (length < size) { size = length; block = out; stride = step; }
    }
  }
  blocks.push(block);
  offset += block.length;
  return { start: offset - block.length, end: offset, stride };
});
const packed = gzipSync(Buffer.concat([Buffer.from(header + '\n'), ...blocks]), { level: 9 });
const unpack = Function(read('driver') + '\nreturn unpackDriver;')();
const restored = unpack(new Uint8Array(gunzipSync(packed)));
const original = JSON.stringify(restored, (_, v) => v instanceof Uint8Array ? Buffer.from(v).toString('base64') : v);
deepStrictEqual(JSON.parse(original), models);
writeFileSync(lib('driver.bin'), packed);
console.log('Verified both models byte for byte.', packed.length, 'bytes');
