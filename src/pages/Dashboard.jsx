import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusSquare,
  FolderKanban,
  CheckCircle2,
  Clock,
  ArrowRight,
  Loader2,
  AlertTriangle,
  Box,
} from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import { useAuth } from '../context/AuthContext';
import { listProjects } from '../services/api';

export default function Dashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const displayName = user?.user_metadata?.full_name || user?.email || 'Creator';

  useEffect(() => {
    let mounted = true;
    listProjects(1, 50)
      .then((data) => {
        if (!mounted) return;
        setProjects(data?.items || []);
        setTotal(data?.total || 0);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const completedCount = projects.filter((p) => p.generation_status === 'completed').length;
  const activeCount = projects.filter((p) =>
    ['queued', 'processing'].includes(p.generation_status)
  ).length;
  const recentProjects = projects.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#070B14] bg-grid-pattern text-slate-100">
      <AppNavbar />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome Banner */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-6 shadow-xl sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-white">Welcome back, {displayName}</h1>
            <p className="mt-1 text-sm text-slate-400">
              Upload a 2D object photo to generate, inspect, and export a 3D GLB model.
            </p>
          </div>
          <Link
            to="/create"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-blue-500"
          >
            <PlusSquare className="h-4 w-4" />
            Create New 3D Model
          </Link>
        </section>

        {/* Real Statistics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Total Projects</span>
              <FolderKanban className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{loading ? '—' : total}</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Completed Models</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {loading ? '—' : completedCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Active Jobs</span>
              <Clock className="h-4 w-4 text-blue-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{loading ? '—' : activeCount}</p>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Recent Projects / Empty State */}
        <section className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-6 shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recent Projects</h2>
            {projects.length > 0 && (
              <Link
                to="/projects"
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-400" />
              Loading your projects...
            </div>
          ) : recentProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-slate-900/40 px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-400">
                <Box className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-white">No 3D models generated yet</h3>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Upload a clean JPG or PNG photo of a single object to start your first AI 3D
                reconstruction.
              </p>
              <Link
                to="/create"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-md shadow-cyan-500/20"
              >
                Create Your First Model
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {recentProjects.map((project) => (
                <div
                  key={project.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{project.project_name}</p>
                    <p className="text-xs text-slate-400">
                      {new Date(project.created_at).toLocaleString()} · Status:{' '}
                      <span className="capitalize text-cyan-300">{project.generation_status}</span>
                    </p>
                  </div>
                  <Link
                    to={`/projects/${project.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                  >
                    Open Project
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
