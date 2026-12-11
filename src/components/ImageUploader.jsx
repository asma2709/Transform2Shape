import { useRef, useState } from 'react';
import { UploadCloud, Image as ImageIcon, X, RefreshCw, AlertCircle } from 'lucide-react';

const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImageUploader({
  selectedFile,
  previewUrl,
  onFileSelect,
  onFileRemove,
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState('');

  const validateAndSelect = (file) => {
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const hasValidExtension = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ALLOWED_TYPES.includes(file.type);
    const isValidFormat = hasValidMime || (!file.type && hasValidExtension);

    if (!isValidFormat) {
      setValidationError('Unsupported file format. Please upload a JPG or PNG image.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setValidationError(
        `File size (${formatFileSize(file.size)}) exceeds the ${MAX_FILE_SIZE_MB} MB limit.`
      );
      return;
    }

    if (file.size === 0) {
      setValidationError('The selected file is empty. Please choose a valid image.');
      return;
    }

    setValidationError('');
    onFileSelect(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const droppedFile = e.dataTransfer.files?.[0];
    validateAndSelect(droppedFile);
  };

  const handleInputChange = (e) => {
    const file = e.target.files?.[0];
    validateAndSelect(file);
    e.target.value = '';
  };

  const handleBrowseClick = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const handleRemove = () => {
    setValidationError('');
    onFileRemove();
  };

  return (
    <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-5 shadow-xl">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#2C1E17]">1. Upload Object Image</h2>
          <p className="text-xs text-[#6E5649]">
            Single-object photo with clear lighting works best (JPG or PNG, max {MAX_FILE_SIZE_MB} MB).
          </p>
        </div>
        {selectedFile && !disabled && (
          <button
            type="button"
            onClick={handleRemove}
            className="inline-flex items-center gap-1 rounded-lg border border-[#604638]/20 bg-[#E8DDD0]/80 px-2.5 py-1.5 text-xs font-medium text-[#4A362B] transition-colors hover:border-[#9E3A33]/50 hover:text-[#9E3A33]"
          >
            <X className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        onChange={handleInputChange}
        className="hidden"
        disabled={disabled}
      />

      {!selectedFile ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleBrowseClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleBrowseClick();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all ${
            isDragging
              ? 'border-[#C49A78] bg-[#C49A78]/15'
              : 'border-[#604638]/20 bg-[#FAF4EC]/70 hover:border-[#C49A78] hover:bg-[#EFE7DC]'
          } ${disabled ? 'pointer-events-none opacity-60' : ''}`}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#C49A78]/40 bg-[#C49A78]/15 text-[#604638]">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-[#2C1E17]">
            Drag &amp; drop your object image here
          </p>
          <p className="mt-1 text-xs text-[#6E5649]">Supports JPG, JPEG, and PNG up to {MAX_FILE_SIZE_MB} MB</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleBrowseClick();
            }}
            disabled={disabled}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#C49A78]/50 bg-[#C49A78]/15 px-4 py-2 text-xs font-semibold text-[#604638] transition-colors hover:bg-[#C49A78]/25"
          >
            Browse Files
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-[#604638]/20 bg-[#EFE7DC]/90">
            <img
              src={previewUrl}
              alt="Uploaded object preview"
              className="mx-auto max-h-64 w-full object-contain p-2"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/80 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <ImageIcon className="h-4 w-4 shrink-0 text-[#604638]" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#2C1E17]">{selectedFile.name}</p>
                <p className="text-[11px] text-[#6E5649]">{formatFileSize(selectedFile.size)}</p>
              </div>
            </div>

            {!disabled && (
              <button
                type="button"
                onClick={handleBrowseClick}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#604638]/20 bg-[#E8DDD0] px-3 py-1.5 text-xs font-medium text-[#2C1E17] transition-colors hover:border-[#C49A78] hover:text-[#604638]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Replace
              </button>
            )}
          </div>
        </div>
      )}

      {validationError && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#9E3A33]/30 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
          <span>{validationError}</span>
        </div>
      )}
    </div>
  );
}
