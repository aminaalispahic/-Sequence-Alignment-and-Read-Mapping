import { DEFAULT_PARAMS } from './types';
import type { MapParams, PipelineResult } from './types';
import { KmerIndex, encodeSeq, mapRead, revComp } from './mapper';
import { makeRead, randomGenome } from './genReads';
import { runPipeline } from './run';

export { mapRead, revComp, KmerIndex, encodeSeq, makeRead, randomGenome };
export type { PipelineResult, MapParams } from './types';

// Predefined demonstration scenarios. Each generates a real modified read and
// pushes it through the same pipeline; nothing is hard-coded.
export interface Scenario {
  id: string;
  title: string;
  titleBs: string;
  descEn: string;
  descBs: string;
  ref: string;
  read: string;
  readLen: number;
  build: () => { ref: string; read: string; truePos: number; trueStrand: '+' | '-' };
}

const REF_SEED = 2026;
const REF_LEN = 3000;

function baseRef(): string {
  return randomGenome(REF_LEN, REF_SEED);
}

export function buildScenarios(): Scenario[] {
  const ref = baseRef();
  const mk = (
    id: string, title: string, titleBs: string, descEn: string, descBs: string,
    truePos: number, opts: Parameters<typeof makeRead>[3]
  ): Scenario => {
    const r = makeRead(ref, truePos, 60, opts);
    return {
      id, title, titleBs, descEn, descBs,
      ref, read: r.seq, readLen: r.seq.length,
      build: () => {
        const rr = makeRead(ref, truePos, 60, opts);
        return { ref, read: rr.seq, truePos, trueStrand: rr.trueStrand };
      },
    };
  };

  return [
    mk('perfect', 'Perfect Match', 'Perfektno poklapanje',
      'A read cut directly from the reference with no errors. Every seed hits the same diagonal and Smith-Waterman finds a full-length match.',
      'Read je isječen direktno iz referentnog genoma, bez grešaka. Svi seedovi pogadjaju istu dijagonalu, a Smith-Waterman nalazi poravnanje pune dužine.',
      1200, { sub: 0, ins: 0, del: 0, seed: 11 }),
    mk('mismatch', 'Mismatches', 'Zamjene baza',
      'Several nucleotide substitutions. Matches glow green, mismatches red; the score drops but the read still maps.',
      'Nekoliko zamjena nukleotida. Poklapanja svijetle zeleno, zamjene crveno; skor pada, ali read se i dalje mapira.',
      800, { sub: 0.08, seed: 22 }),
    mk('indel', 'Insertion + Deletion', 'Umetanje i brisanje',
      'An insertion and a deletion shift the diagonal. The banded alignment introduces gaps and the CIGAR string records them.',
      'Umetanje i brisanje pomjeraju dijagonalu. Trakovani poravnanje uvodi praznine, a CIGAR string ih bilježi.',
      1600, { sub: 0.02, ins: 0.04, del: 0.04, seed: 33 }),
    mk('unmapped', 'Unmapped read', 'Nemapiran read',
      'Errors push the score below the min-score threshold, so no reliable mapping is reported (status unmapped).',
      'Greške spuštaju skor ispod minimalnog praga, pa se ne javlja pouzdano mapiranje (status unmapped).',
      500, { sub: 0.45, seed: 44 }),
  ];
}

export interface ComparisonRow {
  id: string;
  read: string;
  variation: string;
  status: string;
  score: number;
  pos: number;
  strand: string;
  cigar: string;
  truePos: number;
  trueStrand: string;
  candidates: number;
}

export function runComparison(scenarios: Scenario[], params?: Partial<MapParams>): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  for (const s of scenarios) {
    const { ref, read, truePos, trueStrand } = s.build();
    const r = runPipeline(ref, read, params);
    rows.push({
      id: s.title,
      read,
      variation: s.descEn.split('.')[0],
      status: r.mapResult.status,
      score: r.mapResult.score,
      pos: r.mapResult.pos,
      strand: r.mapResult.strand,
      cigar: r.mapResult.cigar,
      truePos, trueStrand,
      candidates: r.mapResult.candidates,
    });
  }
  return rows;
}
