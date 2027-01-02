import { useState, useRef, useEffect } from 'react';
import { Plus, Upload, Download, Search, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ListPagination from '@/components/ui/ListPagination';
import IngredientsTable from '@/components/tables/IngredientsTable';
import ImportProgressModal from '@/components/modals/ImportProgressModal';
import { useFileImport } from '@/hooks/use-file-import';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiRequest } from '@/lib/queryClient';
import type { Ingredient } from '@shared/schema';

export default function IngredientsPage() {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: ingredients = [], isLoading } = useQuery({
    queryKey: ['/api/ingredients'],
    queryFn: async () => {
      const response = await apiFetch('/api/ingredients');
      if (!response.ok) throw new Error('Failed to fetch ingredients');
      return response.json() as Promise<Ingredient[]>;
    },
  });

  const deleteIngredientMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/ingredients/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/ingredients'] });
      toast({
        title: t('ingredients.deletedTitle'),
        description: t('ingredients.deletedDescription'),
      });
    },
    onError: () => {
      toast({
        title: t('ingredients.deleteErrorTitle'),
        description: t('common.tryAgain'),
        variant: 'destructive',
      });
    },
  });

  const duplicateIngredientMutation = useMutation({
    mutationFn: async (ingredient: Ingredient) => {
      const duplicateData = {
        name: `${ingredient.name} (Copy)`,
        category: ingredient.category,
        eNumber: ingredient.eNumber,
        allergens: ingredient.allergens,
        details: ingredient.details,
      };
      return apiRequest('/api/ingredients', { method: 'POST', data: duplicateData });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/ingredients'] });
      toast({
        title: t('ingredients.duplicatedTitle'),
        description: t('ingredients.duplicatedDescription'),
      });
    },
    onError: () => {
      toast({
        title: t('ingredients.duplicateErrorTitle'),
        description: t('common.tryAgain'),
        variant: 'destructive',
      });
    },
  });

  const { startImport, isImporting, modalProps: importModalProps } = useFileImport({
    endpoint: '/api/ingredients/import',
    queryKey: '/api/ingredients',
    entityLabel: 'ingredients',
  });

  const exportIngredientsMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/ingredients/export')
        .then((res) => {
          if (!res.ok) throw new Error('Failed to export ingredients');
          return res.blob();
        })
        .then((blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'ingredients.xlsx';
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
        }),
    onSuccess: () => {
      toast({
        title: t('ingredients.exportSuccessTitle'),
        description: t('ingredients.exportSuccessDescription'),
      });
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('ingredients.exportError'),
        variant: 'destructive',
      });
    },
  });

  const filteredIngredients = ingredients.filter(
    (ingredient) =>
      ingredient.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ingredient.category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ingredient.eNumber?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filteredIngredients.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedIngredients = filteredIngredients.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const handleEdit = (ingredient: Ingredient) => {
    setLocation(`/ingredients/${ingredient.id}/edit`);
  };

  const handleDelete = (ingredient: Ingredient) => {
    deleteIngredientMutation.mutate(ingredient.id);
  };

  const handleDuplicate = (ingredient: Ingredient) => {
    duplicateIngredientMutation.mutate(ingredient);
  };

  const handleImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      startImport(file);
    }
    // Reset the input so the same file can be selected again
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleExport = () => {
    exportIngredientsMutation.mutate();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="mb-2 text-4xl">{t('ingredients.title')}</h1>
        <p className="text-muted-foreground">{t('ingredients.subtitle')}</p>
      </div>

      {/* Actions Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => setLocation('/ingredients/create')}>
            <Plus className="w-4 h-4 mr-2" />
            {t('ingredients.newIngredient')}
          </Button>
          <Button variant="outline" onClick={handleImport} disabled={isImporting}>
            {isImporting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Upload className="w-4 h-4 mr-2" />
            )}
            {isImporting ? t('ingredients.importing') : t('ingredients.import')}
          </Button>
          <Button variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            {t('ingredients.export')}
          </Button>
        </div>

        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder={t('ingredients.searchPlaceholder')}
            aria-label={t('ingredients.searchPlaceholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 w-full sm:w-64"
          />
        </div>
      </div>

      {/* Ingredients Table */}
      <div className="space-y-4">
        <ListPagination
          currentPage={safePage}
          totalItems={filteredIngredients.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="ingredients"
        />
        <IngredientsTable
          ingredients={paginatedIngredients}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
        />
        <ListPagination
          currentPage={safePage}
          totalItems={filteredIngredients.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="ingredients"
        />
      </div>

      {/* Hidden file input for Excel import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".xlsx,.xls,.csv"
        style={{ display: 'none' }}
      />

      <ImportProgressModal {...importModalProps} />
    </div>
  );
}
