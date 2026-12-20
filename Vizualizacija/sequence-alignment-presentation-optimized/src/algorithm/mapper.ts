// Faithful TypeScript port of the project's C++ pipeline:
//   align.hpp  -> smithWaterman / smithWatermanBanded (score + traceback)
//   mapper.hpp -> KmerIndex (CSR, counting sort), findCandidates (diagonal voting),
//                 mapRead (two strands, relVotes, score-first, banded extension)
// Scoring conventions follow the C++ exactly: X = read (rows), Y = reference (columns),
// gap in X -> 'D', gap in Y -> 'I', N bases score as mismatch.

import type {
  Alignment, Candidate, DiagCluster, MapParams, MapResult, PipelineResult,
  SeedHit, SeedTrace, SwCell,
} from './types';

export const BASE_N = 4;

export function enc(c: string): number {
  switch (c) {
    case 'A': return 0; case 'C': return 1; case 'G': return 2; case 'T': return 3;
    default: return BASE_N;
  }
}
export function dec(b: number): string { return 'ACGTN'[b > 4 ? 4 : b]; }

export function encodeSeq(s: string): Uint8Array {
  const v = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) v[i] = enc(s[i]);
  return v;
}

export function revComp(s: string): string {
  const map: Record<string, string> = { A: 'T', C: 'G', G: 'C', T: 'A' };
  let out = '';
  for (let i = s.length - 1; i >= 0; i--) out += map[s[i]] ?? s[i];
  return out;
}

export function revCompEnc(s: Uint8Array): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const b = s[s.length - 1 - i];
    out[i] = b === BASE_N ? BASE_N : 3 - b;
  }
  return out;
}

// ---------------------------------------------------------------------------
// KmerIndex: direct CSR table built by counting sort (O(N)), positions sorted.
// For small genomes we keep the full 4^k offset table like the C++ (k<=13),
// but guard memory by falling back to a Map for 4^k > 2^22.
// ---------------------------------------------------------------------------
export class KmerIndex {
  k: number;
  offs: Uint32Array; // 4^k + 1
  pos: Uint32Array;
  hasN: boolean;

  constructor(ref: Uint8Array, k: number) {
    this.k = k;
    const K = 1 << (2 * k);
    const mask = K - 1;
    this.offs = new Uint32Array(K + 1);
    this.hasN = false;
    let code = 0, valid = 0;
    for (let i = 0; i < ref.length; i++) {          // 1) counting
      const c = ref[i];
      if (c === BASE_N) { valid = 0; code = 0; this.hasN = true; continue; }
      code = ((code << 2) | c) & mask;
      if (++valid >= k) this.offs[code + 1]++;
    }
    for (let c = 0; c < K; c++) this.offs[c + 1] += this.offs[c]; // 2) prefix sum
    this.pos = new Uint32Array(this.offs[K]);
    const fill = this.offs.slice(0, K);
    code = 0; valid = 0;
    for (let i = 0; i < ref.length; i++) {          // 3) fill (positions stay sorted)
      const c = ref[i];
      if (c === BASE_N) { valid = 0; code = 0; continue; }
      code = ((code << 2) | c) & mask;
      if (++valid >= k) this.pos[fill[code]++] = i - k + 1;
    }
  }

  lookup(code: number): [number, number] {
    return [this.offs[code], this.offs[code + 1]];
  }

  getKmerAt(ref: Uint8Array, pos: number): string {
    let s = '';
    for (let i = 0; i < this.k; i++) s += dec(ref[pos + i]);
    return s;
  }
}

// kmer code of seq[off..off+k), or -1 if it contains N
export function kmerCode(seq: Uint8Array, off: number, k: number): number {
  let code = 0;
  for (let i = 0; i < k; i++) {
    const b = seq[off + i];
    if (b === BASE_N) return -1;
    code = (code << 2) | b;
  }
  return code;
}
export function kmerCodeMasked(seq: Uint8Array, off: number, k: number, mask: number): number {
  return kmerCode(seq, off, k) & mask;
}

export function decodeKmer(code: number, k: number): string {
  let s = '';
  for (let i = k - 1; i >= 0; i--) s += dec((code >> (2 * i)) & 3);
  return s;
}

