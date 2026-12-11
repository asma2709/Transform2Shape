import { Sparkles, Loader2, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';

const STATUS_META = {
  idle: {
    label: 'Ready',
    badgeClass: 'border-[#604638]/20 bg-[#E8DDD0]/80 text-[#4A362B]',
  },
  uploading: {
    label: 'Uploading',
    badgeClass: 'border-[#C49A78]/50 bg-[#C49A78]/15 text-[#604638]',
  },
  queued: {
    label: 'Queued',
    badgeClass: 'border-[#C49A78]/50 bg-[#C49A78]/15 text-[#604638]',
  },
  processing: {
    label: 'Reconstructing 3D',
    badgeClass: 'border-[#C49A78]/50 bg-[#C49A78]/15 text-[#604638]',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'border-[#2F6B4F]/35 bg-[#EDF5F0] text-[#2F6B4F]',
  },
  failed: {
    label: 'Failed',
    badgeClass: 'border-[#9E3A33]/35 bg-[#FDF0EE] text-[#9E3A33]',
  },
};

const PIPELINE_STAGES = [
  'Image Uploaded',
  'Image Analysed',
  'Preparing AI Model',
  'Generating 3D Geometry',
  'Processing Texture',
  'Validating 3D Model',
  'Completed',
];

export default function ProcessingStatus({
  hasFile,
  status,
  currentStage,
  statusMessage,
  errorMessage,
  jobId,
  onGenerate,
  onResetError,
}) {
  const isBusy = status === 'uploading' || status === 'queued' || status === 'processing';
  const meta = STATUS_META[status] || STATUS_META.idle;
  const activeStageIndex = currentStage ? PIPELINE_STAGES.indexOf(currentStage) : -1;

  return (
    <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5 shadow-xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#2C1E17]">2. AI 3D Reconstruction</h2>
          <p className="text-xs text-[#6E5649]">
            Executes pretrained 3D reconstruction via FastAPI background workers.
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
        >
          {meta.label}
        </span>
      </div>

      <button
        type="button"
        onClick={onGenerate}
        disabled={!hasFile || isBusy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-3 text-sm font-semibold text-[#FFFDF9] shadow-lg shadow-[#604638]/15 transition-all hover:from-[#4D372B] hover:to-[#604638] disabled:cursor-not-allowed disabled:from-[#E4D9CC] disabled:to-[#E4D9CC] disabled:text-[#9A8577] disabled:shadow-none"
      >
        {isBusy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Generating 3D Model...
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" />
            Generate 3D Model
          </>
        )}
      </button>

      {currentStage && (
        <div className="mt-4 rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/75 p-3.5">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#6E5649]">
            Pipeline Stage: <span className="text-[#604638]">{currentStage}</span>
          </p>
          <div className="grid grid-cols-7 gap-1">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isDone =
                status === 'completed' || (activeStageIndex >= 0 && idx < activeStageIndex);
              const isCurrent = status !== 'completed' && idx === activeStageIndex;
              return (
                <div
                  key={stage}
                  title={stage}
                  className={`h-1.5 rounded-full transition-colors ${
                    status === 'failed' && isCurrent
                      ? 'bg-[#9E3A33]'
                      : isDone
                      ? 'bg-[#2F6B4F]'
                      : isCurrent
                      ? 'animate-pulse bg-[#C49A78]'
                      : 'bg-[#E8DDD0]'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}

      {isBusy && (
        <div className="mt-3 rounded-xl border border-[#C49A78]/35 bg-[#C49A78]/10 p-3.5">
          <div className="flex items-center gap-3 text-xs font-medium text-[#604638]">
            <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C49A78]/25" />
              <Loader2 className="relative h-4 w-4 animate-spin text-[#604638]" />
            </span>
            <span>{statusMessage || 'Processing request on AI backend...'}</span>
          </div>
          {jobId && (
            <p className="mt-2 font-mono text-[11px] text-[#6E5649]">
              Job ID: <span className="text-[#2C1E17]">{jobId}</span>
            </p>
          )}
        </div>
      )}

      {status === 'completed' && !errorMessage && (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] p-3.5 text-xs text-[#2F6B4F]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F6B4F]" />
          <div>
            <p className="font-medium">{statusMessage || '3D model generated successfully.'}</p>
            {jobId && (
              <p className="mt-1 font-mono text-[11px] text-[#2F6B4F]">Job ID: {jobId}</p>
            )}
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="mt-3 rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] p-3.5 text-xs text-[#9E3A33]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
            <div className="flex-1 space-y-2">
              <p className="font-medium text-[#9E3A33]">Generation Error</p>
              <p className="leading-relaxed text-[#9E3A33]">{errorMessage}</p>
              <div className="flex flex-wrap gap-2">
                {hasFile && !isBusy && (
                  <button
                    type="button"
                    onClick={onGenerate}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C49A78]/45 bg-[#C49A78]/15 px-2.5 py-1 text-[11px] font-medium text-[#604638] transition-colors hover:bg-[#C49A78]/25"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </button>
                )}
                {onResetError && (
                  <button
                    type="button"
                    onClick={onResetError}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#9E3A33]/30 bg-[#FDF0EE] px-2.5 py-1 text-[11px] font-medium text-[#9E3A33] transition-colors hover:bg-[#F9E0DC]"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
