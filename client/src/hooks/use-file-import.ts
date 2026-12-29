import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { uploadImportWithProgress, type ImportProgressState } from '@/lib/queryClient';

interface ImportResponse {
  imported: number;
  errors: string[];
}

interface UseFileImportOptions {
  endpoint: string;
  queryKey: string;
  entityLabel: string;
}

/**
 * Shared mutation + progress state hook for spreadsheet imports with live upload/row progress.
 */
export function useFileImport({ endpoint, queryKey, entityLabel }: UseFileImportOptions) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [importFile, setImportFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<ImportProgressState | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: async (file: File) => {
      setImportFile(file);
      setProgress({
        phase: 'uploading',
        loadedBytes: 0,
        totalBytes: file.size,
        uploadPercent: 0,
        stageMessage: 'Preparing upload...',
      });
      setIsModalOpen(true);

      const data = await uploadImportWithProgress<ImportResponse>(endpoint, file, setProgress);
      // Let users see the 100% completion state briefly before closing
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      setIsModalOpen(false);
      setImportFile(null);
      setProgress(null);
      toast({
        title: 'Import completed',
        description: `Imported ${data.imported} ${entityLabel}${
          data.errors?.length ? ` with ${data.errors.length} errors` : ''
        }`,
      });
    },
    onError: (error) => {
      setIsModalOpen(false);
      setImportFile(null);
      setProgress(null);
      toast({
        title: 'Import failed',
        description:
          error instanceof Error ? error.message : `Failed to import ${entityLabel}`,
        variant: 'destructive',
      });
    },
  });

  return {
    startImport: (file: File) => mutation.mutate(file),
    isImporting: mutation.isPending,
    modalProps: {
      isOpen: isModalOpen,
      entityLabel,
      fileName: importFile?.name,
      fileSizeBytes: importFile?.size,
      progress,
    },
  };
}
