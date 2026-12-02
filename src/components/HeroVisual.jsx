import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls } from '@react-three/drei';

function GeometricMesh() {
  const outerRef = useRef(null);
  const innerRef = useRef(null);

  useFrame((_, delta) => {
    if (outerRef.current) {
      outerRef.current.rotation.y += delta * 0.25;
      outerRef.current.rotation.x += delta * 0.1;
    }
    if (innerRef.current) {
      innerRef.current.rotation.y -= delta * 0.35;
    }
  });

  return (
    <Float speed={1.8} rotationIntensity={0.35} floatIntensity={0.6}>
      <group>
        <mesh ref={outerRef}>
          <icosahedronGeometry args={[1.35, 1]} />
          <meshStandardMaterial
            color="#06b6d4"
            wireframe
            emissive="#0891b2"
            emissiveIntensity={0.45}
          />
        </mesh>

        <mesh ref={innerRef}>
          <octahedronGeometry args={[0.78, 0]} />
          <meshStandardMaterial
            color="#3b82f6"
            metalness={0.75}
            roughness={0.2}
            emissive="#1d4ed8"
            emissiveIntensity={0.35}
          />
        </mesh>
      </group>
    </Float>
  );
}

export default function HeroVisual() {
  return (
    <div className="relative h-[280px] w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-[#070C18]/90 shadow-inner sm:h-[320px]">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-cyan-500/10 via-transparent to-blue-600/10" />
      <Canvas camera={{ position: [0, 0, 4.2], fov: 42 }} dpr={[1, 2]}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[4, 5, 4]} intensity={1.4} color="#38bdf8" />
        <directionalLight position={[-4, -3, -2]} intensity={0.8} color="#3b82f6" />
        <GeometricMesh />
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.8} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 backdrop-blur-xs">
        Drag to rotate 3D preview
      </div>
    </div>
  );
}
