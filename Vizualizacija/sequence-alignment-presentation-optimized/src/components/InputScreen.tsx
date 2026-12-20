import { useState } from 'react';
import { motion } from 'framer-motion';
import { Dna, Shuffle, Wand2, AlertCircle, Play, Presentation, Columns3 } from 'lucide-react';
import type { Scenario } from '../algorithm/scenarios';
import { BASE_COLORS } from '../scenes/DnaHelix';

interface Props {
  refSeq: string;
  readSeq: string;
  onRefChange: (s: string) => void;
  onReadChange: (s: string) => void;
  scenarios: Scenario[];
  onScenario: (s: Scenario) => void;
  onStart: () => void;
  onCompare: () => void;
  onPresent: () => void;
  lang: 'bs' | 'en';
  error: string | null;
}

const PRESETS = [
  { label: 'Genom 300 nt', refLen: 300 },
  { label: 'Genom 1000 nt', refLen: 1000 },
  { label: 'Genom 3000 nt', refLen: 3000 },
];

export function InputScreen({
  refSeq, readSeq, onRefChange, onReadChange, scenarios, onScenario, onStart, onCompare, onPresent, lang, error,
}: Props) {
  const [genSize, setGenSize] = useState(1000);

  const validate = (s: string) => /^[ACGTNacgtn\s]*$/.test(s);

  const handleRef = (v: string) => {
    if (!validate(v)) return;
    onRefChange(v.toUpperCase().replace(/\s/g, ''));
  };
  const handleRead = (v: string) => {
    if (!validate(v)) return;
    onReadChange(v.toUpperCase().replace(/\s/g, ''));
  };

  const autoGen = () => {
    const letters = 'ACGT';
    let g = '';
    for (let i = 0; i < genSize; i++) g += letters[Math.floor(Math.random() * 4)];
    onRefChange(g);
    const start = Math.floor(Math.random() * (g.length - 80));
    let r = '';
    for (let i = 0; i < 60; i++) {
      let c = g[start + i];
      if (Math.random() < 0.06) { const l = letters[Math.floor(Math.random() * 4)]; if (l !== c) c = l; }
      r += c;
    }
    onReadChange(r);
  };

  const t = (bs: string, en: string) => (lang === 'bs' ? bs : en);

  return (
    <div className="min-h-screen bg-[#020408] text-slate-100 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.08),transparent_60%)]" />
      <div className="relative max-w-5xl mx-auto px-6 py-12 space-y-10">
        <motion.header initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-3">
          <div className="inline-flex items-center gap-3 text-cyan-400">
            <Dna size={36} />
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Sequence Alignment &amp; Read Mapping</h1>
          </div>
          <p className="text-slate-400 max-w-2xl mx-auto">
            {t(
              'Interaktivna 3D simulacija seed-and-extend mapper-a: k-mer indeks, dijagonalno glasanje i banded Smith-Waterman — vjerna replika C++ implementacije.',
              'Interactive 3D simulation of the seed-and-extend mapper: k-mer index, diagonal voting and banded Smith-Waterman — a faithful replica of the C++ implementation.'
            )}
          </p>
        </motion.header>

        <div className="grid md:grid-cols-2 gap-6">
          <SeqBox
            title={t('Referentni genom', 'Reference genome')}
            value={refSeq} onChange={handleRef}
            placeholder={t('Zalijepi DNK sekvencu (A,C,G,T)...', 'Paste a DNA sequence (A,C,G,T)...')}
          />
          <SeqBox
            title={t('Kratki read', 'Short read')}
            value={readSeq} onChange={handleRead}
            placeholder={t('Kratka sekvenca za mapiranje...', 'Short sequence to map...')}
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-400 text-sm bg-red-950/30 border border-red-800/50 rounded-lg px-4 py-3">
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 justify-center">
          <button onClick={autoGen} className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm transition">
            <Shuffle size={15} /> {t('Generiši slučajno', 'Generate random')}
          </button>
          <select value={genSize} onChange={e => setGenSize(Number(e.target.value))}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm">
            {PRESETS.map(p => <option key={p.refLen} value={p.refLen}>{p.label}</option>)}
          </select>
        </div>

        <div>
          <h2 className="text-sm uppercase tracking-widest text-cyan-400 mb-3 flex items-center gap-2">
            <Wand2 size={14} /> {t('Demonstracioni primjeri', 'Demonstration examples')}
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {scenarios.map(s => (
              <motion.button key={s.id} whileHover={{ y: -3 }}
                onClick={() => onScenario(s)}
                className="text-left p-4 rounded-xl border border-slate-700/60 bg-slate-900/60 hover:border-cyan-600/60 hover:bg-slate-900 transition"
              >
                <div className="font-semibold text-cyan-300 text-sm">{lang === 'bs' ? s.titleBs : s.title}</div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{lang === 'bs' ? s.descBs : s.descEn}</p>
              </motion.button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-3 justify-center pt-2">
          <button onClick={onStart} className="flex items-center gap-2 px-8 py-3 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold transition">
            <Play size={17} /> {t('Pokreni simulaciju', 'Start simulation')}
          </button>
          <button onClick={onCompare} className="flex items-center gap-2 px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm transition">
            <Columns3 size={16} /> {t('Poredi scenarije', 'Compare scenarios')}
          </button>
          <button onClick={onPresent} className="flex items-center gap-2 px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm transition">
            <Presentation size={16} /> {t('Prezentacijski režim', 'Presentation mode')}
          </button>
        </div>
      </div>
    </div>
  );
}

function SeqBox({ title, value, onChange, placeholder }: {
  title: string; value: string; onChange: (v: string) => void; placeholder: string;
}) {
  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        <span className="text-[11px] text-slate-500">{value.length} nt</span>
      </div>
      <textarea
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        rows={5}
        className="w-full bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 font-mono text-xs text-emerald-300 placeholder:text-slate-600 focus:outline-none focus:border-cyan-700 resize-none"
      />
      <div className="flex gap-1 font-mono text-[10px]">
        {'ACGTN'.split('').map(c => (
          <span key={c} className="px-1.5" style={{ color: BASE_COLORS[c] }}>{c}</span>
        ))}
        <span className="ml-auto text-slate-600">samo A, C, G, T, N</span>
      </div>
    </div>
  );
}