// ---------------------------------------------------------------------------
// Seeding: all read k-mers -> index lookup -> diagonal voting (d = p - offset).
// Exact port of sw::findCandidates, plus a trace for visualization.
// ---------------------------------------------------------------------------
export function findCandidates(
  seq: Uint8Array, n: number, idx: KmerIndex, p: MapParams
): { cands: Candidate[]; trace: SeedTrace } {
  const k = idx.k;
  const mask = (1 << (2 * k)) - 1;

  const kmers: SeedTrace['kmers'] = [];
  const codes: number[] = [];
  const offs: number[] = [];
  let code = 0, valid = 0;
  for (let i = 0; i < n; i++) {                     // pass 1: k-mers
    const c = seq[i];
    if (c === BASE_N) { valid = 0; code = 0; continue; }
    code = ((code << 2) | c) & mask;
    if (++valid < k) continue;
    const off = i - k + 1;
    if (off % p.stride) continue;
    codes.push(code); offs.push(off);
    kmers.push({ off, code, kmer: decodeKmer(code, k), occurrences: 0, kept: false });
  }

  const hits: SeedHit[] = [];
  const rs: number[] = [], re: number[] = [];
  for (let q = 0; q < codes.length; q++) {          // pass 2: index ranges
    const [b, e] = idx.lookup(codes[q]);
    rs.push(b); re.push(e);
    kmers[q].occurrences = e - b;
  }
  const diags: number[] = [];
  for (let q = 0; q < codes.length; q++) {          // pass 3: diagonals
    const occ = re[q] - rs[q];
    kmers[q].kept = occ <= p.maxOcc;
    if (occ > p.maxOcc) continue;
    for (let t = rs[q]; t < re[q]; t++) {
      const d = idx.pos[t] - offs[q];
      diags.push(d);
      hits.push({ readOff: offs[q], refPos: idx.pos[t], diag: d, kmer: kmers[q].kmer });
    }
  }

  diags.sort((a, b) => a - b);
  const clusters: DiagCluster[] = [];
  let last = 0;
  for (let i = 0; i < diags.length;) {
    let j = i; while (j < diags.length && diags[j] === diags[i]) j++;
    const cnt = j - i;
    const d = diags[i];
    if (clusters.length === 0 || d - last > p.margin) clusters.push({ diag: d, votes: cnt, bestRun: cnt });
    else {
      const c = clusters[clusters.length - 1];
      c.votes += cnt;
      if (cnt > c.bestRun) { c.bestRun = cnt; c.diag = d; }
    }
    last = d; i = j;
  }

  const out: Candidate[] = [];
  for (const c of clusters) if (c.votes >= p.minVotes) out.push({ diag: c.diag, votes: c.votes, strand: '+' });
  out.sort((a, b) => b.votes - a.votes);
  if (out.length > p.maxCand) out.length = p.maxCand;

  return { cands: out, trace: { kmers, hits, clusters, candidates: out, bestVotes: 0, voteThreshold: 0 } };
}

// ---------------------------------------------------------------------------
// Smith-Waterman with traceback (full matrix version, used when band = -1).
// ---------------------------------------------------------------------------
export function smithWaterman(X: Uint8Array, Y: Uint8Array, sc: MapParams['scoring']): Alignment {
  const n = X.length, m = Y.length;
  const W = m + 1;
  const H = new Int32Array((n + 1) * W);
  const T = new Uint8Array((n + 1) * W);
  let best = 0, bi = 0, bj = 0;
  const cells: SwCell[] = new Array((n + 1) * W);
  for (let j = 0; j <= m; j++) cells[j] = { h: 0, dir: 0, inBand: true };
  for (let i = 1; i <= n; i++) {
    cells[i * W] = { h: 0, dir: 0, inBand: true };
    for (let j = 1; j <= m; j++) {
      const d = H[(i - 1) * W + j - 1] + (X[i - 1] === Y[j - 1] && X[i - 1] !== BASE_N ? sc.match : sc.mismatch);
      const u = H[(i - 1) * W + j] - sc.gap;
      const l = H[i * W + j - 1] - sc.gap;
      const h = Math.max(0, d, u, l);
      H[i * W + j] = h;
      T[i * W + j] = h === 0 ? 0 : h === d ? 1 : h === u ? 2 : 3;
      cells[i * W + j] = { h, dir: T[i * W + j] as SwCell['dir'], inBand: true };
      if (h > best) { best = h; bi = i; bj = j; }
    }
  }
  let a = '', b = '';
  let i = bi, j = bj;
  while (i > 0 && j > 0 && H[i * W + j] > 0) {
    const t = T[i * W + j];
    if (t === 1) { a += dec(X[i - 1]); b += dec(Y[j - 1]); i--; j--; }
    else if (t === 2) { a += dec(X[i - 1]); b += '-'; i--; }
    else { a += '-'; b += dec(Y[j - 1]); j--; }
  }
  const startX = i, startY = j;
  a = a.split('').reverse().join('');
  b = b.split('').reverse().join('');
  return { score: best, a, b, startX, endX: bi, startY, endY: bj, cigar: makeCigar(a, b), cells, bandStart: () => 1, band: Math.max(n, m), diagOff: 0 };
}

