import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Languages } from 'lucide-react';
import { InputScreen } from './components/InputScreen';
import { SimulationView } from './scenes/SimulationView';
import { ComparisonTable } from './components/ComparisonTable';
import { buildScenarios, runComparison, makeRead, randomGenome } from './algorithm';
import type { Scenario, ComparisonRow } from './algorithm/scenarios';
import { runPipeline } from './algorithm/run';

type View = 'input' | 'sim' | 'compare' | 'cinematic';

export default function App() {
  const [lang, setLang] = useState<'bs' | 'en'>('bs');
  const [view, setView] = useState<View>('input');
  const [presentation, setPresentation] = useState(false);
  const scenarios = useState(buildScenarios)[0];
  const [refSeq, setRefSeq] = useState('');
  const [readSeq, setReadSeq] = useState('');
  const [truePos, setTruePos] = useState<number | undefined>();
  const [trueStrand, setTrueStrand] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [cmpRows, setCmpRows] = useState<ComparisonRow[] | null>(null);
  const [activeScenario, setActiveScenario] = useState<string | null>(null);
  const [cinematicStep, setCinematicStep] = useState(0);

  const result = useState(() => refSeq && readSeq ? runPipeline(refSeq, readSeq) : null)[0];

  const t = (bs: string, en: string) => (lang === 'bs' ? bs : en);

  const selectScenario = (s: Scenario) => {
    const { ref, read, truePos: tp, trueStrand: ts } = s.build();
    setRefSeq(ref); setReadSeq(read); setTruePos(tp); setTrueStrand(ts);
    setActiveScenario(s.id);
    setError(null);
  };

  const start = () => {
    if (refSeq.length < 30 || readSeq.length < 10) {
      setError(t('Referenca treba imati najmanje 30, a read 10 baza.', 'Reference needs at least 30 and read at least 10 bases.'));
      return;
    }
    setView('sim');
  };

  const runCompare = () => {
    setCmpRows(runComparison(scenarios));
    setView('compare');
  };

  // Cinematic comparison: scenarios one after another
  const startCinematic = () => { setCinematicStep(0); setView('cinematic'); };

  if (view === 'sim' && refSeq && readSeq) {
    const r = runPipeline(refSeq, readSeq);
    return (
      <SimulationView
        refSeq={refSeq} readSeq={readSeq} result={r}
        truePos={truePos} trueStrand={trueStrand}
        lang={lang} presentation={presentation}
        speed={speed}
        onExit={() => { setPresentation(false); setView('input'); }}
      />
    );
  }

  if (view === 'cinematic') {
    const s = scenarios[cinematicStep];
    const built = s.build();
    const r = runPipeline(built.ref, built.read);
    return (
      <div className="fixed inset-0">
        <SimulationView
          key={s.id + cinematicStep}
          refSeq={built.ref} readSeq={built.read} result={r}
          truePos={built.truePos} trueStrand={built.trueStrand}
          lang={lang} presentation speed={1.4}
          onExit={() => setView('input')}
        />
        <div className="absolute bottom-20 right-6 z-40 flex items-center gap-2">
          <button onClick={() => cinematicStep > 0 && setCinematicStep(c => c - 1)}
            disabled={cinematicStep === 0}
            className="px-4 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-xs disabled:opacity-40">
            ← {t('Prethodni', 'Previous')}
          </button>
          <span className="text-xs text-slate-400">{cinematicStep + 1} / {scenarios.length}</span>
          {cinematicStep < scenarios.length - 1 ? (
            <button onClick={() => setCinematicStep(c => c + 1)}
              className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold">
              {t('Sljedeći', 'Next')} →
            </button>
          ) : (
            <button onClick={() => setView('input')} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold">
              {t('Završi', 'Finish')}
            </button>
          )}
        </div>
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 text-xs text-cyan-300 uppercase tracking-widest">
          {lang === 'bs' ? s.titleBs : s.title}
        </div>
      </div>
    );
  }

  if (view === 'compare' && cmpRows) {
    return (
      <div className="min-h-screen bg-[#020408] text-slate-100 p-6 space-y-6">
        <div className="flex items-center gap-4 max-w-6xl mx-auto">
          <button onClick={() => setView('input')} className="p-2 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700">
            <ArrowLeft size={16} />
          </button>
          <h1 className="text-xl font-bold">{t('Poredba scenarija', 'Scenario comparison')}</h1>
          <span className="text-xs text-slate-500">{t('isti referentni genom za sva 4 scenarija', 'same reference genome for all 4 scenarios')}</span>
        </div>
        <div className="max-w-6xl mx-auto space-y-4">
          <ComparisonTable rows={cmpRows} activeId={activeScenario} onSelect={id => setActiveScenario(id)} />
          <div className="flex gap-3 justify-center">
            <button onClick={startCinematic} className="px-6 py-2.5 rounded-full bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400">
              {t('Kinematska poredba (jedan po jedan)', 'Cinematic comparison (one by one)')}
            </button>
          </div>
          <p className="text-center text-[11px] text-slate-500 max-w-2xl mx-auto">
            {t(
              'Svi redovi su stvarno izračunati: svaki read se generiše iz istog referentnog genoma i prolazi kroz isti k-mer indeks, dijagonalno glasanje i banded Smith-Waterman.',
              'All rows are actually computed: each read is generated from the same reference and runs through the same k-mer index, diagonal voting and banded Smith-Waterman.'
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <button onClick={() => setLang(l => l === 'bs' ? 'en' : 'bs')}
        className="fixed top-4 right-4 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-xs text-slate-300 hover:bg-slate-700">
        <Languages size={13} /> {lang === 'bs' ? 'EN' : 'BS'}
      </button>
      <InputScreen
        refSeq={refSeq} readSeq={readSeq}
        onRefChange={setRefSeq} onReadChange={setReadSeq}
        scenarios={scenarios}
        onScenario={selectScenario}
        onStart={start}
        onCompare={runCompare}
        onPresent={() => { setPresentation(true); setView('sim'); }}
        lang={lang}
        error={error}
      />
    </>
  );
}

// keep makeRead/randomGenome referenced for potential future use in dev console
void makeRead; void randomGenome;
