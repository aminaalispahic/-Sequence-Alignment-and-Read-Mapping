// Mirrors sw::Scoring / sw::MapParams / sw::MapResult from the C++ implementation
// (02_Sekvencijalne_optimizacije/Optimizacije/{align.hpp,mapper.hpp}).

export interface Scoring {
  match: number;   // +3
  mismatch: number; // -3
  gap: number;     // 2 (linear, cost subtracted)
}

export interface MapParams {
  k: number;          // k-mer length (1..13)
  margin: number;     // candidate window margin / diagonal clustering tolerance
  minVotes: number;   // min seed votes for a candidate
  maxOcc: number;     // skip k-mers with more occurrences
  maxCand: number;    // max candidates per strand
  stride: number;     // seed spacing inside the read
  minScoreFrac: number; // min score as fraction of best possible
  relVotes: number;   // relative vote threshold (0 = off)
  scoreFirst: boolean;
  band: number;       // banded SW half-width (-1 = full)
  scoring: Scoring;
}

export const DEFAULT_PARAMS: MapParams = {
  k: 12,
  margin: 20,
  minVotes: 2,
  maxOcc: 500,
  maxCand: 5,
  stride: 1,
  minScoreFrac: 0.5,
  relVotes: 0.5,
  scoreFirst: true,
  band: 12,
  scoring: { match: 3, mismatch: -3, gap: 2 },
};

export type MapStatus = 'mapped' | 'ambiguous' | 'unmapped';

export interface MapResult {
  status: MapStatus;
  strand: '+' | '-' | '*';
  pos: number;        // 0-indexed reference position (-1 if unmapped)
  score: number;
  cigar: string;      // "*" when unmapped
  candidates: number;
}

export interface SwCell {
  h: number;
  dir: 0 | 1 | 2 | 3; // STOP / DIAG / UP / LEFT
  inBand: boolean;
}

export interface Alignment {
  score: number;
  a: string; // aligned read  ('-' = gap)
  b: string; // aligned ref    ('-' = gap)
  startX: number; endX: number; // [start, end) on the read
  startY: number; endY: number; // [start, end) on the reference window
  cigar: string; // interior CIGAR, no soft clips
  cells: SwCell[]; // row-major (n+1) x (m+1) snapshot for visualization
  bandStart: (i: number) => number;
  band: number;
  diagOff: number;
}

export interface SeedHit {
  readOff: number;   // offset of k-mer in the read
  refPos: number;    // start position of that k-mer in the reference
  diag: number;      // refPos - readOff
  kmer: string;
}

export interface DiagCluster {
  diag: number;
  votes: number;
  bestRun: number;
}

export interface Candidate {
  diag: number;
  votes: number;
  strand: '+' | '-';
}

export interface SeedTrace {
  kmers: { off: number; code: number; kmer: string; occurrences: number; kept: boolean }[];
  hits: SeedHit[];
  clusters: DiagCluster[];   // per strand, in generation order
  candidates: Candidate[];
  bestVotes: number;
  voteThreshold: number;     // after relVotes filtering
}

export interface PipelineResult {
  mapResult: MapResult;
  seeds: Record<'+' | '-', SeedTrace>;
  windows: {
    strand: '+' | '-';
    diag: number;
    rs: number;
    re: number;
    votes: number;
    bandedScore: number; // -1 when not computed (single candidate path)
  }[];
  alignment: Alignment | null; // traceback of the best hit
  hitPos: number;  // reference start of the best alignment
  hitStrand: '+' | '-';
}
