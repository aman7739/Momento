import React, { useRef, useState, useCallback } from 'react'
import { UploadCloud, Image, AlertTriangle } from 'lucide-react'
import { isSupportedImageExtension, UPLOAD_DROPZONE_ACCEPT } from '../lib/upload'

export interface RejectedFile {
  file: File
  reason: string
}

export interface UploadDropzoneProps {
  onFilesSelected: (files: File[]) => void
  onFilesRejected?: (rejected: RejectedFile[]) => void
  disabled?: boolean
  maxSizeBytes?: number // default 50 MB
}

const DEFAULT_MAX_SIZE_BYTES = 52428800 // 50 MB (C-SEC-04)

export const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  onFilesSelected,
  onFilesRejected,
  disabled = false,
  maxSizeBytes = DEFAULT_MAX_SIZE_BYTES
}) => {
  const [isDragOver, setIsDragOver] = useState(false)
  const [recentWarning, setRecentWarning] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const processFiles = useCallback(
    (fileList: FileList | File[]) => {
      if (disabled) return

      const rawFiles = Array.from(fileList)
      const validFiles: File[] = []
      const rejected: RejectedFile[] = []

      for (const file of rawFiles) {
        if (!isSupportedImageExtension(file.name)) {
          rejected.push({
            file,
            reason: `Unsupported format: "${file.name}". Allowed: JPEG, PNG, WebP, HEIC/HEIF, and Camera RAW (.CR2, .CR3, .NEF, .ARW, .DNG).`
          })
          continue
        }

        if (file.size === 0) {
          rejected.push({
            file,
            reason: `File "${file.name}" is empty (0 bytes).`
          })
          continue
        }

        if (file.size > maxSizeBytes) {
          const sizeMB = (file.size / (1024 * 1024)).toFixed(1)
          const maxMB = (maxSizeBytes / (1024 * 1024)).toFixed(0)
          rejected.push({
            file,
            reason: `File "${file.name}" is ${sizeMB}MB, exceeding the ${maxMB}MB limit.`
          })
          continue
        }

        validFiles.push(file)
      }

      if (rejected.length > 0) {
        setRecentWarning(
          `${rejected.length} file${rejected.length > 1 ? 's' : ''} skipped: ${rejected[0]?.reason}`
        )
        if (onFilesRejected) {
          onFilesRejected(rejected)
        }
      } else {
        setRecentWarning(null)
      }

      if (validFiles.length > 0) {
        onFilesSelected(validFiles)
      }
    },
    [disabled, maxSizeBytes, onFilesSelected, onFilesRejected]
  )

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!disabled && !isDragOver) {
      setIsDragOver(true)
    }
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (isDragOver) {
      setIsDragOver(false)
    }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
    if (disabled) return

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files)
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files)
      // Reset input value to allow selecting identical file again if needed
      e.target.value = ''
    }
  }

  const handleClick = () => {
    if (!disabled && fileInputRef.current) {
      fileInputRef.current.click()
    }
  }

  return (
    <div className="w-full">
      <div
        onClick={handleClick}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center p-8 md:p-12 rounded-2xl border-2 border-dashed transition-[border-color,background-color] duration-150 ease-out cursor-pointer ${
          disabled
            ? 'opacity-50 cursor-not-allowed bg-surface border-border'
            : isDragOver
            ? 'border-accent bg-accent/10'
            : 'border-border hover:border-accent/60 bg-surface hover:bg-surface-2'
        }`}
        role="button"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault()
            handleClick()
          }
        }}
        aria-label="Upload photos dropzone"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={UPLOAD_DROPZONE_ACCEPT}
          onChange={handleFileInputChange}
          disabled={disabled}
          className="hidden"
          data-testid="dropzone-file-input"
        />

        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 border transition-[background-color,color,border-color] duration-150 ${
            isDragOver
              ? 'bg-accent text-accent-ink border-accent'
              : 'bg-surface-2 text-accent border-border'
          }`}
        >
          <UploadCloud className="w-5 h-5" strokeWidth={1.5} />
        </div>

        <h3 className="text-base md:text-lg font-medium text-text-primary mb-1 text-center">
          {isDragOver ? 'Drop event photos to add' : 'Drag & drop event photos here'}
        </h3>

        <p className="text-xs sm:text-sm text-text-secondary mb-5 text-center max-w-sm">
          or <span className="text-accent font-medium underline underline-offset-4">browse files</span> from your computer
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-text-muted">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 border border-border">
            <Image className="w-3.5 h-3.5 text-text-secondary" strokeWidth={1.5} />
            JPEG, PNG, WebP, HEIC, RAW
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-2 border border-border font-mono tabular-figures">
            Max 50MB / photo
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-2 border border-border font-mono tabular-figures">
            4 concurrent uploads
          </span>
        </div>
      </div>

      {recentWarning && (
        <div className="mt-3 flex items-start gap-2 p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1">{recentWarning}</span>
          <button
            type="button"
            onClick={() => setRecentWarning(null)}
            className="text-warning/80 hover:text-warning ml-2 font-bold"
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
