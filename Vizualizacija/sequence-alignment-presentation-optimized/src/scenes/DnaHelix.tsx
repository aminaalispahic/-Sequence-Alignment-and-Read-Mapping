import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export const BASE_COLORS: Record<string, string> = {
  A: '#4ade80', // green
  T: '#f87171', // red
  C: '#60a5fa', // blue
  G: '#fbbf24', // amber
  N: '#64748b',
};

interface HelixProps {
  sequence?: string;       // nucleotides to render along the helix (cycled if shorter)
  shownBases?: number;     // how many rungs to show
  radius?: number;
  rise?: number;           // vertical distance between rungs
  turnRate?: number;       // radians per rung
  spin?: number;           // rotation speed
  highlight?: number[];    // rung indices to highlight (e.g. mapped region)
  highlightColor?: string;
  opacity?: number;
  bandStart?: number;      // rung index where the candidate band starts
  bandEnd?: number;
}

// Instanced 3D double helix: two sugar-phosphate backbones as tubes,
// base rungs as colored capsules, glowing nucleotide spheres.
export function DnaHelix({
  sequence = '',
  shownBases = 220,
  radius = 3.2,
  rise = 0.42,
  turnRate = 0.42,
  spin = 0.12,
  highlight = [],
  highlightColor = '#22d3ee',
  opacity = 1,
  bandStart = -1,
  bandEnd = -1,
}: HelixProps) {
  const group = useRef<THREE.Group>(null);
  const rungsRef = useRef<THREE.InstancedMesh>(null);
  const baseSpheresRef = useRef<THREE.InstancedMesh>(null);
  const backboneRef = useRef<THREE.InstancedMesh>(null);

  const bases = useMemo(() => {
    if (sequence.length === 0) return 'ACGTACGTACGT'.repeat(Math.ceil(shownBases / 12)).slice(0, shownBases);
    let s = sequence;
    while (s.length < shownBases) s += sequence;
    return s.slice(0, shownBases);
  }, [sequence, shownBases]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorTmp = useMemo(() => new THREE.Color(), []);

  const rungCount = bases.length;

  // Geometry transforms are static for a stage. Rebuild only when the sequence
  // or highlight changes, rather than recalculating every instance on every frame.
  useEffect(() => {
    if (!rungsRef.current || !backboneRef.current || !baseSpheresRef.current) return;
    for (let i = 0; i < rungCount; i++) {
      const ang = i * turnRate;
      const y = (i - rungCount / 2) * rise;
      const x1 = Math.cos(ang) * radius, z1 = Math.sin(ang) * radius;
      const x2 = Math.cos(ang + Math.PI) * radius, z2 = Math.sin(ang + Math.PI) * radius;
      const hl = highlight.includes(i);
      const inBand = i >= bandStart && i < bandEnd;

      dummy.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      dummy.rotation.set(0, -ang, Math.PI / 2);
      dummy.scale.set(hl ? 1.6 : inBand ? 1.15 : 1, hl ? 1.1 : 1, 1);
      dummy.updateMatrix();
      rungsRef.current.setMatrixAt(i, dummy.matrix);
      rungsRef.current.setColorAt(i, colorTmp.set(hl ? highlightColor : inBand ? '#475569' : '#1e293b'));

      for (let k = 0; k < 2; k++) {
        const sx = k === 0 ? x1 : x2;
        const sz = k === 0 ? z1 : z2;
        dummy.position.set(sx, y, sz);
        dummy.scale.setScalar(hl ? 1.5 : 1);
        dummy.updateMatrix();
        baseSpheresRef.current.setMatrixAt(i * 2 + k, dummy.matrix);
        baseSpheresRef.current.setColorAt(i * 2 + k, colorTmp.set(BASE_COLORS[bases[i]] ?? BASE_COLORS.N));
        dummy.scale.setScalar(0.75);
        dummy.updateMatrix();
        backboneRef.current.setMatrixAt(i * 2 + k, dummy.matrix);
        backboneRef.current.setColorAt(i * 2 + k, colorTmp.set('#7dd3fc'));
      }
    }
    rungsRef.current.instanceMatrix.needsUpdate = true;
    baseSpheresRef.current.instanceMatrix.needsUpdate = true;
    backboneRef.current.instanceMatrix.needsUpdate = true;
    if (rungsRef.current.instanceColor) rungsRef.current.instanceColor.needsUpdate = true;
    if (baseSpheresRef.current.instanceColor) baseSpheresRef.current.instanceColor.needsUpdate = true;
    if (backboneRef.current.instanceColor) backboneRef.current.instanceColor.needsUpdate = true;
  }, [bases, rungCount, turnRate, rise, radius, highlight, highlightColor, bandStart, bandEnd, dummy, colorTmp]);

  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y += delta * spin;
  });

  return (
    <group ref={group}>
      <instancedMesh ref={rungsRef} args={[undefined, undefined, rungCount]}>
        <cylinderGeometry args={[0.09, 0.09, radius * 2, 6]} />
        <meshStandardMaterial
          transparent={!Number.isFinite(opacity) || opacity < 1}
          opacity={opacity}
          emissiveIntensity={0.4}
        />
      </instancedMesh>

      <instancedMesh ref={baseSpheresRef} args={[undefined, undefined, rungCount * 2]}>
        <sphereGeometry args={[0.34, 16, 16]} />
        <meshStandardMaterial
          emissive="#ffffff"
          emissiveIntensity={0.25}
          roughness={0.3}
          metalness={0.1}
          transparent={opacity < 1}
          opacity={opacity}
        />
      </instancedMesh>

      <instancedMesh ref={backboneRef} args={[undefined, undefined, rungCount * 2]}>
        <sphereGeometry args={[0.24, 12, 12]} />
        <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={0.7} roughness={0.2} />
      </instancedMesh>
    </group>
  );
}
