import { motion } from 'framer-motion';
import type { ComparisonRow } from '../algorithm/scenarios';
import { BASE_COLORS } from '../scenes/DnaHelix';

interface Props {
  rows: ComparisonRow[];
  activeId: string | null;
  onSelect?: (id: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  mapped: 'text-emerald-400 bg-emerald-500/10 border-emerald-600/40',
  ambiguous: 'text-amber-400 bg-amber-500/10 border-amber-600/40',
  unmapped: 'text-red-400 bg-red-500/10 border-red-600/40',
};

const VARIATION_STYLE: Record<string, string> = {
  perfect: 'text-emerald-300',
  mismatch: 'text-red-300',
  indel: 'text-yellow-300',
  unmapped: 'text-slate-400',
};

export function ComparisonTable({ rows, activeId, onSelect }: Props) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-700/60 bg-slate-900/60">
      <table className="w-full text-xs sm:text-sm">
        <thead>
          <tr className="border-b border-slate-700/60 text-slate-400">
            {['Read', 'Tip varijacije', 'Status', 'Skor', 'Pozicija', 'Lanac', 'CIGAR'].map(h => (
              <th key={h} className="px-3 py-2 text-left font-medium uppercase tracking-wider text-[10px]">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <motion.tr
              key={r.id}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.08 }}
              onClick={() => onSelect?.(r.id)}
              className={`border-b border-slate-800/60 cursor-pointer transition-colors ${
                activeId === r.id ? 'bg-cyan-950/40' : 'hover:bg-slate-800/40'
              }`}
            >
              <td className="px-3 py-2.5 font-mono text-[10px] max-w-[220px]">
                <span className="text-slate-100">
                  {r.read.slice(0, 18).split('').map((c, j) => (
                    <span key={j} style={{ color: BASE_COLORS[c] ?? '#fff' }}>{c}</span>
                  ))}
                </span>
                {r.read.length > 18 && <span className="text-slate-600">…</span>}
                <span className="text-slate-600 ml-1">({r.read.length} nt)</span>
              </td>
              <td className={`px-3 py-2.5 ${VARIATION_STYLE[r.id] ?? 'text-slate-300'}`}>{r.variation}</td>
              <td className="px-3 py-2.5">
                <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-wider ${STATUS_STYLE[r.status] ?? 'border-slate-600 text-slate-400'}`}>
                  {r.status}
                </span>
              </td>
              <td className="px-3 py-2.5 font-mono text-cyan-300">{r.score}</td>
              <td className="px-3 py-2.5 font-mono">{r.pos >= 0 ? r.pos : '—'}</td>
              <td className="px-3 py-2.5 font-mono">{r.strand}</td>
              <td className="px-3 py-2.5 font-mono text-slate-300 max-w-[180px] truncate" title={r.cigar}>{r.cigar}</td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
