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
            color="#604638"
            wireframe
            emissive="#C49A78"
            emissiveIntensity={0.22}
          />
        </mesh>

        <mesh ref={innerRef}>
          <octahedronGeometry args={[0.78, 0]} />
          <meshStandardMaterial
            color="#C49A78"
            metalness={0.65}
            roughness={0.28}
            emissive="#604638"
            emissiveIntensity={0.2}
          />
        </mesh>
      </group>
    </Float>
  );
}

export default function HeroVisual() {
  return (
    <div className="relative h-[280px] w-full overflow-hidden rounded-2xl border border-[#604638]/15 bg-gradient-to-br from-[#FFFDF9] to-[#EDE3D5] shadow-inner sm:h-[320px]">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#C49A78]/15 via-transparent to-[#604638]/10" />
      <Canvas camera={{ position: [0, 0, 4.2], fov: 42 }} dpr={[1, 2]}>
        <ambientLight intensity={0.85} />
        <directionalLight position={[4, 5, 4]} intensity={1.35} color="#FFF4E6" />
        <directionalLight position={[-4, -3, -2]} intensity={0.75} color="#C49A78" />
        <GeometricMesh />
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.8} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-[#604638]/15 bg-[#FFFDF9]/90 px-2.5 py-1 text-[11px] font-medium text-[#604638] backdrop-blur-xs">
        Drag to rotate 3D preview
      </div>
    </div>
  );
}
