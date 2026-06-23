import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const PARTICLE_COUNT = 600;

function Particles() {
  const meshRef = useRef<THREE.Points>(null!);

  const [positions, colors, sizes] = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Spread particles in a wide area
      positions[i * 3] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 15;

      // Color palette: indigo, purple, cyan, rose (matching the design)
      const colorChoice = Math.random();
      if (colorChoice < 0.35) {
        // Indigo
        colors[i * 3] = 0.39;
        colors[i * 3 + 1] = 0.4;
        colors[i * 3 + 2] = 0.95;
      } else if (colorChoice < 0.6) {
        // Purple
        colors[i * 3] = 0.66;
        colors[i * 3 + 1] = 0.33;
        colors[i * 3 + 2] = 0.97;
      } else if (colorChoice < 0.8) {
        // Cyan
        colors[i * 3] = 0.06;
        colors[i * 3 + 1] = 0.73;
        colors[i * 3 + 2] = 0.8;
      } else {
        // Rose / warm accent
        colors[i * 3] = 0.96;
        colors[i * 3 + 1] = 0.25;
        colors[i * 3 + 2] = 0.37;
      }

      sizes[i] = Math.random() * 2.5 + 0.5;
    }

    return [positions, colors, sizes];
  }, []);

  useFrame((state) => {
    if (!meshRef.current) return;
    const time = state.clock.getElapsedTime();
    const positionArray = meshRef.current.geometry.attributes.position.array as Float32Array;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      // Gentle floating motion
      positionArray[i3 + 1] += Math.sin(time * 0.3 + i * 0.1) * 0.002;
      positionArray[i3] += Math.cos(time * 0.2 + i * 0.05) * 0.001;
    }

    meshRef.current.geometry.attributes.position.needsUpdate = true;
    meshRef.current.rotation.y = time * 0.02;
  });

  return (
    <points ref={meshRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
          count={PARTICLE_COUNT}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-color"
          args={[colors, 3]}
          count={PARTICLE_COUNT}
          array={colors}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-size"
          args={[sizes, 1]}
          count={PARTICLE_COUNT}
          array={sizes}
          itemSize={1}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.08}
        vertexColors
        transparent
        opacity={0.6}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export const ParticleBackground: React.FC = () => {
  return (
    <div className="particle-canvas">
      <Canvas
        camera={{ position: [0, 0, 8], fov: 60 }}
        dpr={[1, 1.5]}
        gl={{ antialias: false, alpha: true }}
        style={{ background: 'transparent' }}
      >
        <Particles />
      </Canvas>
    </div>
  );
};

export default ParticleBackground;
