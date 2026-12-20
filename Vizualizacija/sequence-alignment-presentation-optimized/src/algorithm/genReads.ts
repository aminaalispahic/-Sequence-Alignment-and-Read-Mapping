// Reads are cut from the reference at a known position with simulated errors,
// mirroring sw::gen_data (deletion / substitution / insertion probabilities,
// random strand, truth recorded for accuracy checking).

export interface ReadSpec {
  id: string;
  seq: string;
  truePos: number;
  trueStrand: '+' | '-';
  variation: string;
}

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const B = 'ACGT';

export function randomGenome(len: number, seed = 42): string {
  const rng = mulberry32(seed);
  let s = '';
  for (let i = 0; i < len; i++) s += B[Math.floor(rng() * 4) & 3];
  return s;
}

// Cut a read from ref at truePos with the given error profile (exact gen_data logic).
export function makeRead(
  ref: string, truePos: number, readLen: number,
  opts: { sub?: number; ins?: number; del?: number; strand?: '+' | '-'; seed?: number } = {}
): ReadSpec {
  const { sub: ps = 0, ins: pi = 0, del: pd = 0, strand = '+', seed = 7 } = opts;
  const rng = mulberry32(seed);
  const sub = ref.substr(truePos, readLen);
  let r = '';
  for (const c of sub) {
    if (rng() < pd) continue; // deletion
    let ch = c;
    if (rng() < ps) { let nn; do nn = B[Math.floor(rng() * 4)]; while (nn === c); ch = nn; } // substitution
    r += ch;
    if (rng() < pi) r += B[Math.floor(rng() * 4)]; // insertion
  }
  let finalStrand = strand;
  if (strand === '-') r = revComp(r);
  return { id: `read|pos=${truePos}|strand=${finalStrand}`, seq: r, truePos, trueStrand: finalStrand, variation: describe({ ps, pi, pd }) };
}

function describe({ ps, pi, pd }: { ps: number; pi: number; pd: number }): string {
  const parts: string[] = [];
  if (ps > 0) parts.push('zamjene');
  if (pi > 0) parts.push('umetanja');
  if (pd > 0) parts.push('brisanja');
  return parts.length ? parts.join(' + ') : 'bez grešaka';
}

import { revComp } from './mapper';
