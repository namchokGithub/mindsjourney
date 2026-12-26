import { expect, it } from 'vitest';
import { readPack } from './satellite-pack';

it('cuts every picture out of the pack', async () => {
  const bounds = { south: 1, west: 2, north: 3, east: 4 };
  const index = [
    { level: 'country', bounds, area: bounds, offset: 0, length: 5 },
    { level: 'tile', bounds, area: bounds, offset: 5, length: 3 },
  ];
  const json = new TextEncoder().encode(JSON.stringify(index));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, json.length, true);
  const images = await readPack(new Blob([length, json, 'worldcit']));
  expect(images.map(({ level }) => level)).toEqual(['country', 'tile']);
  expect(await Promise.all(images.map(({ picture }) => picture.text()))).toEqual(['world', 'cit']);
});
