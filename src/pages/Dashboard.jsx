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
    <div className="min-h-screen bg-[#F5EFE6] bg-grid-pattern text-[#2C1E17]">
      <AppNavbar />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome Banner */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-6 shadow-xl sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#2C1E17]">Welcome back, {displayName}</h1>
            <p className="mt-1 text-sm text-[#6E5649]">
              Upload a 2D object photo to generate, inspect, and export a 3D GLB model.
            </p>
          </div>
          <Link
            to="/create"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-lg shadow-[#604638]/15 transition-all hover:from-[#4D372B] hover:to-[#604638]"
          >
            <PlusSquare className="h-4 w-4" />
            Create New 3D Model
          </Link>
        </section>

        {/* Real Statistics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#6E5649]">
              <span>Total Projects</span>
              <FolderKanban className="h-4 w-4 text-[#604638]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#2C1E17]">{loading ? '—' : total}</p>
          </div>

          <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#6E5649]">
              <span>Completed Models</span>
              <CheckCircle2 className="h-4 w-4 text-[#2F6B4F]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#2C1E17]">
              {loading ? '—' : completedCount}
            </p>
          </div>

          <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#6E5649]">
              <span>Active Jobs</span>
              <Clock className="h-4 w-4 text-[#604638]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#2C1E17]">{loading ? '—' : activeCount}</p>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] p-4 text-xs text-[#9E3A33]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
            <span>{error}</span>
          </div>
        )}

        {/* Recent Projects / Empty State */}
        <section className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-6 shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#2C1E17]">Recent Projects</h2>
            {projects.length > 0 && (
              <Link
                to="/projects"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#604638] hover:text-[#604638]"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#6E5649]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#604638]" />
              Loading your projects...
            </div>
          ) : recentProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#604638]/20 bg-[#FAF4EC]/60 px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C49A78]/35 bg-[#C49A78]/15 text-[#604638]">
                <Box className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-[#2C1E17]">No 3D models generated yet</h3>
              <p className="mt-1 max-w-md text-xs text-[#6E5649]">
                Upload a clean JPG or PNG photo of a single object to start your first AI 3D
                reconstruction.
              </p>
              <Link
                to="/create"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-xs font-semibold text-[#FFFDF9] shadow-md shadow-[#604638]/15"
              >
                Create Your First Model
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#604638]/12">
              {recentProjects.map((project) => (
                <div
                  key={project.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#2C1E17]">{project.project_name}</p>
                    <p className="text-xs text-[#6E5649]">
                      {new Date(project.created_at).toLocaleString()} · Status:{' '}
                      <span className="capitalize text-[#604638]">{project.generation_status}</span>
                    </p>
                  </div>
                  <Link
                    to={`/projects/${project.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#604638]/20 bg-[#E8DDD0]/80 px-3 py-1.5 text-xs font-medium text-[#2C1E17] transition-colors hover:border-[#C49A78] hover:text-[#604638]"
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
