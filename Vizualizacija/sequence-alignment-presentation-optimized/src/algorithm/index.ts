import { useMemo } from 'react';
import { DEFAULT_PARAMS } from './types';
import type { MapParams } from './types';
import { runPipeline } from './run';
import type { PipelineResult } from './types';

export * from './types';
export * from './mapper';
export * from './genReads';
export * from './scenarios';

export function analyze(ref: string, read: string, params?: Partial<MapParams>): PipelineResult {
  return runPipeline(ref, read, { ...DEFAULT_PARAMS, ...params });
}

export function useAnalysis(ref: string, read: string, params?: Partial<MapParams>): PipelineResult {
  return useMemo(() => analyze(ref, read, params), [ref, read, params]);
}
