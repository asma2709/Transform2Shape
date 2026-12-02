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

const POLL_INTERVAL_MS = 2000;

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

  const handleFileSelect = (file) => {
    activeRunIdRef.current += 1;
    stopPolling();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (modelBlobUrl) URL.revokeObjectURL(modelBlobUrl);

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setUploadedInfo(null);
    setAnalysis(null);
    setStatus('idle');
    setCurrentStage('');
    setStatusMessage('');
    setErrorMessage('');
    setJobId(null);
    setModelBlobUrl('');
    showToast('info', `Selected "${file.name}". Ready to upload and generate.`);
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
  };

  const startStatusPolling = (activeJobId, runId) => {
    stopPolling();

    const pollOnce = async () => {
      if (activeRunIdRef.current !== runId) return;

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
    setJobId(null);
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
    <div className="min-h-screen bg-[#070B14] bg-grid-pattern text-slate-100">
      {user ? <AppNavbar /> : <Navbar />}

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Create 3D Model</h1>
          <p className="mt-1 text-sm text-slate-400">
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
              <div className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5 shadow-xl">
                <div className="mb-3 flex items-center gap-2">
                  <ScanSearch className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">Image Analysis</h2>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {analysis.object_description}
                </p>

                {analysis.semantic_recognition_available && analysis.object_name && (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2">
                      <span className="text-[10px] uppercase text-cyan-300">Detected Category</span>
                      <p className="font-semibold text-white">
                        {analysis.object_category || 'Object'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2">
                      <span className="text-[10px] uppercase text-cyan-300">Detected Object</span>
                      <p className="font-semibold text-white">
                        {analysis.object_name}
                        {analysis.confidence ? ` (${analysis.confidence}%)` : ''}
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <span className="text-[10px] uppercase text-slate-400">Resolution</span>
                    <p className="font-mono font-semibold text-slate-200">
                      {analysis.width} × {analysis.height}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <span className="text-[10px] uppercase text-slate-400">Image Quality</span>
                    <p className="font-semibold text-slate-200">
                      {analysis.image_quality || 'Good'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <span className="text-[10px] uppercase text-slate-400">Brightness</span>
                    <p className="font-semibold text-slate-200">{analysis.brightness}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <span className="text-[10px] uppercase text-slate-400">Detail</span>
                    <p className="font-semibold text-slate-200">{analysis.edge_complexity}</p>
                  </div>
                </div>
                {analysis.dominant_colors?.length > 0 && (
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">Dominant Colors:</span>
                    <div className="flex items-center gap-1.5">
                      {analysis.dominant_colors.map((hex) => (
                        <span
                          key={hex}
                          title={hex}
                          className="h-4 w-4 rounded-full border border-slate-600"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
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
            <ModelViewer modelUrl={modelBlobUrl} status={status} />
          </div>
        </div>

        <DownloadSection jobId={jobId} status={status} />
      </main>

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
