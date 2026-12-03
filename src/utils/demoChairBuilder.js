import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

/**
 * Build a procedural modern walnut-and-leather armchair using Three.js geometry.
 * Returns a THREE.Group ready for GLB export or scene rendering.
 */
export function buildDemoChairGroup() {
  const chair = new THREE.Group();
  chair.name = 'ModernArmchair';

  const woodMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7c5841'),
    roughness: 0.48,
    metalness: 0.08,
  });

  const leatherMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f242d'),
    roughness: 0.55,
    metalness: 0.12,
  });

  const footCapMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111318'),
    roughness: 0.7,
    metalness: 0.2,
  });

  // 1. Seat cushion (contoured rounded box via ExtrudeGeometry)
  const seatW = 0.74;
  const seatD = 0.68;
  const radius = 0.1;
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-seatW / 2 + radius, -seatD / 2);
  seatShape.lineTo(seatW / 2 - radius, -seatD / 2);
  seatShape.quadraticCurveTo(seatW / 2, -seatD / 2, seatW / 2, -seatD / 2 + radius);
  seatShape.lineTo(seatW / 2, seatD / 2 - radius);
  seatShape.quadraticCurveTo(seatW / 2, seatD / 2, seatW / 2 - radius, seatD / 2);
  seatShape.lineTo(-seatW / 2 + radius, seatD / 2);
  seatShape.quadraticCurveTo(-seatW / 2, seatD / 2, -seatW / 2, seatD / 2 - radius);
  seatShape.lineTo(-seatW / 2, -seatD / 2 + radius);
  seatShape.quadraticCurveTo(-seatW / 2, -seatD / 2, -seatW / 2 + radius, -seatD / 2);

  const cushionGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 4,
  });
  cushionGeo.rotateX(Math.PI / 2);
  const cushion = new THREE.Mesh(cushionGeo, leatherMaterial);
  cushion.position.set(0, 0.08, 0.02);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  chair.add(cushion);

  // Wooden under-seat frame
  const frameGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  frameGeo.rotateX(Math.PI / 2);
  const seatFrame = new THREE.Mesh(frameGeo, woodMaterial);
  seatFrame.position.set(0, 0.01, 0.02);
  seatFrame.scale.set(1.03, 1, 1.03);
  seatFrame.castShadow = true;
  seatFrame.receiveShadow = true;
  chair.add(seatFrame);

  // 2. Curved wrap-around backrest + integrated armrests
  const backrestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.4, 0.03, 0.28),
    new THREE.Vector3(-0.42, 0.34, 0.22),
    new THREE.Vector3(-0.36, 0.56, -0.02),
    new THREE.Vector3(-0.22, 0.68, -0.26),
    new THREE.Vector3(0, 0.72, -0.34),
    new THREE.Vector3(0.22, 0.68, -0.26),
    new THREE.Vector3(0.36, 0.56, -0.02),
    new THREE.Vector3(0.42, 0.34, 0.22),
    new THREE.Vector3(0.4, 0.03, 0.28),
  ]);
  const railGeo = new THREE.TubeGeometry(backrestCurve, 64, 0.034, 16, false);
  const railMesh = new THREE.Mesh(railGeo, woodMaterial);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  chair.add(railMesh);

  // Sculpted upper backrest panel
  const backPanelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.3, 0.61, -0.14),
    new THREE.Vector3(-0.18, 0.67, -0.27),
    new THREE.Vector3(0, 0.69, -0.33),
    new THREE.Vector3(0.18, 0.67, -0.27),
    new THREE.Vector3(0.3, 0.61, -0.14),
  ]);
  const backPanelGeo = new THREE.TubeGeometry(backPanelCurve, 32, 0.055, 12, false);
  backPanelGeo.scale(1, 1.45, 0.55);
  const backPanel = new THREE.Mesh(backPanelGeo, woodMaterial);
  backPanel.position.y = -0.27;
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  chair.add(backPanel);

  // Rear backrest-to-seat support struts (left & right)
  for (const side of [-1, 1]) {
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.26, 0.62, -0.21),
      new THREE.Vector3(side * 0.28, 0.34, -0.24),
      new THREE.Vector3(side * 0.3, 0.0, -0.22),
    ]);
    const strutGeo = new THREE.TubeGeometry(strutCurve, 16, 0.024, 12, false);
    const strut = new THREE.Mesh(strutGeo, woodMaterial);
    strut.castShadow = true;
    chair.add(strut);
  }

  // 3. Four tapered splayed wooden legs + floor caps
  const legSpecs = [
    { top: [-0.39, 0.02, 0.28], bottom: [-0.41, -0.68, 0.32] }, // Front-left
    { top: [0.39, 0.02, 0.28], bottom: [0.41, -0.68, 0.32] }, // Front-right
    { top: [-0.31, 0.0, -0.22], bottom: [-0.37, -0.68, -0.33] }, // Back-left
    { top: [0.31, 0.0, -0.22], bottom: [0.37, -0.68, -0.33] }, // Back-right
  ];

  for (const { top, bottom } of legSpecs) {
    const start = new THREE.Vector3(...top);
    const end = new THREE.Vector3(...bottom);
    const length = start.distanceTo(end);

    const legGeo = new THREE.CylinderGeometry(0.026, 0.017, length, 16);
    const leg = new THREE.Mesh(legGeo, woodMaterial);
    leg.position.copy(start).add(end).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      end.clone().sub(start).normalize()
    );
    leg.castShadow = true;
    leg.receiveShadow = true;
    chair.add(leg);

    const capGeo = new THREE.CylinderGeometry(0.018, 0.016, 0.02, 16);
    const cap = new THREE.Mesh(capGeo, footCapMaterial);
    cap.position.copy(end);
    chair.add(cap);
  }

  return chair;
}

/**
 * Export the procedural 3D chair to a valid binary GLB Blob and object URL.
 */
export function exportDemoChairGLB() {
  return new Promise((resolve, reject) => {
    const chairGroup = buildDemoChairGroup();
    const exporter = new GLTFExporter();

    exporter.parse(
      chairGroup,
      (result) => {
        if (!(result instanceof ArrayBuffer)) {
          reject(new Error('GLTFExporter did not return binary GLB data.'));
          return;
        }
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        resolve({ blob, url });
      },
      (error) => {
        reject(error instanceof Error ? error : new Error('Failed to export demo chair GLB.'));
      },
      { binary: true }
    );
  });
}
