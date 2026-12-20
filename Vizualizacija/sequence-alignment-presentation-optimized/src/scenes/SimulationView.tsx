import { useMemo, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraControls } from '@react-three/drei';
import {
  Play, Pause, SkipBack, SkipForward, RotateCcw, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { DnaHelix, BASE_COLORS } from '../scenes/DnaHelix';
import { Particles, SceneLights } from '../scenes/Effects';
import { AlignmentView } from '../components/AlignmentView';
import { SwMatrix } from '../components/SwMatrix';
import { SeedingView } from '../components/SeedingView';
import { ResultsPanel } from '../components/ResultsPanel';
import { STAGES } from '../stages';
import type { PipelineResult, SeedHit } from '../algorithm/types';

interface Props {
  refSeq: string;
  readSeq: string;
  result: PipelineResult;
  truePos?: number;
  trueStrand?: string;
  lang: 'bs' | 'en';
  presentation?: boolean;
  speed: number;               // 0.5 .. 3
  onExit?: () => void;
}

// Auto-advance timers per stage (seconds at speed 1)
const STAGE_DUR: Record<string, number> = { ref: 7, read: 6, seeding: 12, approach: 9, sw: 0, result: 10 };

export function SimulationView({ refSeq, readSeq, result, truePos, trueStrand, lang, presentation = false, speed, onExit }: Props) {
  const [stageIdx, setStageIdx] = useState(0);
  const [playing, setPlaying] = useState(!presentation);
  const [elapsed, setElapsed] = useState(0);
  const [speed_, setSpeed_] = useState(speed);
  const [swAuto, setSwAuto] = useState(true);

  const stage = STAGES[stageIdx];
  const desc = lang === 'bs' ? stage.descBs : stage.descEn;

  // auto-advance (except on the SW stage, which is user-paced)
  useEffect(() => {
    if (!playing) return;
    const dur = STAGE_DUR[stage.id] / speed_;
    if (stage.id === 'sw') return;
    const t = setInterval(() => setElapsed(e => {
      if (e + 0.1 >= dur) {
        if (stageIdx < STAGES.length - 1) { setStageIdx(i => i + 1); return 0; }
        setPlaying(false);
        return dur;
      }
      return e + 0.1;
    }), 100);
    return () => clearInterval(t);
  }, [playing, stage.id, stageIdx, speed_]);

  const goto = (i: number) => { setStageIdx(Math.max(0, Math.min(STAGES.length - 1, i))); setElapsed(0); setSwAuto(true); };

  // Which slice of the reference to zoom to
  const focus = useMemo(() => {
    if (result.mapResult.pos >= 0) return result.mapResult.pos;
    if (result.windows.length > 0) return result.windows[0].rs;
    return Math.floor(refSeq.length / 2);
  }, [result, refSeq.length]);

  const windowSeq = useMemo(() => {
    if (result.alignment) {
      const w = result.windows.find(w => w.strand === result.hitStrand);
      return refSeq.slice(w?.rs ?? focus, w?.re ?? focus + readSeq.length + 40);
    }
    return refSeq.slice(focus, focus + readSeq.length + 40);
  }, [result, refSeq, focus, readSeq.length]);

  const hl = useMemo(() => {
    if (stage.id === 'result' && result.mapResult.pos >= 0) {
      const out: number[] = [];
      for (let i = result.mapResult.pos; i < result.mapResult.pos + readSeq.length && i < refSeq.length; i++) out.push(i);
      return out;
    }
    return [];
  }, [stage.id, result, readSeq.length, refSeq.length]);

  const stageDuration = STAGE_DUR[stage.id] || 1;
  const stageProgress = stage.id === 'sw' ? 0 : Math.max(0, Math.min(1, elapsed / (stageDuration / speed_)));
  const windowStart = Math.max(0, Math.min(Math.max(0, refSeq.length - 64), focus - 32));
  const helixSeq = refSeq.slice(windowStart, windowStart + 64);
  const localHighlight = hl.map(i => i - windowStart).filter(i => i >= 0 && i < helixSeq.length);
  const visibleSeedHits = result.seeds[result.hitStrand]?.hits.slice(0, 18) ?? [];

  return (
    <div className="fixed inset-0 bg-[#020408] text-slate-100 overflow-hidden">
      <div className="absolute inset-0 flex">
        {/* Main visual: keep the DNA helix dominant */}
        <main className="relative min-w-0 flex-1 h-full">
          <Canvas
            camera={{ position: [0, 0, 26], fov: 50 }}
            dpr={[1, 1.25]}
            frameloop="always"
            gl={{ antialias: false, alpha: true, powerPreference: 'high-performance', stencil: false, depth: true }}
          >
            <SceneLights />
            <Particles count={220} />
            <CameraControls makeDefault />
            <DnaHelix
              sequence={helixSeq}
              shownBases={Math.max(1, helixSeq.length)}
              highlight={localHighlight}
              highlightColor={result.hitStrand === '-' ? '#f472b6' : '#22d3ee'}
              bandStart={stage.id === 'approach' ? Math.max(0, focus - windowStart) : -1}
              bandEnd={stage.id === 'approach' ? Math.min(helixSeq.length, focus - windowStart + readSeq.length) : -1}
              spin={playing ? (stage.id === 'ref' ? 0.16 : 0.045) : 0}
            />
            {stage.id === 'read' && <FloatingRead seq={readSeq} progress={stageProgress} />}
            {stage.id === 'seeding' && <SeedMarkers hits={visibleSeedHits} windowStart={windowStart} progress={stageProgress} />}
            {stage.id === 'approach' && <ApproachingRead seq={readSeq} progress={stageProgress} />}
            {stage.id === 'result' && result.mapResult.pos >= 0 && <AttachedRead seq={readSeq} y={(result.mapResult.pos - windowStart - helixSeq.length / 2) * 0.42} progress={stageProgress} />}
          </Canvas>

          <div className="absolute top-5 left-5 z-10 pointer-events-none">
            <div className="text-[10px] tracking-[0.28em] uppercase text-cyan-400/80">Sequence alignment · 3D simulation</div>
            <div className="text-lg font-semibold text-white mt-1">{lang === 'bs' ? 'Mapiranje read-a na referentni genom' : 'Read mapping to reference genome'}</div>
          </div>

          {/* Timeline and playback controls */}
          <div className="absolute bottom-0 left-0 right-0 z-30 px-5 pb-5 pt-12 bg-gradient-to-t from-black/90 via-black/45 to-transparent">
            <div className="flex items-center gap-1.5 mb-3 max-w-4xl mx-auto">
              {STAGES.map((s, i) => (
                <button key={s.id} onClick={() => goto(i)}
                  className={`flex-1 h-1.5 rounded-full transition-all ${i === stageIdx ? 'bg-cyan-300 shadow-[0_0_12px_#22d3ee]' : i < stageIdx ? 'bg-cyan-800' : 'bg-slate-700'} hover:bg-cyan-600`}
                  title={lang === 'bs' ? s.label : s.labelEn}
                />
              ))}
            </div>
            <div className="flex items-center justify-center gap-2">
              <CtlBtn onClick={() => goto(0)}><RotateCcw size={16} /></CtlBtn>
              <CtlBtn onClick={() => goto(stageIdx - 1)}><ChevronLeft size={16} /></CtlBtn>
              <button onClick={() => setPlaying(p => !p)} className="px-5 py-2 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold flex items-center gap-2 transition shadow-lg shadow-cyan-500/20">
                {playing ? <Pause size={16} /> : <Play size={16} />}
                {playing ? (lang === 'bs' ? 'Pauza' : 'Pause') : (lang === 'bs' ? 'Pokreni' : 'Play')}
              </button>
              <CtlBtn onClick={() => goto(stageIdx + 1)}><ChevronRight size={16} /></CtlBtn>
              <CtlBtn onClick={() => goto(STAGES.length - 1)}><SkipForward size={16} /></CtlBtn>
              <select aria-label="Brzina animacije" value={speed_} onChange={e => setSpeed_(Number(e.target.value))}
                className="ml-2 bg-slate-900/90 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-300">
                {[0.5, 1, 1.5, 2, 3].map(v => <option key={v} value={v}>{v}×</option>)}
              </select>
            </div>
          </div>
          {onExit && <button onClick={onExit} className="absolute top-5 right-5 z-20 text-xs text-slate-400 hover:text-white underline">{lang === 'bs' ? 'Izlaz' : 'Exit'}</button>}
        </main>

        {/* Persistent explanation rail: never covers the DNA */}
        <aside className="w-[340px] xl:w-[380px] shrink-0 h-full border-l border-cyan-900/40 bg-[#080e18]/95 backdrop-blur-xl flex flex-col shadow-2xl shadow-black/40">
          <div className="px-5 pt-6 pb-4 border-b border-slate-800/80">
            <div className="text-[10px] uppercase tracking-[0.22em] text-cyan-400 mb-2">{lang === 'bs' ? `KORAK ${stageIdx + 1} OD ${STAGES.length}` : `STEP ${stageIdx + 1} OF ${STAGES.length}`}</div>
            <h2 className="text-xl font-semibold leading-tight text-white">{lang === 'bs' ? stage.label : stage.labelEn}</h2>
            <p className="text-sm leading-relaxed text-slate-300 mt-3">{desc}</p>
            <div className="h-1 rounded-full bg-slate-800 mt-4 overflow-hidden"><div className="h-full bg-cyan-400 transition-all duration-200" style={{ width: `${stageProgress * 100}%` }} /></div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
            {stage.id === 'ref' && <InfoCard title={lang === 'bs' ? 'Referentna sekvenca' : 'Reference sequence'} body={lang === 'bs' ? `Prikazan je segment od ${windowStart} do ${windowStart + helixSeq.length}. Svaka prečka predstavlja par komplementarnih baza.` : `Showing reference segment ${windowStart} to ${windowStart + helixSeq.length}. Each rung represents a complementary base pair.`} />}
            {stage.id === 'read' && <InfoCard title="Read" body={readSeq} mono />}
            {stage.id === 'seeding' && <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3"><div className="text-xs uppercase tracking-wider text-amber-300 mb-2">Seeding · k-mer pogoci</div><SeedingView trace={result.seeds['+']} readSeq={readSeq} refSeq={refSeq} k={12} refWindow={{ start: Math.max(0, focus - 40), end: Math.min(refSeq.length, focus + readSeq.length + 60) }} /></div>}
            {stage.id === 'approach' && result.alignment && <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3"><div className="text-xs uppercase tracking-wider text-cyan-300 mb-2">{lang === 'bs' ? 'Kandidatsko poravnanje' : 'Candidate alignment'}</div><AlignmentView alignment={result.alignment} readSeq={readSeq} refSeq={windowSeq} refStart={focus} maxShown={42} /></div>}
            {stage.id === 'sw' && result.alignment && <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3"><div className="text-xs uppercase tracking-wider text-cyan-300 mb-3">Smith–Waterman · band = 12</div><SwMatrix alignment={result.alignment} readSeq={readSeq} windowSeq={windowSeq.slice(0, result.alignment.endY + 4)} params={{ k: 12, margin: 20, minVotes: 2, maxOcc: 500, maxCand: 5, stride: 1, minScoreFrac: 0.5, relVotes: 0.5, scoreFirst: true, band: 12, scoring: { match: 3, mismatch: -3, gap: 2 } }} autoPlay={swAuto} /></div>}
            {stage.id === 'result' && <><ResultsPanel result={result.mapResult} truePos={truePos} trueStrand={trueStrand} readLen={readSeq.length} /><InfoCard title={lang === 'bs' ? 'Mapirani read' : 'Mapped read'} body={readSeq} mono /></>}
            <div className="rounded-xl border border-slate-800 bg-black/20 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">{lang === 'bs' ? 'Tok simulacije' : 'Simulation steps'}</div>
              {STAGES.map((s, i) => <button key={s.id} onClick={() => goto(i)} className={`w-full flex items-center gap-2 text-left text-xs py-2 border-b border-slate-800/60 last:border-0 ${i === stageIdx ? 'text-cyan-300' : i < stageIdx ? 'text-slate-400' : 'text-slate-600'}`}><span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${i === stageIdx ? 'bg-cyan-400 text-slate-950' : i < stageIdx ? 'bg-cyan-950 text-cyan-400' : 'bg-slate-800'}`}>{i + 1}</span>{lang === 'bs' ? s.label : s.labelEn}</button>)}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function statusColor(s: string) {
  return s === 'mapped' ? 'text-emerald-400' : s === 'ambiguous' ? 'text-amber-400' : 'text-red-400';
}

function CtlBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="p-2.5 rounded-full bg-slate-800/70 border border-slate-700 text-slate-300 hover:bg-slate-700/70 hover:text-white transition">
      {children}
    </button>
  );
}

function InfoCard({ title, body, mono = false }: { title: string; body: string; mono?: boolean }) {
  return <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3"><div className="text-xs uppercase tracking-wider text-cyan-300 mb-2">{title}</div><p className={`text-xs leading-relaxed text-slate-300 break-words ${mono ? 'font-mono tracking-wide' : ''}`}>{body}</p></div>;
}


// Small floating read fragment that drifts in from the side.
function FloatingRead({ seq, progress }: { seq: string; progress: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const p = THREE.MathUtils.smoothstep(progress, 0, 1);
    ref.current.position.set(-15 + p * 8, 6 + Math.sin(t * 1.4) * 0.45, 5 - p * 1.5);
    ref.current.rotation.y = t * 0.3;
    ref.current.rotation.z = 0.3;
  });
  return (
    <group ref={ref}>
      <MiniHelix seq={seq.slice(0, 24)} scale={0.55} color="#f472b6" />
      <pointLight intensity={6} color="#f472b6" distance={8} />
    </group>
  );
}

function ApproachingRead({ seq, progress }: { seq: string; progress: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const p = THREE.MathUtils.smoothstep(progress, 0, 1);
    ref.current.position.set(-13 + p * 10, 5 - p * 7, 5 - p * 4);
    ref.current.rotation.y = t * 0.5;
  });
  return (
    <group ref={ref}>
      <MiniHelix seq={seq.slice(0, 18)} scale={0.4} color="#facc15" />
    </group>
  );
}

function AttachedRead({ seq, y, progress }: { seq: string; y: number; progress: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.getElapsedTime() * 0.04;
    const p = THREE.MathUtils.smoothstep(progress, 0, 1);
    ref.current.position.x = 10 - p * 6.8;
    ref.current.position.y = y;
  });
  return (
    <group ref={ref} position={[10, y, 0]}>
      <MiniHelix seq={seq.slice(0, 14)} scale={0.28} color="#22d3ee" />
    </group>
  );
}

function SeedMarkers({ hits, windowStart, progress }: { hits: SeedHit[]; windowStart: number; progress: number }) {
  const group = useRef<THREE.Group>(null);
  const shown = hits.filter(h => h.refPos >= windowStart && h.refPos < windowStart + 64).slice(0, 18);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();
    group.current.rotation.y = t * 0.07;
    const pulse = 0.75 + 0.25 * Math.sin(t * 5);
    group.current.children.forEach((child, i) => {
      const active = progress * shown.length >= i + 0.35;
      child.scale.setScalar(active ? pulse : 0.05);
      (child as THREE.Mesh).visible = active;
    });
  });
  return (
    <group ref={group}>
      {shown.map((hit, i) => {
        const local = hit.refPos - windowStart;
        const angle = local * 0.42;
        const y = (local - 32) * 0.42;
        return <mesh key={`${hit.readOff}-${hit.refPos}-${i}`} position={[Math.cos(angle) * 3.35, y, Math.sin(angle) * 3.35]}>
          <sphereGeometry args={[0.42, 16, 16]} />
          <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={2.2} />
        </mesh>;
      })}
    </group>
  );
}

function MiniHelix({ seq, scale, color }: { seq: string; scale: number; color: string }) {
  const n = seq.length;
  const items = useMemo(() => [...Array(n).keys()].map(i => ({
    x: Math.cos(i * 0.9) * 1.2,
    z: Math.sin(i * 0.9) * 1.2,
    y: (i - n / 2) * 0.35,
    c: BASE_COLORS[seq[i]] ?? color,
  })), [seq, n, color]);
  return (
    <group scale={scale}>
      {items.map((it, i) => (
        <mesh key={i} position={[it.x, it.y, it.z]}>
          <sphereGeometry args={[0.5, 12, 12]} />
          <meshStandardMaterial color={it.c} emissive={it.c} emissiveIntensity={0.6} />
        </mesh>
      ))}
      {items.map((it, i) => (
        <mesh key={`o${i}`} position={[-it.x, it.y, -it.z]}>
          <sphereGeometry args={[0.5, 12, 12]} />
          <meshStandardMaterial color={it.c} emissive={it.c} emissiveIntensity={0.6} />
        </mesh>
      ))}
      {items.slice(0, -1).map((it, i) => {
        const nx = items[i + 1];
        const mid = new THREE.Vector3((it.x + nx.x) / 2, (it.y + nx.y) / 2, (it.z + nx.z) / 2);
        const dir = new THREE.Vector3(nx.x - it.x, nx.y - it.y, nx.z - it.z);
        const rot = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
        return (
          <mesh key={`b${i}`} position={mid} rotation={rot}>
            <cylinderGeometry args={[0.1, 0.1, dir.length(), 6]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={0.4} />
          </mesh>
        );
      })}
    </group>
  );
}