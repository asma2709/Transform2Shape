import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Trash2,
  Eye,
  Download,
  Loader2,
  PlusSquare,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import {
  listProjects,
  deleteProject,
  downloadModelFile,
  fetchAuthenticatedBlobUrl,
} from '../services/api';

function ProjectThumbnail({ imageUrl, alt }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    let createdUrl = '';
    if (!imageUrl) return;

    fetchAuthenticatedBlobUrl(imageUrl)
      .then((blobUrl) => {
        if (!active) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setSrc(blobUrl);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [imageUrl]);

  if (!src) {
    return (
      <div className="flex h-36 w-full items-center justify-center rounded-xl bg-[#FAF4EC]/90 text-xs text-[#8C7466]">
        No Preview
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="h-36 w-full rounded-xl bg-[#EFE7DC] object-contain p-2"
    />
  );
}

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 9;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadPage = async (targetPage) => {
    setLoading(true);
    setError('');
    try {
      const data = await listProjects(targetPage, pageSize);
      setProjects(data?.items || []);
      setTotal(data?.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPage(page);
  }, [page]);

  const handleDelete = async (projectId) => {
    setBusyId(projectId);
    try {
      await deleteProject(projectId);
      await loadPage(page);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleDownload = async (project) => {
    if (!project.latest_job_id) return;
    setBusyId(project.id);
    try {
      await downloadModelFile(
        project.latest_job_id,
        `${project.project_name || 'model'}.glb`,
        'glb'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="min-h-screen bg-[#F5EFE6] bg-grid-pattern text-[#2C1E17]">
      <AppNavbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#2C1E17]">My Projects</h1>
            <p className="mt-1 text-sm text-[#6E5649]">
              View, reopen, download, or delete your generated 3D model projects.
            </p>
          </div>
          <Link
            to="/create"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-4 py-2.5 text-xs font-semibold text-[#FFFDF9] shadow-md shadow-[#604638]/15"
          >
            <PlusSquare className="h-4 w-4" />
            New 3D Model
          </Link>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] p-4 text-xs text-[#9E3A33]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 py-16 text-xs text-[#6E5649]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#604638]" />
            Loading projects...
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#604638]/20 bg-[#FFFDF9]/70 px-6 py-16 text-center">
            <FolderKanban className="mb-3 h-8 w-8 text-[#604638]" />
            <h2 className="text-base font-semibold text-[#2C1E17]">No projects found</h2>
            <p className="mt-1 max-w-md text-xs text-[#6E5649]">
              Upload your first object image to create a 3D reconstruction project.
            </p>
            <Link
              to="/create"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-xs font-semibold text-[#FFFDF9]"
            >
              Create Your First Model
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => {
                const isCompleted =
                  project.generation_status === 'completed' && Boolean(project.latest_job_id);
                return (
                  <div
                    key={project.id}
                    className="flex flex-col rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-4 shadow-xl"
                  >
                    <ProjectThumbnail
                      imageUrl={project.original_image_url}
                      alt={project.project_name}
                    />

                    <div className="mt-3 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-[#2C1E17]">
                          {project.project_name}
                        </h3>
                        <span className="shrink-0 rounded-full border border-[#604638]/20 bg-[#E8DDD0] px-2 py-0.5 text-[10px] font-medium capitalize text-[#604638]">
                          {project.generation_status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E5649]">
                        {new Date(project.created_at).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-[#8C7466]">
                        Export: {isCompleted ? 'GLB / OBJ / STL' : 'Pending generation'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-[#604638]/15 pt-3">
                      <Link
                        to={`/projects/${project.id}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#604638]/20 bg-[#E8DDD0]/80 px-3 py-1.5 text-xs font-medium text-[#2C1E17] hover:border-[#C49A78] hover:text-[#604638]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </Link>

                      <button
                        type="button"
                        disabled={!isCompleted || busyId === project.id}
                        onClick={() => handleDownload(project)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#C49A78]/50 bg-[#C49A78]/15 px-3 py-1.5 text-xs font-medium text-[#604638] hover:bg-[#C49A78]/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Download className="h-3.5 w-3.5" />
                        GLB
                      </button>

                      <button
                        type="button"
                        disabled={busyId === project.id}
                        onClick={() => handleDelete(project.id)}
                        aria-label="Delete project"
                        className="inline-flex items-center justify-center rounded-lg border border-[#604638]/20 bg-[#E8DDD0]/80 p-1.5 text-[#6E5649] hover:border-[#9E3A33]/50 hover:text-[#9E3A33] disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#604638]/20 bg-[#FAF4EC] px-3 py-1.5 text-xs text-[#4A362B] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <span className="text-xs text-[#6E5649]">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#604638]/20 bg-[#FAF4EC] px-3 py-1.5 text-xs text-[#4A362B] disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
