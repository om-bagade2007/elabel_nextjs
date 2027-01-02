import { useState, useRef } from 'react';
import { ArrowLeft, Download, Copy, Edit, Trash2, Eye, QrCode, Upload, ExternalLink, MapPin, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocation, useRoute } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiRequest } from '@/lib/queryClient';
import { translateOption } from '@/i18n/helpers';
import ProductPreviewModal from '@/components/modals/ProductPreviewModal';
import DeleteConfirmationModal from '@/components/modals/DeleteConfirmationModal';
import WineLabel, {
  downloadQrPng,
  downloadSvg,
  printSvg,
  formatAbv,
  formatVolume,
  qrPath,
  useDppUrl,
} from '@/components/label/WineLabel';
import type { ProductWithIngredients, ProductWithPermissions } from '@shared/schema';

type DetailProduct = ProductWithPermissions & ProductWithIngredients;

function Facts({ title, rows, notSetLabel }: { title: string; rows: [string, React.ReactNode][]; notSetLabel: string }) {
  return (
    <section className="rounded-[10px] border bg-card p-5 sm:p-6">
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-0.5">{value || <span className="text-muted-foreground/70">{notSetLabel}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function ProductDetailPage() {
  const { t } = useTranslation();
  const [, setLocation] = useLocation();
  const [, params] = useRoute('/products/:id');
  const [showPreview, setShowPreview] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const labelRef = useRef<SVGSVGElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: product, isLoading } = useQuery<DetailProduct>({
    queryKey: ['/api/products', params?.id],
    queryFn: () => apiRequest(`/api/products/${params?.id}`),
    enabled: !!params?.id,
  });
  const dppUrl = useDppUrl(product?.id, product?.qrUrl);

  const deleteProductMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      toast({ title: t('products.deletedTitle') });
      setLocation('/products');
    },
    onError: () => {
      toast({ title: t('productDetail.deleteError'), description: t('common.tryAgain'), variant: 'destructive' });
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
      toast({ title: t('products.duplicatedTitle') });
      setLocation('/products');
    },
    onError: () => {
      toast({ title: t('productDetail.duplicateError'), description: t('common.tryAgain'), variant: 'destructive' });
    },
  });

  const uploadImageMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('image', file);
      const response = await apiFetch(`/api/products/${params?.id}/image`, {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error('Upload failed');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/products', params?.id] });
      toast({ title: t('productDetail.imageUploaded') });
    },
    onError: () => {
      toast({ title: t('productDetail.imageUploadErrorTitle'), description: t('productDetail.imageUploadErrorDesc'), variant: 'destructive' });
    },
  });

  const deleteImageMutation = useMutation({
    mutationFn: () => apiRequest(`/api/products/${params?.id}/image`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/products', params?.id] });
      toast({ title: t('productDetail.imageRemoved') });
    },
    onError: () => {
      toast({ title: t('productDetail.imageRemoveError'), variant: 'destructive' });
    },
  });

  const handleDuplicateProduct = () => {
    if (product) {
      const { id, createdAt, updatedAt, ...productData } = product;
      duplicateProductMutation.mutate(productData);
    }
  };

  const handleCopyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    toast({ title: t('productDetail.linkCopied') });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) uploadImageMutation.mutate(file);
    // Reset so the same file can be selected again
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const downloadQr = () => {
    const { size, d } = qrPath(dppUrl);
    const svg = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${size + 4} ${size + 4}" width="30mm" height="30mm"><rect x="-2" y="-2" width="${size + 4}" height="${size + 4}" fill="#fff"/><path d="${d}" fill="#000" shape-rendering="crispEdges"/></svg>`,
      'image/svg+xml',
    ).documentElement as unknown as SVGSVGElement;
    downloadSvg(svg, `${product?.name}-dpp-qr.svg`);
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8" aria-busy="true" aria-label={t('productDetail.loadingAria')}>
        <Skeleton className="mb-6 h-10 w-72" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="text-3xl">{t('productDetail.notFoundTitle')}</h1>
        <p className="mt-2 text-muted-foreground">{t('productDetail.notFoundSubtitle')}</p>
        <Button onClick={() => setLocation('/products')} className="mt-6" variant="outline">
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t('productDetail.backToProducts')}
        </Button>
      </div>
    );
  }

  const subtitle = [
    product.brand,
    product.wineType ? translateOption(t, 'wineTypes', product.wineType) : undefined,
    product.vintage,
  ]
    .filter(Boolean)
    .join(', ');
  const ingredients = product.ingredients || [];
  const lat = product.latitude || product.manufacturingLatitude;
  const lng = product.longitude || product.manufacturingLongitude;
  const notSet = t('common.notSet');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Button
        onClick={() => setLocation('/products')}
        variant="ghost"
        className="-ml-3 mb-4 text-muted-foreground"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        {t('nav.products')}
      </Button>

      <header className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-4xl leading-tight sm:text-5xl">{product.name}</h1>
          {subtitle && <p className="mt-2 text-lg text-muted-foreground">{subtitle}</p>}
          <p className="mt-2 text-sm text-muted-foreground">
            {t('productDetail.passportId')} <span className="font-medium text-foreground">DPP-{product.id}</span>
            {product.ean && (
              <>
                {', '}EAN <span className="font-medium text-foreground">{product.ean}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {product.canEdit && (
            <Button onClick={() => setLocation(`/products/edit/${product.id}`)}>
              <Edit className="mr-2 h-4 w-4" />
              {t('common.edit')}
            </Button>
          )}
          <Button onClick={() => setShowPreview(true)} variant="outline">
            <Eye className="mr-2 h-4 w-4" />
            {t('common.preview')}
          </Button>
          <Button onClick={handleDuplicateProduct} variant="outline" disabled={duplicateProductMutation.isPending}>
            <Copy className="mr-2 h-4 w-4" />
            {t('common.duplicate')}
          </Button>
          {product.canEdit && (
            <Button
              onClick={() => setShowDeleteModal(true)}
              variant="outline"
              className="border-destructive/40 text-destructive hover:border-destructive hover:bg-destructive/5"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              {t('common.delete')}
            </Button>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Facts
            title={t('productDetail.wineSection')}
            notSetLabel={notSet}
            rows={[
              [t('productDetail.netVolume'), formatVolume(product.netVolume)],
              [t('productDetail.alcohol'), formatAbv(product.alcoholContent)],
              [t('productDetail.sugarContent'), product.sugarContent],
              [t('productDetail.appellation'), product.appellation],
              [t('productDetail.countryOfOrigin'), product.countryOfOrigin],
              [
                t('productDetail.packagingGases'),
                product.packagingGases && translateOption(t, 'packagingGases', product.packagingGases),
              ],
              ['SKU', product.sku],
              ['EAN', product.ean],
            ]}
          />

          <section className="rounded-[10px] border bg-card p-5 sm:p-6">
            <h2 className="mb-4 text-base font-semibold">{t('productDetail.ingredientsSection')}</h2>
            {ingredients.length ? (
              <p className="leading-relaxed">
                {ingredients.map((ing, i) => (
                  <span key={ing.id} className={ing.allergens?.length ? 'font-bold' : undefined}>
                    {ing.name}
                    {ing.eNumber && ` (${ing.eNumber})`}
                    {i < ingredients.length - 1 ? ', ' : ''}
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-muted-foreground">
                {t('productDetail.noIngredients')} {product.canEdit && t('productDetail.editToAddIngredients')}
              </p>
            )}
          </section>

          <Facts
            title={t('productDetail.nutritionSection')}
            notSetLabel={notSet}
            rows={[
              [t('nutrition.energy'), [product.kj && `${product.kj} kJ`, product.kcal && `${product.kcal} kcal`].filter(Boolean).join(' / ')],
              [t('nutrition.fat'), product.fat],
              [t('nutrition.saturates'), product.saturates],
              [t('nutrition.carbohydrates'), product.carbohydrates],
              [t('nutrition.sugar'), product.sugar],
              [t('nutrition.protein'), product.protein],
              [t('nutrition.salt'), product.salt],
              [t('nutrition.portionSize'), product.portionSize],
            ]}
          />

          <Facts
            title={t('productDetail.fboSection')}
            notSetLabel={notSet}
            rows={[
              [t('productDetail.role'), product.operatorType ? translateOption(t, 'operatorTypes', product.operatorType) : null],
              [t('productDetail.name'), product.operatorName],
              [t('productDetail.address'), product.operatorAddress],
              [t('productDetail.moreInfo'), product.operatorInfo],
            ]}
          />

          <Facts
            title={t('productDetail.manufacturingSection')}
            notSetLabel={notSet}
            rows={[
              [t('productDetail.facility'), product.manufacturingLocation],
              [t('productDetail.streetAddress'), product.manufacturingAddress],
              [t('productDetail.postalCode'), product.manufacturingPostalCode],
              [t('productDetail.city'), product.manufacturingCity],
              [t('productDetail.region'), product.manufacturingState],
              [t('productDetail.country'), product.manufacturingCountry],
              [
                t('productDetail.gpsCoordinates'),
                lat && lng ? (
                  <a
                    href={`https://www.google.com/maps?q=${lat},${lng}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 text-primary underline underline-offset-4"
                  >
                    <MapPin className="h-4 w-4" />
                    {lat}, {lng}
                  </a>
                ) : null,
              ],
            ]}
          />

          <section className="rounded-[10px] border bg-card p-5 sm:p-6">
            <h2 className="mb-4 text-base font-semibold">{t('productDetail.certAndWarningsSection')}</h2>
            <div className="flex flex-wrap gap-2">
              {product.organic && <Badge className="bg-verified/10 text-verified hover:bg-verified/10">{t('certifications.organic')}</Badge>}
              {product.vegetarian && <Badge className="bg-verified/10 text-verified hover:bg-verified/10">{t('certifications.vegetarian')}</Badge>}
              {product.vegan && <Badge className="bg-verified/10 text-verified hover:bg-verified/10">{t('certifications.vegan')}</Badge>}
              {product.pregnancyWarning && <Badge variant="outline">{t('warnings.pregnancyBadge')}</Badge>}
              {product.ageWarning && <Badge variant="outline">{t('warnings.ageBadge')}</Badge>}
              {product.drivingWarning && <Badge variant="outline">{t('warnings.drivingBadge')}</Badge>}
              {!product.organic && !product.vegetarian && !product.vegan &&
                !product.pregnancyWarning && !product.ageWarning && !product.drivingWarning && (
                  <span className="text-muted-foreground">{t('productDetail.noneSet')}</span>
                )}
            </div>
          </section>

          <section className="rounded-[10px] border bg-card p-5 sm:p-6">
            <h2 className="mb-4 text-base font-semibold">{t('productDetail.productImageSection')}</h2>
            <div className="flex h-72 items-center justify-center overflow-hidden rounded-md bg-muted p-2">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt={product.name} className="block max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-muted-foreground">{t('productDetail.noImageYet')}</span>
              )}
            </div>
            {product.canEdit ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadImageMutation.isPending}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  {uploadImageMutation.isPending
                    ? t('productDetail.uploading')
                    : product.imageUrl
                      ? t('productDetail.replaceImage')
                      : t('productDetail.uploadImage')}
                </Button>
                {product.imageUrl && (
                  <Button
                    variant="outline"
                    className="border-destructive/40 text-destructive hover:border-destructive hover:bg-destructive/5"
                    onClick={() => deleteImageMutation.mutate()}
                    disabled={deleteImageMutation.isPending}
                  >
                    {t('productDetail.removeImage')}
                  </Button>
                )}
                <span className="text-sm text-muted-foreground">{t('productDetail.imageHint')}</span>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">{t('productDetail.onlyOwnerCanChangeImage')}</p>
            )}
          </section>
        </div>

        <aside className="order-first min-w-0 lg:order-none lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-[10px] border bg-card p-5 sm:p-6">
            <h2 className="text-base font-semibold">{t('productDetail.bottleLabelSection')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('productDetail.bottleLabelDesc')}
            </p>
            <div className="mt-4 rounded-sm bg-muted p-4">
              <WineLabel
                ref={labelRef}
                product={product}
                qrUrl={dppUrl}
                className="mx-auto h-auto w-full max-w-[320px] shadow-[0_1px_3px_hsl(var(--foreground)/0.15)]"
              />
            </div>
            <div className="mt-4 grid gap-2">
              <Button onClick={() => labelRef.current && downloadSvg(labelRef.current, `${product.name}-label.svg`)}>
                <Download className="mr-2 h-4 w-4" />
                {t('productDetail.downloadLabelSvg')}
              </Button>
              <Button
                variant="outline"
                onClick={() => labelRef.current && printSvg(labelRef.current, `${product.name} label`)}
              >
                <Printer className="mr-2 h-4 w-4" />
                {t('productDetail.printLabel')}
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={downloadQr}>
                  <QrCode className="mr-2 h-4 w-4" />
                  {t('productDetail.qrSvg')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => downloadQrPng(dppUrl, `${product.name}-dpp-qr.png`)}
                >
                  <QrCode className="mr-2 h-4 w-4" />
                  {t('productDetail.qrPng')}
                </Button>
              </div>
              <Button variant="outline" asChild>
                <a href={dppUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  {t('productDetail.openPublicPassport')}
                </a>
              </Button>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-md bg-muted px-3 py-2">
              <span className="flex-1 truncate text-sm text-muted-foreground">{dppUrl}</span>
              <Button variant="ghost" size="icon" onClick={() => handleCopyLink(dppUrl)} aria-label={t('productDetail.copyPassportLink')}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            {(product.externalLink || product.redirectLink) && (
              <dl className="mt-4 space-y-2 text-sm">
                {product.externalLink && (
                  <div>
                    <dt className="text-muted-foreground">{t('productDetail.externalLink')}</dt>
                    <dd className="truncate">{product.externalLink}</dd>
                  </div>
                )}
                {product.redirectLink && (
                  <div>
                    <dt className="text-muted-foreground">{t('productDetail.redirectsTo')}</dt>
                    <dd className="truncate">{product.redirectLink}</dd>
                  </div>
                )}
              </dl>
            )}
          </section>
        </aside>
      </div>

      <ProductPreviewModal product={product} isOpen={showPreview} onClose={() => setShowPreview(false)} />
      <DeleteConfirmationModal
        product={product}
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={() => {
          deleteProductMutation.mutate(product.id);
          setShowDeleteModal(false);
        }}
        isLoading={deleteProductMutation.isPending}
      />
    </div>
  );
}
