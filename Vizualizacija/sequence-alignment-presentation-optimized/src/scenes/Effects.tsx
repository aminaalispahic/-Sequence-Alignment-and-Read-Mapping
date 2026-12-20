import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// Subtle particle field + soft lights to give depth to the 3D scene.
export function Particles({ count = 900 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 8 + Math.random() * 35;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      arr[i * 3 + 1] = (Math.random() - 0.5) * 60;
      arr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    return arr;
  }, [count]);

  useFrame((_, d) => {
    if (ref.current) {
      ref.current.rotation.y += d * 0.01;
      ref.current.rotation.x = Math.sin(performance.now() / 9000) * 0.05;
    }
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.09} color="#38bdf8" transparent opacity={0.45} sizeAttenuation depthWrite={false} />
    </points>
  );
}

export function SceneLights() {
  return (
    <>
      <ambientLight intensity={0.35} />
      <pointLight position={[10, 12, 8]} intensity={80} color="#7dd3fc" />
      <pointLight position={[-12, -8, -6]} intensity={50} color="#a78bfa" />
      <pointLight position={[0, 0, 14]} intensity={40} color="#f0f9ff" />
    </>
  );
}
