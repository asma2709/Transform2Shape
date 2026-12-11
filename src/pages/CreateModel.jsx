import { useCallback, useEffect, useRef, useState } from 'react';
import { ScanSearch } from 'lucide-react';
import Navbar from '../components/Navbar';
import AppNavbar from '../components/AppNavbar';
import { useAuth } from '../context/AuthContext';
import ImageUploader from '../components/ImageUploader';
import ProcessingStatus from '../components/ProcessingStatus';
import ModelViewer from '../components/ModelViewer';
import DownloadSection from '../components/DownloadSection';
import ToastNotification from '../components/ToastNotification';
import {
  uploadImage,
  generateModel,
  getGenerationStatus,
  getModelUrl,
  fetchAuthenticatedBlobUrl,
} from '../services/api';
import { exportDemoChairGLB } from '../utils/demoChairBuilder';

const POLL_INTERVAL_MS = 2000;
const IS_DEMO_MODE = (import.meta.env.VITE_DEMO_MODE ?? 'false').toLowerCase() === 'true';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function CreateModel() {
  const { user } = useAuth();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadedInfo, setUploadedInfo] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  const [status, setStatus] = useState('idle');
  const [currentStage, setCurrentStage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [jobId, setJobId] = useState(null);
  const [modelBlobUrl, setModelBlobUrl] = useState('');
  const [demoBlob, setDemoBlob] = useState(null);
  const [toast, setToast] = useState(null);

  const pollTimerRef = useRef(null);
  const activeRunIdRef = useRef(0);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((type, message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopPolling();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (modelBlobUrl) URL.revokeObjectURL(modelBlobUrl);
    };
  }, [modelBlobUrl]);

  const loadAuthenticatedModel = async (activeJobId, runId) => {
    const rawModelUrl = getModelUrl(activeJobId);
    if (!rawModelUrl) return;
    try {
      const blobUrl = await fetchAuthenticatedBlobUrl(rawModelUrl);
      if (activeRunIdRef.current !== runId) {
        URL.revokeObjectURL(blobUrl);
        return;
      }
      setModelBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return blobUrl;
      });
    } catch (err) {
      setErrorMessage(err.message);
      showToast('error', err.message);
    }
  };

  const handleFileSelect = async (file) => {
    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;
    stopPolling();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (modelBlobUrl) URL.revokeObjectURL(modelBlobUrl);

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setUploadedInfo(null);
    setAnalysis(null);
    setStatus('uploading');
    setCurrentStage('Image Uploaded');
    setStatusMessage('Uploading and analyzing chair image...');
    setErrorMessage('');
    setJobId(null);
    setModelBlobUrl('');
    setDemoBlob(null);

    try {
      const uploadResult = await uploadImage(file);
      if (activeRunIdRef.current !== runId) return;
      setUploadedInfo(uploadResult);
      if (uploadResult?.analysis) {
        setAnalysis(uploadResult.analysis);
        setCurrentStage('Image Analysed');
      }
      setStatus('idle');
      setStatusMessage('');
      showToast('info', `Analyzed "${file.name}". Ready to generate 3D model.`);
    } catch (error) {
      if (activeRunIdRef.current !== runId) return;
      if (IS_DEMO_MODE) {
        // In prototype demo mode, allow continuing even if backend analysis is offline
        setStatus('idle');
        setCurrentStage('Image Uploaded');
        setStatusMessage('');
        showToast('info', `Selected "${file.name}". Click Generate 3D Model to preview.`);
        return;
      }
      setStatus('failed');
      setStatusMessage('');
      setErrorMessage(error.message);
      showToast('error', error.message);
    }
  };

  const handleFileRemove = () => {
    activeRunIdRef.current += 1;
    stopPolling();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (modelBlobUrl) URL.revokeObjectURL(modelBlobUrl);

    setSelectedFile(null);
    setPreviewUrl('');
    setUploadedInfo(null);
    setAnalysis(null);
    setStatus('idle');
    setCurrentStage('');
    setStatusMessage('');
    setErrorMessage('');
    setJobId(null);
    setModelBlobUrl('');
    setDemoBlob(null);
  };

  const startStatusPolling = (activeJobId, runId) => {
    stopPolling();
    const startedAt = Date.now();
    const MAX_POLL_DURATION_MS = 10 * 60 * 1000;

    const pollOnce = async () => {
      if (activeRunIdRef.current !== runId) return;

      if (Date.now() - startedAt > MAX_POLL_DURATION_MS) {
        stopPolling();
        const timeoutMsg =
          '3D reconstruction timed out while waiting for the backend job. Please check the backend / AI worker and retry.';
        setStatus('failed');
        setStatusMessage('');
        setErrorMessage(timeoutMsg);
        showToast('error', timeoutMsg);
        return;
      }

      try {
        const data = await getGenerationStatus(activeJobId);
        if (activeRunIdRef.current !== runId) return;

        const rawStatus = (data?.status || '').toLowerCase();
        if (data?.current_stage) {
          setCurrentStage(data.current_stage);
        }

        if (rawStatus === 'completed' || rawStatus === 'succeeded' || rawStatus === 'done') {
          stopPolling();
          setStatus('completed');
          setCurrentStage('Completed');
          setStatusMessage(data?.message || '3D model reconstructed and ready.');
          await loadAuthenticatedModel(activeJobId, runId);
          showToast('success', '3D model generated and loaded in the studio.');
          return;
        }

        if (rawStatus === 'failed' || rawStatus === 'error') {
          stopPolling();
          setStatus('failed');
          setStatusMessage('');
          const errMsg =
            data?.error || data?.message || 'AI 3D reconstruction failed on the backend.';
          setErrorMessage(errMsg);
          showToast('error', errMsg);
          return;
        }

        if (rawStatus === 'queued' || rawStatus === 'pending') {
          setStatus('queued');
          setStatusMessage(data?.message || 'Queued for AI 3D reconstruction...');
        } else {
          setStatus('processing');
          setStatusMessage(data?.message || 'Generating textured 3D mesh...');
        }

        pollTimerRef.current = setTimeout(pollOnce, POLL_INTERVAL_MS);
      } catch (error) {
        if (activeRunIdRef.current !== runId) return;
        stopPolling();
        setStatus('failed');
        setStatusMessage('');
        setErrorMessage(error.message);
        showToast('error', error.message);
      }
    };

    pollOnce();
  };

  const handleGenerate = async () => {
    if (!selectedFile) return;

    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;
    stopPolling();
    setErrorMessage('');
    if (modelBlobUrl) {
      URL.revokeObjectURL(modelBlobUrl);
      setModelBlobUrl('');
    }
    setDemoBlob(null);
    setJobId(null);

    if (IS_DEMO_MODE) {
      setStatus('processing');
      setCurrentStage('Preparing AI Model');
      setStatusMessage('Preparing prototype 3D chair reconstruction...');

      try {
        await sleep(1100);
        if (activeRunIdRef.current !== runId) return;
        setCurrentStage('Generating 3D Geometry');
        setStatusMessage('Reconstructing curved backrest, armrests, and legs...');

        await sleep(1300);
        if (activeRunIdRef.current !== runId) return;
        setCurrentStage('Processing Texture');
        setStatusMessage('Applying walnut wood and charcoal leather materials...');

        const { blob, url } = await exportDemoChairGLB();
        if (activeRunIdRef.current !== runId) {
          URL.revokeObjectURL(url);
          return;
        }

        await sleep(1000);
        if (activeRunIdRef.current !== runId) {
          URL.revokeObjectURL(url);
          return;
        }

        setDemoBlob(blob);
        setModelBlobUrl(url);
        setJobId('demo-chair-001');
        setStatus('completed');
        setCurrentStage('Completed');
        setStatusMessage('Demo 3D chair model ready for inspection and GLB export.');
        showToast('success', 'Demo 3D chair preview loaded.');
      } catch (error) {
        if (activeRunIdRef.current !== runId) return;
        setStatus('failed');
        setStatusMessage('');
        setErrorMessage(error.message || 'Failed to build demo 3D chair GLB.');
        showToast('error', error.message || 'Failed to build demo 3D chair GLB.');
      }
      return;
    }

    setStatus('uploading');
    setCurrentStage('Image Uploaded');
    setStatusMessage('Uploading and analyzing image...');

    try {
      let uploadResult = uploadedInfo;
      if (!uploadResult) {
        uploadResult = await uploadImage(selectedFile);
        if (activeRunIdRef.current !== runId) return;
        setUploadedInfo(uploadResult);
        if (uploadResult?.analysis) {
          setAnalysis(uploadResult.analysis);
          setCurrentStage('Image Analysed');
        }
      }

      setStatus('queued');
      setCurrentStage('Preparing AI Model');
      setStatusMessage('Starting AI 3D reconstruction job...');

      const generateResult = await generateModel({
        image_id: uploadResult.image_id,
        project_id: uploadResult.project_id,
        filename: selectedFile.name,
      });
      if (activeRunIdRef.current !== runId) return;

      const activeJobId = generateResult?.job_id;
      if (!activeJobId) {
        throw new Error('Backend did not return a valid job_id from /api/generate.');
      }

      setJobId(activeJobId);
      setCurrentStage(generateResult?.current_stage || 'Preparing AI Model');

      const initialStatus = (generateResult?.status || '').toLowerCase();
      if (initialStatus === 'completed') {
        setStatus('completed');
        setCurrentStage('Completed');
        setStatusMessage(generateResult?.message || '3D model reconstructed and ready.');
        await loadAuthenticatedModel(activeJobId, runId);
        showToast('success', '3D model generated and loaded in the studio.');
      } else if (initialStatus === 'failed' || initialStatus === 'error') {
        setStatus('failed');
        setStatusMessage('');
        const errMsg = generateResult?.message || 'AI 3D reconstruction failed on the backend.';
        setErrorMessage(errMsg);
        showToast('error', errMsg);
      } else {
        setStatus('processing');
        setStatusMessage(generateResult?.message || 'Processing image into 3D mesh...');
        startStatusPolling(activeJobId, runId);
      }
    } catch (error) {
      if (activeRunIdRef.current !== runId) return;
      stopPolling();
      setStatus('failed');
      setStatusMessage('');
      setErrorMessage(error.message);
      showToast('error', error.message);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE6] bg-grid-pattern text-[#2C1E17]">
      {user ? <AppNavbar /> : <Navbar />}

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-bold text-[#2C1E17]">Create 3D Model</h1>
          <p className="mt-1 text-sm text-[#6E5649]">
            Upload a single object image, inspect OpenCV visual analysis, and reconstruct a 3D GLB.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <ImageUploader
              selectedFile={selectedFile}
              previewUrl={previewUrl}
              onFileSelect={handleFileSelect}
              onFileRemove={handleFileRemove}
              disabled={status === 'uploading' || status === 'queued' || status === 'processing'}
            />

            {analysis && (
              <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ScanSearch className="h-4 w-4 text-[#604638]" />
                    <h2 className="text-sm font-semibold text-[#2C1E17]">
                      2. Image Analysis &amp; Chair Features
                    </h2>
                  </div>
                  {analysis.foreground_coverage_pct != null && (
                    <span className="rounded-full border border-[#604638]/20 bg-[#FAF4EC] px-2 py-0.5 font-mono text-[10px] text-[#4A362B]">
                      FG: {analysis.foreground_coverage_pct}%
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-[#4A362B]">
                  {analysis.object_description}
                </p>

                {analysis.semantic_recognition_available && analysis.object_name && (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-[#C49A78]/40 bg-[#C49A78]/15 px-3 py-2">
                      <span className="text-[10px] uppercase text-[#604638]">Detected Category</span>
                      <p className="font-semibold text-[#2C1E17]">
                        {analysis.object_category || 'Object'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#C49A78]/40 bg-[#C49A78]/15 px-3 py-2">
                      <span className="text-[10px] uppercase text-[#604638]">Detected Object</span>
                      <p className="font-semibold text-[#2C1E17]">
                        {analysis.object_name}
                        {analysis.confidence ? ` (${analysis.confidence}%)` : ''}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-[#604638]/15 bg-[#FAF4EC]/75 px-3 py-2">
                    <span className="text-[10px] uppercase text-[#6E5649]">Resolution</span>
                    <p className="font-mono font-semibold text-[#2C1E17]">
                      {analysis.width} × {analysis.height}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#604638]/15 bg-[#FAF4EC]/75 px-3 py-2">
                    <span className="text-[10px] uppercase text-[#6E5649]">Image Quality</span>
                    <p className="font-semibold text-[#2C1E17]">
                      {analysis.image_quality || 'Good'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#604638]/15 bg-[#FAF4EC]/75 px-3 py-2">
                    <span className="text-[10px] uppercase text-[#6E5649]">Brightness</span>
                    <p className="font-semibold text-[#2C1E17]">{analysis.brightness}</p>
                  </div>
                  <div className="rounded-lg border border-[#604638]/15 bg-[#FAF4EC]/75 px-3 py-2">
                    <span className="text-[10px] uppercase text-[#6E5649]">Detail</span>
                    <p className="font-semibold text-[#2C1E17]">{analysis.edge_complexity}</p>
                  </div>
                </div>

                {analysis.dominant_colors?.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#6E5649]">Foreground Colors:</span>
                    <div className="flex items-center gap-1.5">
                      {analysis.dominant_colors.map((hex) => (
                        <span
                          key={hex}
                          title={hex}
                          className="h-4 w-4 rounded-full border border-[#604638]/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {analysis.chair_features && (
                  <div className="border-t border-[#604638]/15 pt-3">
                    <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#604638]">
                      Chair Feature Analysis
                    </h3>
                    <dl className="grid grid-cols-1 gap-2 text-xs">
                      {[
                        ['Chair Type', analysis.chair_features.chair_type],
                        ['Primary Colour', analysis.chair_features.primary_colour],
                        ['Material', analysis.chair_features.material],
                        ['Backrest', analysis.chair_features.backrest],
                        ['Seat', analysis.chair_features.seat],
                        ['Legs', analysis.chair_features.legs],
                        ['Armrests', analysis.chair_features.armrests],
                        ['Overall Shape', analysis.chair_features.overall_shape],
                        ['Approx. Dimensions', analysis.chair_features.approximate_dimensions],
                        ['Design Description', analysis.chair_features.design_description],
                      ].map(([label, val]) => (
                        <div
                          key={label}
                          className="rounded-lg border border-[#604638]/15 bg-[#FAF4EC]/70 px-3 py-2"
                        >
                          <dt className="text-[10px] font-medium uppercase tracking-wide text-[#6E5649]">
                            {label}
                          </dt>
                          <dd className="mt-0.5 text-[#2C1E17]">{val}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            )}

            <ProcessingStatus
              hasFile={Boolean(selectedFile)}
              status={status}
              currentStage={currentStage}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              jobId={jobId}
              onGenerate={handleGenerate}
              onResetError={() => {
                setErrorMessage('');
                if (status === 'failed') setStatus('idle');
              }}
            />
          </div>

          <div className="lg:col-span-7">
            <ModelViewer modelUrl={modelBlobUrl} status={status} isDemoMode={IS_DEMO_MODE} />
          </div>
        </div>

        <DownloadSection jobId={jobId} status={status} demoBlob={demoBlob} />
      </main>

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
