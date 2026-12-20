import { motion } from 'framer-motion';
import { useMemo } from 'react';
import type { Alignment } from '../algorithm/types';
import { BASE_COLORS } from '../scenes/DnaHelix';

interface Props {
  alignment: Alignment;
  readSeq: string;
  refSeq: string;
  refStart: number;    // absolute reference coordinate of the window
  maxShown?: number;   // limit rendered columns for very long reads
}

// Detailed nucleotide-level view: aligned read above aligned reference,
// matches glowing green, mismatches red, gaps indicated distinctly.
export function AlignmentView({ alignment, readSeq, refSeq, refStart, maxShown = 90 }: Props) {
  const rows = useMemo(() => {
    const a = alignment.a.slice(0, maxShown);
    const b = alignment.b.slice(0, maxShown);
    // compute reference coordinates per column
    let refCoord = refStart + alignment.startY;
    let readCoord = alignment.startX;
    const cols: { read: string; ref: string; kind: 'match' | 'mismatch' | 'ins' | 'del'; rc: number; xc: number }[] = [];
    for (let k = 0; k < a.length; k++) {
      const x = a[k], y = b[k];
      let kind: 'match' | 'mismatch' | 'ins' | 'del';
      if (x === '-') { kind = 'del'; }
      else if (y === '-') { kind = 'ins'; }
      else if (x === y) kind = 'match';
      else kind = 'mismatch';
      cols.push({ read: x, ref: y, kind, rc: refCoord, xc: readCoord });
      if (y !== '-') refCoord++;
      if (x !== '-') readCoord++;
    }
    return cols;
  }, [alignment, refStart, maxShown]);

  const matchCount = rows.filter(r => r.kind === 'match').length;
  const mmCount = rows.filter(r => r.kind === 'mismatch').length;
  const insCount = rows.filter(r => r.kind === 'ins').length;
  const delCount = rows.filter(r => r.kind === 'del').length;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-x-1.5 font-mono text-[11px] sm:text-xs leading-6">
        {rows.map((c, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i * 0.008, 0.6) }}
            className="inline-flex flex-col items-center w-[18px]"
          >
            <span
              className={c.kind === 'ins' ? 'text-transparent' : ''}
              style={{
                color: c.kind === 'ins' ? '#facc15' : BASE_COLORS[c.read] ?? '#fff',
                textShadow: c.kind === 'match' ? '0 0 6px #22c55e' : c.kind === 'mismatch' ? '0 0 6px #ef4444' : c.kind === 'ins' ? '0 0 6px #facc15' : 'none',
              }}
            >
              {c.read}
            </span>
            <span
              className={c.kind === 'match' ? 'text-emerald-400' : c.kind === 'mismatch' ? 'text-red-400' : c.kind === 'ins' ? 'text-yellow-400' : 'text-pink-400'}
              style={{ fontSize: '9px' }}
            >
              {c.kind === 'match' ? '|' : c.kind === 'mismatch' ? '×' : c.kind === 'ins' ? '↑' : '↓'}
            </span>
            <span
              style={{
                color: c.kind === 'del' ? '#ec4899' : BASE_COLORS[c.ref] ?? '#fff',
                textShadow: c.kind === 'match' ? '0 0 6px #22c55e' : 'none',
              }}
              className={c.kind === 'del' ? '' : ''}
            >
              {c.ref}
            </span>
          </motion.span>
        ))}
      </div>
      <div className="flex gap-4 text-[11px] text-slate-400 pt-2">
        <span className="text-emerald-400">{matchCount} poklapanja</span>
        {mmCount > 0 && <span className="text-red-400">{mmCount} zamjena</span>}
        {insCount > 0 && <span className="text-yellow-400">{insCount} umetanja</span>}
        {delCount > 0 && <span className="text-pink-400">{delCount} brisanja</span>}
        <span className="ml-auto text-slate-500">pozicija reference: {refStart + alignment.startY}</span>
        <span className="text-slate-500">skor: {alignment.score}</span>
      </div>
      <div className="text-[10px] text-slate-600 font-mono">{readSeq.length > 0 && `read ${readSeq.length} nt · ref ${refSeq.length} nt`}</div>
    </div>
  );
}
