import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import type { SeedTrace, Candidate } from '../algorithm/types';

interface Props {
  trace: SeedTrace;
  readSeq: string;
  refSeq: string;
  k: number;
  refWindow?: { start: number; end: number }; // visible slice of the reference
  strandFilter?: '+' | '-';
}

const MAX_GRID = 140;

// Scene 3 panel: k-mer division, index lookup, diagonal voting, candidates.
export function SeedingView({ trace, readSeq, refSeq, k, refWindow, strandFilter }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const cands = trace.candidates.filter(c => !strandFilter || true);
  const hitsInWindow = trace.hits.slice(0, 400);

  const diagGroups = useMemo(() => {
    const g = new Map<number, number>();
    for (const h of hitsInWindow) g.set(h.diag, (g.get(h.diag) ?? 0) + 1);
    return [...g.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [hitsInWindow]);

  const visibleRef = refWindow ? refSeq.slice(refWindow.start, refWindow.end) : refSeq.slice(0, MAX_GRID);
  const refOff = refWindow ? refWindow.start : 0;

  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="text-xs uppercase tracking-wider text-cyan-400 mb-1">k-meri reada (k = {k})</div>
        <div className="flex flex-wrap gap-[3px] font-mono text-[10px]">
          {trace.kmers.slice(0, 30).map((km, i) => (
            <motion.button
              key={i}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.02 }}
              onClick={() => setSelected(i)}
              className={`px-1.5 py-0.5 rounded border ${
                selected === i ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : km.kept ? 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-cyan-600'
                  : 'border-slate-800 bg-slate-900/60 text-slate-600 line-through'
              }`}
              title={`offset ${km.off}, pojavljivanja ${km.occurrences}${km.kept ? '' : ' (preskočeno: > max-occ)'}`}
            >
              {km.kmer}
              <span className="ml-1 text-[8px] text-slate-500">@{km.off}</span>
            </motion.button>
          ))}
          {trace.kmers.length > 30 && <span className="text-slate-600 text-[10px] self-center">+{trace.kmers.length - 30} više</span>}
        </div>
        {selected !== null && trace.kmers[selected] && (
          <div className="mt-2 p-3 rounded-lg border border-cyan-800/50 bg-cyan-950/30 text-xs text-cyan-100">
            k-mer <b className="font-mono">{trace.kmers[selected].kmer}</b> na offsetu <b>{trace.kmers[selected].off}</b>:
            {trace.kmers[selected].kept
              ? <> indeks sadrži <b>{trace.kmers[selected].occurrences}</b> pozicija
                {trace.hits.filter(h => h.readOff === trace.kmers[selected].off).slice(0, 6).map((h, i) => (
                  <span key={i} className="ml-2 inline-block px-1.5 rounded bg-slate-800 border border-slate-700">p={h.refPos}, d={h.diag}</span>
                ))}
              </>
              : <> preskočen — više od max-occ pojavljivanja (ponavljajuća regija)</>}
          </div>
        )}
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-cyan-400 mb-1">Dijagonalno glasanje: d = p − offset</div>
        <div className="flex flex-wrap gap-2">
          {diagGroups.map(([d, c], i) => (
            <motion.div key={d} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className="px-2 py-1 rounded bg-slate-800/70 border border-slate-700 text-xs">
              <span className="font-mono text-cyan-300">d={d}</span> · {c} {c === 1 ? 'glas' : c < 5 ? 'glasova' : 'glasova'}
            </motion.div>
          ))}
          {diagGroups.length === 0 && <span className="text-slate-600 text-xs">nijedan pogodak</span>}
        </div>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-cyan-400 mb-1">Kandidati (poslije rel-votes praga = {trace.voteThreshold})</div>
        <div className="space-y-1">
          {cands.slice(0, 6).map((c: Candidate, i) => (
            <motion.div key={i} layout
              className={`flex items-center gap-3 px-3 py-2 rounded-lg border text-xs ${
                i === 0 ? 'border-emerald-500/60 bg-emerald-950/30' : 'border-slate-700 bg-slate-900/40'
              }`}>
              <span className="font-mono text-slate-400">#{i + 1}</span>
              <span>dijagonala <b className="text-cyan-300 font-mono">{c.diag}</b></span>
              <span>glasova <b className="text-cyan-300">{c.votes}</b></span>
              <span>lanac <b>{c.strand}</b></span>
              {i === 0 && <span className="ml-auto text-emerald-400 text-[10px] uppercase tracking-wider">najbolji</span>}
            </motion.div>
          ))}
          {cands.length === 0 && (
            <div className="text-slate-500 text-xs px-3 py-2 rounded border border-slate-800 bg-slate-900/40">
              Nijedan kandidat nije prošao prag od min-votes glasova — read ostaje nemapiran.
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-cyan-400 mb-1">Povezujuće linije: k-meri reada → pozicije u referenci</div>
        <svg viewBox={`0 0 700 190`} className="w-full rounded-lg border border-slate-800 bg-slate-950/60">
          <text x={10} y={14} fill="#64748b" fontSize={9}>READ</text>
          {readSeq.slice(0, MAX_GRID).split('').map((c, i) => (
            <text key={`r${i}`} x={10 + i * 5} y={28} fill={seedAt(trace, i) ? '#22d3ee' : '#334155'} fontSize={8} fontFamily="monospace">{c}</text>
          ))}
          <text x={10} y={168} fill="#64748b" fontSize={9}>REFERENCE</text>
          {visibleRef.split('').map((c, i) => (
            <text key={`f${i}`} x={10 + i * 5} y={182} fill="#334155" fontSize={8} fontFamily="monospace">{c}</text>
          ))}
          {hitsInWindow.slice(0, 60).map((h, i) => {
            const x1 = 10 + h.readOff * 5 + 2;
            const x2 = 10 + (h.refPos - refOff) * 5 + 2;
            if (x2 < 0 || x2 > 695) return null;
            return (
              <motion.line key={i} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 0.7 }}
                transition={{ delay: 0.15 + (i % 20) * 0.03, duration: 0.6 }}
                x1={x1} y1={34} x2={x2} y2={160} stroke="#22d3ee" strokeWidth={0.6} strokeDasharray="2 2" />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function seedAt(trace: SeedTrace, off: number): boolean {
  return trace.kmers.some(km => off >= km.off && off < km.off + km.kmer.length && km.kept);
}
