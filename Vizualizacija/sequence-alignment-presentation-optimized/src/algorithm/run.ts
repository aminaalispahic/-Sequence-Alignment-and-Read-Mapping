import { DEFAULT_PARAMS } from './types';
import type { MapParams, PipelineResult } from './types';
import { KmerIndex, encodeSeq, mapRead } from './mapper';

export function runPipeline(refStr: string, readStr: string, params?: Partial<MapParams>): PipelineResult {
  const p: MapParams = { ...DEFAULT_PARAMS, ...params, scoring: { ...DEFAULT_PARAMS.scoring, ...(params?.scoring ?? {}) } };
  const ref = encodeSeq(refStr);
  const read = encodeSeq(readStr);
  const index = new KmerIndex(ref, p.k);
  return mapRead(read, ref, p, index);
}

export type { PipelineResult, MapParams } from './types';
