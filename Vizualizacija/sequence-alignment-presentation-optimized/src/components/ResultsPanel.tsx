import { motion } from 'framer-motion';
import { MapPin, Dna, Gauge, Route, ArrowLeftRight, CircleCheck, CircleAlert, CircleX } from 'lucide-react';
import type { MapResult } from '../algorithm/types';

interface Props {
  result: MapResult;
  truePos?: number;
  trueStrand?: string;
  readLen?: number;
}

export function ResultsPanel({ result, truePos, trueStrand, readLen }: Props) {
  const correct = truePos !== undefined && result.status !== 'unmapped'
    && result.strand === trueStrand && Math.abs(result.pos - truePos) <= 10;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-slate-700/60 bg-slate-900/70 backdrop-blur p-5 space-y-3"
    >
      <div className="flex items-center gap-3">
        {result.status === 'mapped' && <CircleCheck className="text-emerald-400" size={22} />}
        {result.status === 'ambiguous' && <CircleAlert className="text-amber-400" size={22} />}
        {result.status === 'unmapped' && <CircleX className="text-red-400" size={22} />}
        <span className={`uppercase tracking-widest text-sm font-semibold ${
          result.status === 'mapped' ? 'text-emerald-400' : result.status === 'ambiguous' ? 'text-amber-400' : 'text-red-400'
        }`}>
          {result.status.toUpperCase()}
        </span>
        {correct && <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-600/40 text-emerald-300">ispravna pozicija ✓</span>}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
        <Field icon={<MapPin size={14} />} label="Pozicija (0-indeksirana)" value={result.pos >= 0 ? String(result.pos) : '—'} />
        <Field icon={<Gauge size={14} />} label="SW skor" value={String(result.score)} />
        <Field icon={<ArrowLeftRight size={14} />} label="Lanac" value={result.strand === '+' ? '+ (original)' : result.strand === '-' ? '− (rev. komplement)' : '—'} />
        <Field icon={<Route size={14} />} label="CIGAR" value={result.cigar} mono />
        <Field icon={<Dna size={14} />} label="Dužina reada" value={readLen ? `${readLen} nt` : '—'} />
        <Field icon={<CircleCheck size={14} />} label="Kandidati" value={String(result.candidates)} />
      </div>

      {truePos !== undefined && (
        <div className="text-[11px] text-slate-500">
          Stvarna pozicija (iz generatora): {truePos} na lancu {trueStrand}
        </div>
      )}
    </motion.div>
  );
}

function Field({ icon, label, value, mono }: { icon: React.ReactNode; label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-800/50 border border-slate-700/50 px-3 py-2">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">{icon}{label}</div>
      <div className={`text-slate-100 text-sm mt-0.5 truncate ${mono ? 'font-mono' : ''}`} title={value}>{value}</div>
    </div>
  );
}
