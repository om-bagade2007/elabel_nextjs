import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react';
import type { ImportProgressState } from '@/lib/queryClient';

interface ImportProgressModalProps {
  isOpen: boolean;
  entityLabel: string;
  fileName?: string;
  fileSizeBytes?: number;
  progress: ImportProgressState | null;
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatElapsed(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${secs}s`;
}

export default function ImportProgressModal({
  isOpen,
  entityLabel,
  fileName,
  fileSizeBytes,
  progress,
}: ImportProgressModalProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [maxDisplayPercent, setMaxDisplayPercent] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setElapsedSeconds(0);
      setMaxDisplayPercent(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isOpen, fileName]);

  const phase = progress?.phase ?? 'uploading';
  const hasRowCounts = typeof progress?.total === 'number' && progress.total > 0;

  let rawPercent = 0;
  if (phase === 'complete') {
    rawPercent = 100;
  } else if (phase === 'uploading') {
    rawPercent = Math.round((progress?.uploadPercent ?? 0) * 0.15);
  } else if (hasRowCounts) {
    const ratio = (progress?.current ?? 0) / (progress?.total ?? 1);
    rawPercent = Math.min(99, 25 + Math.round(ratio * 74));
  } else {
    // Keep pre-row parsing progress bounded below 25% so row 1 never steps backwards
    rawPercent = Math.min(24, Math.round(15 + 9 * (1 - Math.exp(-elapsedSeconds / 6))));
  }

  useEffect(() => {
    if (!isOpen) return;
    setMaxDisplayPercent((prev) => Math.max(prev, rawPercent));
  }, [isOpen, rawPercent]);

  const displayPercent = Math.max(maxDisplayPercent, rawPercent);
  const isWaitingWithoutCounts = phase === 'processing' && !hasRowCounts;
  const capitalizedLabel = entityLabel.charAt(0).toUpperCase() + entityLabel.slice(1);

  return (
    <Dialog open={isOpen}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        className="w-[calc(100vw-2rem)] max-w-md overflow-hidden"
      >
        <DialogHeader className="min-w-0">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              {phase === 'complete' ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              ) : phase === 'uploading' ? (
                <UploadCloud className="h-6 w-6 animate-pulse" />
              ) : (
                <Loader2 className="h-6 w-6 animate-spin" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-lg font-semibold">
                {phase === 'complete'
                  ? `${capitalizedLabel} Imported`
                  : `Importing ${capitalizedLabel}`}
              </DialogTitle>
              <DialogDescription className="truncate text-sm text-muted-foreground mt-0.5">
                {fileName ? (
                  <>
                    {fileName}
                    {fileSizeBytes ? ` · ${formatBytes(fileSizeBytes)}` : ''}
                  </>
                ) : (
                  `Uploading and processing your spreadsheet...`
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="min-w-0 w-full space-y-4 py-2">
          {/* Step indicators */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
                phase === 'uploading'
                  ? 'border-primary/40 bg-primary/5 font-medium text-primary'
                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
              }`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
              <span className="truncate">1. Upload</span>
            </div>
            <div
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
                phase === 'processing'
                  ? 'border-primary/40 bg-primary/5 font-medium text-primary'
                  : phase === 'complete'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                    : 'border-border bg-muted/40 text-muted-foreground'
              }`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
              <span className="truncate">2. Process</span>
            </div>
            <div
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
                phase === 'complete'
                  ? 'border-emerald-200 bg-emerald-50/70 font-medium text-emerald-700'
                  : 'border-border bg-muted/40 text-muted-foreground'
              }`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
              <span className="truncate">3. Done</span>
            </div>
          </div>

          {/* Progress bar + percentage */}
          <div className="min-w-0 space-y-2">
            <div className="flex min-w-0 items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 flex-1 items-center gap-2 font-medium text-foreground">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">
                  {progress?.stageMessage ||
                    (phase === 'uploading'
                      ? 'Uploading file...'
                      : `Importing ${entityLabel}...`)}
                </span>
              </span>
              <span className="shrink-0 tabular-nums text-xs font-semibold text-primary">
                {displayPercent}%
              </span>
            </div>

            <div className="relative w-full">
              <Progress value={displayPercent} className="h-2.5 w-full" />
              {isWaitingWithoutCounts && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-white/25" />
                </div>
              )}
            </div>

            <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {phase === 'uploading' && progress?.totalBytes
                  ? `${formatBytes(progress.loadedBytes)} of ${formatBytes(progress.totalBytes)}`
                  : hasRowCounts
                    ? `${progress?.current ?? 0} of ${progress?.total} ${entityLabel} processed`
                    : phase === 'processing'
                      ? `Restoring images, ingredients & ${entityLabel}...`
                      : 'All rows saved'}
              </span>
              <span className="shrink-0 tabular-nums">Elapsed: {formatElapsed(elapsedSeconds)}</span>
            </div>
          </div>

          <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {phase === 'complete'
              ? 'Refreshing your dashboard...'
              : 'Please wait and keep this window open until the import finishes.'}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
