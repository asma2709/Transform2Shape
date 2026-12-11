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
      className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5 shadow-xl"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileBox className="h-5 w-5 text-[#604638]" />
            <h2 className="text-base font-semibold text-[#2C1E17]">4. Export Generated 3D Model</h2>
          </div>
          <p className="text-xs text-[#6E5649]">{activeFormatMeta.note}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isDemoReady && (
            <div className="inline-flex rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/90 p-1">
              {FORMAT_OPTIONS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setSelectedFormat(fmt.id)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                    selectedFormat === fmt.id
                      ? 'bg-[#C49A78]/20 text-[#604638]'
                      : 'text-[#6E5649] hover:text-[#2C1E17]'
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
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-lg shadow-[#604638]/15 transition-all hover:from-[#4D372B] hover:to-[#604638] disabled:cursor-not-allowed disabled:from-[#E4D9CC] disabled:to-[#E4D9CC] disabled:text-[#9A8577] disabled:shadow-none"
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

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#604638]/15 pt-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/75 px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#6E5649]">
            Selected Format
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-[#2C1E17]">
            {selectedFormat.toUpperCase()}
          </p>
        </div>

        <div className="rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/75 px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#6E5649]">
            Generation Status
          </p>
          <p
            className={`mt-0.5 text-xs font-semibold ${
              status === 'completed'
                ? 'text-[#2F6B4F]'
                : status === 'failed'
                ? 'text-[#9E3A33]'
                : 'text-[#2C1E17]'
            }`}
          >
            {STATUS_LABELS[status] || 'Awaiting generation'}
          </p>
        </div>

        <div className="rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/75 px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#6E5649]">
            Job Reference
          </p>
          <p className="mt-0.5 truncate font-mono text-xs text-[#4A362B]">{jobId || '—'}</p>
        </div>
      </div>

      {downloadError && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#9E3A33]/30 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
          <span>{downloadError}</span>
        </div>
      )}

      {downloadedName && !downloadError && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] px-3.5 py-2.5 text-xs text-[#2F6B4F]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F6B4F]" />
          <span>Saved {downloadedName} to your device.</span>
        </div>
      )}
    </section>
  );
}
