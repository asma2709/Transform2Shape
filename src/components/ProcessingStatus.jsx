import { Sparkles, Loader2, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';

const STATUS_META = {
  idle: {
    label: 'Ready',
    badgeClass: 'border-slate-700 bg-slate-800/80 text-slate-300',
  },
  uploading: {
    label: 'Uploading',
    badgeClass: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
  },
  queued: {
    label: 'Queued',
    badgeClass: 'border-blue-500/40 bg-blue-500/10 text-blue-300',
  },
  processing: {
    label: 'Reconstructing 3D',
    badgeClass: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  failed: {
    label: 'Failed',
    badgeClass: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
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
    <div className="rounded-2xl border border-slate-800 bg-[#0D1322]/90 p-5 shadow-xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">2. AI 3D Reconstruction</h2>
          <p className="text-xs text-slate-400">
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
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-blue-500 disabled:cursor-not-allowed disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none"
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
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Pipeline Stage: <span className="text-cyan-300">{currentStage}</span>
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
                      ? 'bg-rose-500'
                      : isDone
                      ? 'bg-emerald-400'
                      : isCurrent
                      ? 'animate-pulse bg-cyan-400'
                      : 'bg-slate-800'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}

      {isBusy && (
        <div className="mt-3 rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5">
          <div className="flex items-center gap-3 text-xs font-medium text-cyan-300">
            <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400/30" />
              <Loader2 className="relative h-4 w-4 animate-spin text-cyan-400" />
            </span>
            <span>{statusMessage || 'Processing request on AI backend...'}</span>
          </div>
          {jobId && (
            <p className="mt-2 font-mono text-[11px] text-slate-400">
              Job ID: <span className="text-slate-200">{jobId}</span>
            </p>
          )}
        </div>
      )}

      {status === 'completed' && !errorMessage && (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <div>
            <p className="font-medium">{statusMessage || '3D model generated successfully.'}</p>
            {jobId && (
              <p className="mt-1 font-mono text-[11px] text-emerald-200/80">Job ID: {jobId}</p>
            )}
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div className="flex-1 space-y-2">
              <p className="font-medium text-rose-300">Generation Error</p>
              <p className="leading-relaxed text-rose-200/90">{errorMessage}</p>
              <div className="flex flex-wrap gap-2">
                {hasFile && !isBusy && (
                  <button
                    type="button"
                    onClick={onGenerate}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition-colors hover:bg-cyan-500/20"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </button>
                )}
                {onResetError && (
                  <button
                    type="button"
                    onClick={onResetError}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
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