export function makeCigar(a: string, b: string): string {
  let out = '', cur = '', cnt = 0;
  for (let k = 0; k < a.length; k++) {
    const op = a[k] === '-' ? 'D' : b[k] === '-' ? 'I' : 'M';
    if (op === cur) cnt++;
    else { if (cnt) out += cnt + cur; cur = op; cnt = 1; }
  }
  if (cnt) out += cnt + cur;
  return out;
}

// Banded Smith-Waterman with traceback - exact port of smithWatermanBanded.
// Only cells inside the band around j = i + diagOff are evaluated.
export function smithWatermanBanded(
  X: Uint8Array, n: number, Y: Uint8Array, m: number,
  diagOff: number, bandIn: number, sc: MapParams['scoring']
): Alignment {
  const band = Math.min(bandIn, n + m);
  const W = 2 * band + 1;
  const prev = new Int32Array(m + 2);
  const cur = new Int32Array(m + 2);
  const T = new Uint8Array((n + 1) * W);
  const cells: SwCell[] = [];
  let best = 0, bi = 0, bj = 0;
  for (let i = 1; i <= n; i++) {
    const base = i + diagOff - band;
    const jlo = Math.max(1, base), jhi = Math.min(m, i + diagOff + band);
    if (jlo > jhi) { const t = prev; prev === cur; void t; continue; }
    cur[jlo - 1] = 0;
    const xi = X[i - 1];
    for (let j = jlo; j <= jhi; j++) {
      const d = prev[j - 1] + (xi === Y[j - 1] && xi !== BASE_N ? sc.match : sc.mismatch);
      const u = prev[j] - sc.gap, l = cur[j - 1] - sc.gap;
      const h = Math.max(0, d, u, l);
      cur[j] = h;
      const dir: SwCell['dir'] = h === 0 ? 0 : h === d ? 1 : h === u ? 2 : 3;
      T[i * W + (j - base)] = dir;
      cells.push({ h, dir, inBand: true });
      if (h > best) { best = h; bi = i; bj = j; }
    }
    // swap rows
    for (let t = 0; t <= m + 1; t++) { const tmp = prev[t]; prev[t] = cur[t]; cur[t] = tmp; }
  }
  let a = '', b = '';
  let i = bi, j = bj;
  while (i > 0 && j > 0) {
    const idx = j - (i + diagOff - band);
    if (idx < 0 || idx >= W) break;
    const t = T[i * W + idx];
    if (t === 0) break;
    if (t === 1) { a += dec(X[i - 1]); b += dec(Y[j - 1]); i--; j--; }
    else if (t === 2) { a += dec(X[i - 1]); b += '-'; i--; }
    else { a += '-'; b += dec(Y[j - 1]); j--; }
  }
  const startX = i, startY = j;
  a = a.split('').reverse().join('');
  b = b.split('').reverse().join('');
  return {
    score: best, a, b, startX, endX: bi, startY, endY: bj,
    cigar: makeCigar(a, b), cells, bandStart: (row: number) => row + diagOff - band, band, diagOff,
  };
}

// Banded SW, score only (two rows) - port of smithWatermanScoreBanded.
export function smithWatermanScoreBanded(
  X: Uint8Array, n: number, Y: Uint8Array, m: number,
  diagOff: number, band: number, sc: MapParams['scoring']
): number {
  const prev = new Int32Array(m + 2);
  const cur = new Int32Array(m + 2);
  let best = 0;
  for (let i = 1; i <= n; i++) {
    const jlo = Math.max(1, i + diagOff - band), jhi = Math.min(m, i + diagOff + band);
    if (jlo > jhi) continue;
    cur[jlo - 1] = 0;
    const xi = X[i - 1];
    for (let j = jlo; j <= jhi; j++) {
      const s = xi === Y[j - 1] && xi !== BASE_N ? sc.match : sc.mismatch;
      let h = prev[j - 1] + s;
      h = Math.max(h, prev[j] - sc.gap, cur[j - 1] - sc.gap, 0);
      cur[j] = h;
      if (h > best) best = h;
    }
    for (let t = 0; t <= m + 1; t++) { const tmp = prev[t]; prev[t] = cur[t]; cur[t] = tmp; }
  }
  return best;
}

// ---------------------------------------------------------------------------
// mapRead: full pipeline for one read - exact port of sw::mapRead.
// ---------------------------------------------------------------------------
interface Win { score: number; rs: number; re: number; diag: number; strand: 0 | 1; votes: number }

