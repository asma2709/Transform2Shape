import { HelpCircle } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';

const TIPS = [
  {
    title: 'Best Input Images',
    body: 'Use a clear JPG or PNG photo of a single centered object with good lighting and minimal background clutter.',
  },
  {
    title: 'Interactive 3D Controls',
    body: 'Left-drag to orbit, scroll to zoom, right-drag to pan, or use Reset Camera and Fullscreen in the 3D studio.',
  },
  {
    title: 'Export Formats (GLB vs. OBJ / STL)',
    body: 'GLB is the primary format and preserves surface colors/materials. OBJ exports mesh geometry, while STL is for 3D printing and does not preserve visual textures.',
  },
];

export default function Help() {
  return (
    <div className="min-h-screen bg-[#070B14] bg-grid-pattern text-slate-100">
      <AppNavbar />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-6 shadow-xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Help &amp; Usage Guide</h1>
              <p className="text-xs text-slate-400">
                Tips for getting the best 3D reconstruction results.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {TIPS.map((tip) => (
              <div
                key={tip.title}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <h2 className="text-sm font-semibold text-white">{tip.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{tip.body}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
