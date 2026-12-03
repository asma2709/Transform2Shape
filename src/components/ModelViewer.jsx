import { Component, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  Center,
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  OrbitControls,
  useGLTF,
} from '@react-three/drei';
import { Box, RotateCcw, Loader2, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';

const INITIAL_CAMERA_POSITION = [2.6, 1.8, 2.6];

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Failed to load or parse the generated GLB model.',
    };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error) {
    if (this.props.onError) {
      this.props.onError(error?.message || 'Failed to load the 3D model.');
    }
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function LoadedGLBModel({ url, onLoaded }) {
  const gltf = useGLTF(url);

  useEffect(() => {
    if (gltf?.scene && onLoaded) {
      onLoaded();
    }
  }, [gltf, onLoaded]);

  return (
    <Center>
      <primitive object={gltf.scene} />
    </Center>
  );
}

export default function ModelViewer({ modelUrl, status, isDemoMode = false }) {
  const controlsRef = useRef(null);
  const viewerContainerRef = useRef(null);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelLoadError, setModelLoadError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (modelUrl) {
      setModelLoading(true);
      setModelLoadError('');
    } else {
      setModelLoading(false);
      setModelLoadError('');
    }
  }, [modelUrl]);

  const handleModelLoaded = useCallback(() => {
    setModelLoading(false);
    setModelLoadError('');
  }, []);

  const handleToggleFullscreen = async () => {
    const container = viewerContainerRef.current;
    if (!container) return;

    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection if blocked by browser policy
    }
  };

  const handleResetCamera = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.object.position.set(...INITIAL_CAMERA_POSITION);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5 shadow-xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-white">
              {isDemoMode ? 'Demo 3D Preview' : '3. Interactive 3D Preview'}
            </h2>
            {isDemoMode && modelUrl && (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                Prototype Sample
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Drag to rotate · Scroll to zoom · Right-click to pan
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetCamera}
            disabled={!modelUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Camera
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            disabled={!modelUrl}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </>
            )}
          </button>
        </div>
      </div>

      <div
        ref={viewerContainerRef}
        className="relative min-h-[380px] flex-1 overflow-hidden rounded-xl border border-slate-800 bg-[#080D18] lg:min-h-[460px]"
      >
        {!modelUrl ? (
          <div className="flex h-full min-h-[380px] flex-col items-center justify-center px-6 text-center lg:min-h-[460px]">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700/80 bg-slate-900/90 text-cyan-400">
              {status === 'uploading' || status === 'queued' || status === 'processing' ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <Box className="h-7 w-7" />
              )}
            </div>
            <h3 className="text-sm font-semibold text-slate-200">
              {status === 'uploading' || status === 'queued' || status === 'processing'
                ? 'AI Reconstruction in Progress'
                : 'No 3D Model Generated Yet'}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
              {status === 'uploading' || status === 'queued' || status === 'processing'
                ? 'Your uploaded image is being reconstructed into a textured 3D mesh. The GLB model will render here automatically once ready.'
                : 'Upload an object image and click "Generate 3D Model" to view the AI-reconstructed GLB asset here.'}
            </p>
          </div>
        ) : (
          <>
            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{ position: INITIAL_CAMERA_POSITION, fov: 45, near: 0.05, far: 100 }}
              className="h-full w-full"
            >
              <color attach="background" args={['#080D18']} />
              <ambientLight intensity={0.65} />
              <directionalLight position={[5, 8, 5]} intensity={1.3} castShadow />
              <directionalLight position={[-5, 4, -5]} intensity={0.5} color="#38bdf8" />
              <Environment resolution={256}>
                <Lightformer
                  form="rect"
                  intensity={2}
                  position={[0, 5, -3]}
                  scale={[10, 4, 1]}
                  target={[0, 0, 0]}
                />
                <Lightformer
                  form="rect"
                  intensity={1.5}
                  color="#38bdf8"
                  position={[-5, 2, 2]}
                  scale={[6, 4, 1]}
                  target={[0, 0, 0]}
                />
                <Lightformer
                  form="rect"
                  intensity={1.2}
                  color="#e2e8f0"
                  position={[5, 2, 2]}
                  scale={[6, 4, 1]}
                  target={[0, 0, 0]}
                />
              </Environment>

              <ModelErrorBoundary
                resetKey={modelUrl}
                onError={(msg) => {
                  setModelLoading(false);
                  setModelLoadError(msg);
                }}
              >
                <Suspense fallback={null}>
                  <LoadedGLBModel url={modelUrl} onLoaded={handleModelLoaded} />
                </Suspense>
              </ModelErrorBoundary>

              <ContactShadows
                position={[0, -0.85, 0]}
                opacity={0.45}
                scale={8}
                blur={2.2}
                far={4}
              />
              <Grid
                position={[0, -0.86, 0]}
                args={[12, 12]}
                cellSize={0.5}
                cellThickness={0.6}
                cellColor="#1e293b"
                sectionSize={2}
                sectionThickness={1}
                sectionColor="#0e7490"
                fadeDistance={14}
                infiniteGrid
              />

              <OrbitControls
                ref={controlsRef}
                makeDefault
                enableDamping
                dampingFactor={0.08}
                minDistance={0.8}
                maxDistance={12}
              />
            </Canvas>

            {modelLoading && !modelLoadError && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#080D18]/80 backdrop-blur-xs">
                <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
                <p className="mt-2.5 text-xs font-medium text-slate-200">
                  Loading generated GLB model...
                </p>
              </div>
            )}

            {modelLoadError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#080D18]/90 px-6 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-rose-300">Unable to Load 3D Model</p>
                <p className="mt-1 max-w-md text-xs text-rose-200/80">{modelLoadError}</p>
              </div>
            )}
          </>
        )}
      </div>

      {isDemoMode && modelUrl && (
        <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 text-xs text-amber-200/90">
          This is a sample 3D model generated for prototype demonstration. Actual image-to-3D
          reconstruction will be integrated in a future version.
        </p>
      )}
    </div>
  );
}
