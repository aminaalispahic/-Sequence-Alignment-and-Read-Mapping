import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Alignment, MapParams } from '../algorithm/types';

interface Props {
  alignment: Alignment;
  readSeq: string;
  windowSeq: string;   // reference window string
  params: MapParams;
  autoPlay?: boolean;
  fillSpeed?: number;  // cells per tick
}

// Smith-Waterman DP matrix filled cell-by-cell, with the band highlighted,
// live best score and the final traceback path.
export function SwMatrix({ alignment, readSeq, windowSeq, params, autoPlay = true, fillSpeed = 6 }: Props) {
  const [filled, setFilled] = useState(0);
  const [showTrace, setShowTrace] = useState(false);
  const [paused, setPaused] = useState(!autoPlay);
  const timerRef = useRef<number | null>(null);

  const n = readSeq.length;
  const m = windowSeq.length;
  const W = m + 1;

  const traceSet = useMemo(() => {
    // recompute the traceback path from the alignment strings
    const set = new Set<number>();
    if (!showTrace) return set;
    let i = alignment.endX, j = alignment.endY;
    let ai = alignment.a.length - 1, bi = alignment.b.length - 1;
    while (i > alignment.startX || j > alignment.startY) {
      set.add(i * W + j);
      const x = alignment.a[ai], y = alignment.b[bi];
      if (x !== '-' && y !== '-') { i--; j--; }
      else if (x === '-') { j--; }
      else { i--; }
      ai--; bi--;
    }
    set.add(alignment.startX * W + alignment.startY);
    return set;
  }, [alignment, showTrace, W]);

  const totalCells = (n + 1) * (m + 1);

  useEffect(() => {
    if (paused) return;
    timerRef.current = window.setInterval(() => {
      setFilled(f => {
        const next = f + fillSpeed;
        if (next >= totalCells) {
          setShowTrace(true);
          setPaused(true);
          return totalCells;
        }
        return next;
      });
    }, 30);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [paused, fillSpeed, totalCells]);

  const inBand = (i: number, j: number) => {
    if (params.band < 0) return true;
    const base = i + alignment.diagOff - alignment.band;
    return j >= Math.max(1, base) - 1 && j <= Math.min(m, i + alignment.diagOff + alignment.band) + 1;
  };

  const bestSoFar = useMemo(() => {
    let best = 0;
    const limit = Math.min(filled, totalCells);
    for (let k = 0; k < limit; k++) {
      const c = alignment.cells[k];
      if (c && c.h > best) best = c.h;
    }
    return best;
  }, [filled, alignment, totalCells]);

  const cellSize = Math.max(7, Math.min(20, Math.floor(560 / (m + 2))));

  return (
    <div className="select-none">
      <div className="flex flex-wrap items-center gap-3 mb-3 text-xs text-slate-300">
        <span>match: <b className="text-emerald-400">+{params.scoring.match}</b></span>
        <span>mismatch: <b className="text-red-400">{params.scoring.mismatch}</b></span>
        <span>gap: <b className="text-amber-400">−{params.scoring.gap}</b></span>
        <span>band: <b className="text-cyan-300">{params.band < 0 ? 'puna matrica' : `±${params.band}`}</b></span>
        <span className="ml-auto">najbolji do sada: <b className="text-cyan-300">{bestSoFar}</b></span>
        <button
          onClick={() => setPaused(p => !p)}
          className="px-3 py-1 rounded bg-cyan-600/20 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-600/40"
        >
          {paused && filled < totalCells ? 'Nastavi' : 'Pauza'}
        </button>
        <button
          onClick={() => { setFilled(0); setShowTrace(false); setPaused(false); }}
          className="px-3 py-1 rounded bg-slate-700/40 border border-slate-600 text-slate-300 hover:bg-slate-600/40"
        >
          Ponovi
        </button>
      </div>
      <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-950/60 p-3 max-h-[420px]">
        <div className="inline-grid" style={{ gridTemplateColumns: `repeat(${m + 1}, ${cellSize}px)` }}>
          {/* header row: reference bases */}
          <div />
          {windowSeq.split('').map((c, j) => (
            <div key={`h${j}`} className="text-center text-[9px] text-slate-500 font-mono" style={{ height: cellSize }}>
              {c}
            </div>
          ))}
          {[...Array(n + 1).keys()].map(i => (
            <FragmentRow key={i} i={i} m={m} filled={filled} alignment={alignment} inBand={inBand}
              showTrace={showTrace} traceSet={traceSet} readBase={i === 0 ? '' : readSeq[i - 1]} cellSize={cellSize} />
          ))}
        </div>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Ćelija H[i][j] = max(0, H[i−1][j−1] + s, H[i−1][j] − gap, H[i][j−1] − gap).
        Traka od ±{params.band} ćelija oko očekivane dijagonale smanjuje broj izračunatih ćelija
        sa {(n + 1) * (m + 1)} na približno {(n + 1) * (2 * params.band + 1)}.
      </p>
    </div>
  );
}

function FragmentRow({ i, m, filled, alignment, inBand, showTrace, traceSet, readBase, cellSize }: {
  i: number; m: number; filled: number; alignment: Alignment;
  inBand: (i: number, j: number) => boolean; showTrace: boolean; traceSet: Set<number>;
  readBase: string; cellSize: number;
}) {
  const W = m + 1;
  return (
    <>
      <div className="text-[9px] text-slate-500 font-mono flex items-center justify-end pr-1" style={{ width: 22, height: cellSize }}>
        {readBase}
      </div>
      {[...Array(m + 1).keys()].map(j => {
        const idx = i * W + j;
        const done = idx < filled;
        const cell = alignment.cells[idx];
        const b = inBand(i, j);
        const trace = showTrace && traceSet.has(idx);
        const h = cell?.h ?? 0;
        const intensity = done && h > 0 ? Math.min(1, h / 40) : 0;
        return (
          <motion.div
            key={j}
            initial={false}
            animate={{ opacity: done ? 1 : 0.12 }}
            className="border border-slate-900/60 font-mono text-[7px] flex items-center justify-center"
            style={{
              width: cellSize, height: cellSize,
              background: trace ? 'rgba(34,211,238,0.85)' : b ? `rgba(34,211,238,${0.06 + intensity * 0.55})` : 'rgba(100,116,139,0.08)',
              color: trace ? '#0f172a' : h > 0 ? '#e2e8f0' : '#334155',
              borderRadius: 2,
            }}
            title={`H[${i}][${j}] = ${h}`}
          >
            {done && h > 0 ? h : ''}
          </motion.div>
        );
      })}
    </>
  );
}
