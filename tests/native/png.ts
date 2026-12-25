// Reads the pixels of an 8-bit RGBA PNG, the only kind the icon files are. No package is needed.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

export type Pixels = { width: number; height: number; rgba: Buffer };

function chunks(file: Buffer): { header: Buffer; data: Buffer } {
  let header: Buffer = Buffer.alloc(0);
  const data: Buffer[] = [];
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + file.readUInt32BE(at));
    if (type === 'IHDR') header = body;
    if (type === 'IDAT') data.push(body);
  }
  return { header, data: inflateSync(Buffer.concat(data)) };
}

/** The PNG filter's guess for a byte, from its left, upper and upper left neighbours. */
function predict(filter: number, left: number, up: number, corner: number): number {
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  if (filter !== 4) return 0;
  const guess = left + up - corner;
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
  if (a <= b && a <= c) return left;
  return b <= c ? up : corner;
}

/** Byte i of the picture: the stored byte plus its filter's guess. Each line starts with the filter. */
function restore(data: Buffer, rgba: Buffer, i: number, row: number): number {
  const y = Math.floor(i / row);
  // Outside the picture, a neighbour counts as 0.
  const at = (index: number, inside: boolean) => (inside ? (rgba[index] ?? 0) : 0);
  const left = at(i - 4, i % row >= 4);
  const up = at(i - row, y > 0);
  const corner = at(i - row - 4, y > 0 && i % row >= 4);
  const filter = data[y * (row + 1)] ?? 0;
  return (data[i + y + 1] ?? 0) + predict(filter, left, up, corner);
}

export function readPng(path: string): Pixels {
  const { header, data } = chunks(readFileSync(path));
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  // Depth 8, colour type 6 (RGBA), not interlaced.
  if (header[8] !== 8 || header[9] !== 6 || header[12] !== 0) throw new Error(`Not RGBA: ${path}`);
  const row = width * 4;
  const rgba = Buffer.alloc(row * height);
  for (let i = 0; i < rgba.length; i += 1) rgba[i] = restore(data, rgba, i, row);
  return { width, height, rgba };
}
