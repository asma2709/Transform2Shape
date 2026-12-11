import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, AlertTriangle } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import ModelViewer from '../components/ModelViewer';
import DownloadSection from '../components/DownloadSection';
import {
  getProject,
  getModelUrl,
  fetchAuthenticatedBlobUrl,
} from '../services/api';

export default function ProjectDetails() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [imageBlobUrl, setImageBlobUrl] = useState('');
  const [modelBlobUrl, setModelBlobUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let createdImg = '';
    let createdModel = '';

    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await getProject(projectId);
        if (!active) return;
        setProject(data);

        if (data.original_image_url) {
          try {
            const imgUrl = await fetchAuthenticatedBlobUrl(data.original_image_url);
            if (active) {
              createdImg = imgUrl;
              setImageBlobUrl(imgUrl);
            } else {
              URL.revokeObjectURL(imgUrl);
            }
          } catch {
            // Keep view functional if image preview fails
          }
        }

        if (data.generation_status === 'completed' && data.latest_job_id) {
          const glbUrl = await fetchAuthenticatedBlobUrl(getModelUrl(data.latest_job_id));
          if (active) {
            createdModel = glbUrl;
            setModelBlobUrl(glbUrl);
          } else {
            URL.revokeObjectURL(glbUrl);
          }
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
      if (createdImg) URL.revokeObjectURL(createdImg);
      if (createdModel) URL.revokeObjectURL(createdModel);
    };
  }, [projectId]);

  return (
    <div className="min-h-screen bg-[#F5EFE6] bg-grid-pattern text-[#2C1E17]">
      <AppNavbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A362B] hover:text-[#604638]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Projects
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 py-16 text-xs text-[#6E5649]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#604638]" />
            Loading project...
          </div>
        ) : error ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] p-4 text-xs text-[#9E3A33]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
            <span>{error}</span>
          </div>
        ) : project ? (
          <>
            <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5">
              <h1 className="text-xl font-bold text-[#2C1E17]">{project.project_name}</h1>
              <p className="mt-1 text-xs text-[#6E5649]">
                Created {new Date(project.created_at).toLocaleString()} · Status:{' '}
                <span className="capitalize text-[#604638]">{project.generation_status}</span>
              </p>
              {project.error_message && (
                <p className="mt-2 text-xs text-[#9E3A33]">{project.error_message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5 lg:col-span-5">
                <h2 className="mb-3 text-base font-semibold text-[#2C1E17]">Original Image</h2>
                {imageBlobUrl ? (
                  <img
                    src={imageBlobUrl}
                    alt={project.project_name}
                    className="max-h-72 w-full rounded-xl bg-[#EFE7DC] object-contain p-2"
                  />
                ) : (
                  <div className="flex h-56 items-center justify-center rounded-xl bg-[#FAF4EC]/75 text-xs text-[#8C7466]">
                    Image preview unavailable
                  </div>
                )}

                {project.object_description && (
                  <p className="mt-4 text-xs leading-relaxed text-[#4A362B]">
                    {project.object_description}
                  </p>
                )}
              </div>

              <div className="lg:col-span-7">
                <ModelViewer modelUrl={modelBlobUrl} status={project.generation_status} />
              </div>
            </div>

            <DownloadSection jobId={project.latest_job_id} status={project.generation_status} />
          </>
        ) : null}
      </main>
    </div>
  );
}