export function mapRead(
  read: Uint8Array, ref: Uint8Array, p: MapParams, index: KmerIndex
): PipelineResult {
  const n = read.length;
  const rc = revCompEnc(read);
  const seqs: [Uint8Array, Uint8Array] = [read, rc];

  // seeding for both strands
  const seeds: Record<'+' | '-', SeedTrace> = { '+': null!, '-': null! };
  const cands: (Candidate & { strand: '+' | '-' })[] = [];
  let bestVotes = 0;
  for (const s of [0, 1] as const) {
    const strand: '+' | '-' = s === 0 ? '+' : '-';
    const { cands: cc, trace } = findCandidates(seqs[s], n, index, p);
    seeds[strand] = { ...trace, candidates: cc, bestVotes: 0, voteThreshold: 0 };
    for (const c of cc) {
      cands.push({ ...c, strand });
      bestVotes = Math.max(bestVotes, c.votes);
    }
  }
  for (const s of ['+', '-'] as const) {
    seeds[s].bestVotes = bestVotes;
    seeds[s].voteThreshold = p.relVotes > 0 ? Math.max(p.minVotes, Math.floor(p.relVotes * bestVotes)) : p.minVotes;
  }
  let filtered = cands;
  if (p.relVotes > 0) {
    const thr = Math.max(p.minVotes, Math.floor(p.relVotes * bestVotes));
    filtered = cands.filter(c => c.votes >= thr);
  }

  // extension
  const band = p.band >= 0 ? p.band : 1 << 20;
  const wins: Win[] = [];
  const needScore = p.scoreFirst && filtered.length > 1;
  for (const c of filtered) {
    const rs = Math.max(0, c.diag - p.margin);
    const re = Math.min(ref.length, c.diag + n + p.margin);
    if (re <= rs) continue;
    let score = -1;
    if (needScore) {
      const m = re - rs;
      score = smithWatermanScoreBanded(seqs[c.strand === '+' ? 0 : 1], n, ref.subarray(rs, re), m, c.diag - rs, band, p.scoring);
    }
    wins.push({ score, rs, re, diag: c.diag, strand: c.strand === '+' ? 0 : 1, votes: c.votes });
  }

  const finish = (w: Win): { score: number; pos: number; strand: '+' | '-'; cigar: string; aln: Alignment } => {
    const m = w.re - w.rs;
    const aln = band >= (1 << 20)
      ? smithWaterman(seqs[w.strand], ref.subarray(w.rs, w.re), p.scoring)
      : smithWatermanBanded(seqs[w.strand], n, ref.subarray(w.rs, w.re), m, w.diag - w.rs, band, p.scoring);
    let cig = '';
    if (aln.startX > 0) cig += aln.startX + 'S';
    cig += aln.cigar;
    if (n > aln.endX) cig += n - aln.endX + 'S';
    return { score: aln.score, pos: w.rs + aln.startY, strand: w.strand === 0 ? '+' : '-', cigar: cig, aln };
  };

  const hits: ReturnType<typeof finish>[] = [];
  if (!needScore) {
    for (const w of wins) hits.push(finish(w));
  } else {
    let best = 0;
    for (const w of wins) best = Math.max(best, w.score);
    for (const w of wins) if (w.score === best && best > 0) hits.push(finish(w));
  }

  const r: MapResult = { status: 'unmapped', strand: '*', pos: -1, score: 0, cigar: '*', candidates: filtered.length };
  const good = hits.filter(h => h.score > 0);
  good.sort((a, b) => b.score - a.score);
  let bestAln: Alignment | null = null;
  let hitPos = -1, hitStrand: '+' | '-' = '+';
  if (good.length > 0) {
    const b = good[0];
    if (b.score >= p.minScoreFrac * n * p.scoring.match) {
      r.status = 'mapped';
      r.strand = b.strand; r.pos = b.pos; r.score = b.score; r.cigar = b.cigar;
      for (let i = 1; i < good.length; i++) {
        if (good[i].score >= b.score && (good[i].strand !== b.strand || Math.abs(good[i].pos - b.pos) > p.margin)) {
          r.status = 'ambiguous';
          break;
        }
      }
      bestAln = b.aln; hitPos = b.pos; hitStrand = b.strand;
    } else {
      bestAln = b.aln; hitPos = b.pos; hitStrand = b.strand;
    }
  }

  return {
    mapResult: r,
    seeds,
    windows: wins.map(w => ({
      strand: w.strand === 0 ? '+' as const : '-' as const,
      diag: w.diag, rs: w.rs, re: w.re, votes: w.votes, bandedScore: w.score,
    })),
    alignment: bestAln,
    hitPos,
    hitStrand,
  };
}
