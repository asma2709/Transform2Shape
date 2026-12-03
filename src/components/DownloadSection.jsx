import { useState } from 'react';
import { Download, FileBox, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { downloadModelFile } from '../services/api';

const STATUS_LABELS = {
  idle: 'Awaiting generation',
  uploading: 'Uploading image...',
  queued: 'Queued for reconstruction...',
  processing: 'Generating 3D model...',
  completed: 'Ready for download',
  failed: 'Generation failed',
};

const FORMAT_OPTIONS = [
  { id: 'glb', label: '.GLB', note: 'Primary · Preserves textures & materials' },
  { id: 'obj', label: '.OBJ', note: 'Mesh geometry (Wavefront)' },
  { id: 'stl', label: '.STL', note: '3D printing · Does not preserve visual textures' },
];

export default function DownloadSection({ jobId, status, demoBlob = null }) {
  const [selectedFormat, setSelectedFormat] = useState('glb');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [downloadedName, setDownloadedName] = useState('');

  const isDemoReady = status === 'completed' && Boolean(demoBlob);
  const isReady = status === 'completed' && (Boolean(jobId) || Boolean(demoBlob));

  const handleDownload = async () => {
    if (!isReady || isDownloading) return;
    setIsDownloading(true);
    setDownloadError('');
    setDownloadedName('');

    try {
      if (isDemoReady && demoBlob) {
        const filename = 'transform2shape-demo-chair.glb';
        const blobUrl = URL.createObjectURL(demoBlob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(blobUrl);
        setDownloadedName(filename);
        return;
      }

      const savedName = await downloadModelFile(
        jobId,
        `transform2shape-${jobId}.${selectedFormat}`,
        selectedFormat
      );
      setDownloadedName(savedName);
    } catch (error) {
      setDownloadError(error.message || `Failed to download ${selectedFormat.toUpperCase()} model.`);
    } finally {
      setIsDownloading(false);
    }
  };

  const activeFormatMeta =
    FORMAT_OPTIONS.find((f) => f.id === selectedFormat) || FORMAT_OPTIONS[0];

  return (
    <section
      id="export"
      className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5 shadow-xl"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileBox className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">4. Export Generated 3D Model</h2>
          </div>
          <p className="text-xs text-slate-400">{activeFormatMeta.note}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isDemoReady && (
            <div className="inline-flex rounded-xl border border-slate-700 bg-slate-900/80 p-1">
              {FORMAT_OPTIONS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setSelectedFormat(fmt.id)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                    selectedFormat === fmt.id
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleDownload}
            disabled={!isReady || isDownloading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-blue-500 disabled:cursor-not-allowed disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none"
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Downloading...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download {activeFormatMeta.label}
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Selected Format
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-slate-200">
            {selectedFormat.toUpperCase()}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Generation Status
          </p>
          <p
            className={`mt-0.5 text-xs font-semibold ${
              status === 'completed'
                ? 'text-emerald-400'
                : status === 'failed'
                ? 'text-rose-400'
                : 'text-slate-200'
            }`}
          >
            {STATUS_LABELS[status] || 'Awaiting generation'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Job Reference
          </p>
          <p className="mt-0.5 truncate font-mono text-xs text-slate-300">{jobId || '—'}</p>
        </div>
      </div>

      {downloadError && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{downloadError}</span>
        </div>
      )}

      {downloadedName && !downloadError && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Saved {downloadedName} to your device.</span>
        </div>
      )}
    </section>
  );
}
