import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ScanSearch,
  Box,
  Palette,
  Eye,
  DownloadCloud,
  FolderKanban,
  UploadCloud,
  Cpu,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import HeroVisual from '../components/HeroVisual';
import FeedbackForm from '../components/FeedbackForm';
import ToastNotification from '../components/ToastNotification';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    title: 'AI Image Recognition',
    description:
      'Extracts visual dimensions, dominant color palettes, lighting balance, and surface detail from uploaded photos.',
    icon: ScanSearch,
  },
  {
    title: 'AI 3D Reconstruction',
    description:
      'Converts a single 2D object image into a real 3D mesh using a pretrained TripoSR reconstruction pipeline.',
    icon: Box,
  },
  {
    title: 'Smart Texture Generation',
    description:
      'Preserves object colors and material appearance produced by the AI model directly inside the GLB output.',
    icon: Palette,
  },
  {
    title: 'Interactive 3D Viewer',
    description:
      'Inspect every angle in real time with orbit rotation, zoom, pan, camera reset, and fullscreen studio mode.',
    icon: Eye,
  },
  {
    title: '3D Model Export',
    description:
      'Download validated binary GLB assets with textures, plus OBJ and STL geometry exports when ready.',
    icon: DownloadCloud,
  },
  {
    title: 'Project Management',
    description:
      'Save generated models to your account history, reopen previous 3D projects, and manage exports anytime.',
    icon: FolderKanban,
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Upload Image',
    description: 'Drag and drop a JPG or PNG object photo with clear foreground separation.',
    icon: UploadCloud,
  },
  {
    step: '02',
    title: 'AI Processing',
    description: 'Backend validates, analyzes, and prepares your image for 3D inference.',
    icon: Cpu,
  },
  {
    step: '03',
    title: '3D Model Generation',
    description: 'Pretrained AI reconstructs 3D geometry and preserves surface color data.',
    icon: Layers,
  },
  {
    step: '04',
    title: 'Preview and Download',
    description: 'Inspect the GLB in the Three.js studio and export your 3D asset.',
    icon: CheckCircle2,
  },
];

export default function Home() {
  const { user } = useAuth();
  const [toast, setToast] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  return (
    <div id="top" className="min-h-screen bg-[#070B14] bg-grid-pattern text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-b from-[#0E1629] to-[#090E1B] px-6 py-10 shadow-2xl sm:px-10 lg:py-14">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-blue-600/10 blur-3xl" />

          <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="text-center lg:col-span-7 lg:text-left">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-medium text-cyan-300">
                <span>ISAII INNOVEX &apos;26 · Problem Statement CS-02</span>
                <span className="text-cyan-500/60">|</span>
                <span>Sponsored by SimplyOne</span>
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
                Turn Any Image Into a{' '}
                <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                  3D Model
                </span>
              </h1>

              <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base lg:mx-0">
                Transform your 2D images into detailed, interactive 3D models using AI. Upload,
                generate, preview, and export — all in one place.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
                <Link
                  to={user ? '/create' : '/signup'}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/25 transition-all hover:from-cyan-400 hover:to-blue-500"
                >
                  Start Creating
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-6 py-3 text-sm font-semibold text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                >
                  Explore Features
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <HeroVisual />
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="mt-16">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              End-to-End Image-to-3D Pipeline
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
              Built for rapid prototyping, 3D asset inspection, and reliable GLB export.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ title, description, icon: Icon }) => (
              <div
                key={title}
                className="rounded-2xl border border-slate-800/90 bg-[#0D1322]/85 p-6 transition-colors hover:border-cyan-500/35"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mt-16">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">How It Works</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
              Four streamlined stages from a single 2D photo to an interactive 3D mesh.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map(({ step, title, description, icon: Icon }) => (
              <div
                key={step}
                className="rounded-2xl border border-slate-800/90 bg-[#0D1322]/85 p-5 transition-colors hover:border-cyan-500/30"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    STEP {step}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-white">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* About Section */}
        <section
          id="about"
          className="mt-16 rounded-2xl border border-slate-800/90 bg-[#0D1322]/85 p-6 sm:p-8"
        >
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <h2 className="text-xl font-bold text-white">About Transform2Shape</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Transform2Shape is developed for ISAII INNOVEX &apos;26 (Problem Statement CS-02,
                sponsored by SimplyOne). It combines a React Three Fiber studio, FastAPI
                orchestration, Supabase authentication and project persistence, and pretrained
                single-image 3D reconstruction (TripoSR) into a unified workflow.
              </p>
            </div>
            <div className="flex justify-start lg:col-span-4 lg:justify-end">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-5 py-2.5 text-sm font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20"
              >
                {user ? 'Open Dashboard' : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <div className="mt-12">
          <FeedbackForm onNotify={showToast} />
        </div>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#060911] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p>Transform2Shape — AI-Powered Image to 3D Model Generation</p>
          <p>ISAII INNOVEX &apos;26 · CS-02 · Sponsored by SimplyOne</p>
        </div>
      </footer>

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
