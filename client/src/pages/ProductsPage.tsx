import { useState, useRef, useEffect } from 'react';
import { Plus, Upload, Download, Search, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import ListPagination from '@/components/ui/ListPagination';
import ProductsTable from '@/components/tables/ProductsTable';
import ProductPreviewModal from '@/components/modals/ProductPreviewModal';
import DeleteConfirmationModal from '@/components/modals/DeleteConfirmationModal';
import ImportProgressModal from '@/components/modals/ImportProgressModal';
import { useFileImport } from '@/hooks/use-file-import';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiRequest } from '@/lib/queryClient';
import type { Product, ProductWithPermissions } from '@shared/schema';

export default function ProductsPage() {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: products = [], isLoading } = useQuery<ProductWithPermissions[]>({
    queryKey: ['/api/products'],
    queryFn: () => apiRequest('/api/products'),
  });

  const deleteProductMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      toast({
        title: t('products.deletedTitle'),
        description: t('products.deletedDescription'),
      });
      setShowDeleteModal(false);
      setSelectedProduct(null);
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('products.deleteError'),
        variant: 'destructive',
      });
    },
  });

  const duplicateProductMutation = useMutation({
    mutationFn: (productData: any) =>
      apiRequest('/api/products', {
        method: 'POST',
        data: { ...productData, name: `${productData.name} (Copy)` },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      toast({
        title: t('products.duplicatedTitle'),
        description: t('products.duplicatedDescription'),
      });
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('products.duplicateError'),
        variant: 'destructive',
      });
    },
  });

  const { startImport, isImporting, modalProps: importModalProps } = useFileImport({
    endpoint: '/api/products/import',
    queryKey: '/api/products',
    entityLabel: 'products',
  });

  const exportProductsMutation = useMutation({
    mutationFn: (format: 'xlsx' | 'csv' = 'xlsx') =>
      apiFetch(`/api/products/export?format=${format}`)
        .then((res) => {
          if (!res.ok) throw new Error('Failed to export products');
          return res.blob();
        })
        .then((blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = format === 'csv' ? 'products.csv' : 'products.xlsx';
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
        }),
    onSuccess: () => {
      toast({
        title: t('products.exportSuccessTitle'),
        description: t('products.exportSuccessDescription'),
      });
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('products.exportError'),
        variant: 'destructive',
      });
    },
  });

  const filteredProducts = products.filter(
    (product: Product) =>
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.brand?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.sku?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice(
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

  const handleEdit = (product: Product) => {
    setLocation(`/products/edit/${product.id}`);
  };

  const handleDelete = (product: Product) => {
    setSelectedProduct(product);
    setShowDeleteModal(true);
  };

  const handleDuplicate = (product: Product) => {
    const { id, createdAt, updatedAt, ...productData } = product;
    duplicateProductMutation.mutate(productData);
  };

  const handlePreview = (product: Product) => {
    setSelectedProduct(product);
    setShowPreview(true);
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

  const handleExport = (format: 'xlsx' | 'csv' = 'xlsx') => {
    exportProductsMutation.mutate(format);
  };

  const confirmDelete = () => {
    if (selectedProduct) {
      deleteProductMutation.mutate(selectedProduct.id);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl">{t('products.title')}</h1>
        <p className="mt-2 text-muted-foreground">{t('products.subtitle')}</p>
      </div>

      {/* Actions Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => setLocation('/products/create')}
          >
            <Plus className="w-4 h-4 mr-2" />
            {t('products.newProduct')}
          </Button>
          <Button variant="outline" onClick={handleImport} disabled={isImporting}>
            {isImporting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Upload className="w-4 h-4 mr-2" />
            )}
            {isImporting ? t('products.importing') : t('products.importExcelCsv')}
          </Button>
          <Button variant="outline" onClick={() => handleExport('xlsx')} disabled={exportProductsMutation.isPending}>
            <Download className="w-4 h-4 mr-2" />
            {t('products.exportExcel')}
          </Button>
          <Button variant="outline" onClick={() => handleExport('csv')} disabled={exportProductsMutation.isPending}>
            <Download className="w-4 h-4 mr-2" />
            {t('products.exportCsv')}
          </Button>
        </div>

        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder={t('products.searchPlaceholder')}
            aria-label={t('products.searchPlaceholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 w-full sm:w-64"
          />
        </div>
      </div>

      {/* Products Table */}
      {isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label={t('products.loadingAria')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div role="status" className="rounded-[10px] border border-dashed bg-card px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">{t('products.emptyTitle')}</h2>
          <p className="mt-1 text-muted-foreground">{t('products.emptySubtitle')}</p>
          <Button className="mt-6" onClick={() => setLocation('/products/create')}>
            <Plus className="mr-2 h-4 w-4" />
            {t('products.newProduct')}
          </Button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <p role="status" className="rounded-[10px] border bg-card px-6 py-12 text-center text-muted-foreground">
          {t('products.noMatch', { searchTerm })}
        </p>
      ) : (
        <div className="space-y-4">
          <ListPagination
            currentPage={safePage}
            totalItems={filteredProducts.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="products"
          />
          <ProductsTable
            products={paginatedProducts}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onDuplicate={handleDuplicate}
            onPreview={handlePreview}
          />
          <ListPagination
            currentPage={safePage}
            totalItems={filteredProducts.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="products"
          />
        </div>
      )}

      {/* Hidden file input for Excel import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".xlsx,.xls,.csv"
        style={{ display: 'none' }}
      />

      {/* Modals */}
      <ProductPreviewModal
        product={selectedProduct}
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
      />

      <DeleteConfirmationModal
        product={selectedProduct}
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={confirmDelete}
        isLoading={deleteProductMutation.isPending}
      />

      <ImportProgressModal {...importModalProps} />
    </div>
  );
}
