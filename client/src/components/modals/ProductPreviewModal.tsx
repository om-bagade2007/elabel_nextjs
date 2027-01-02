import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import type { Product, ProductWithIngredients, Ingredient } from '@shared/schema';
import { ExternalLink } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatVolume } from '@/components/label/WineLabel';
import { translateAllergen, translateOption } from '@/i18n/helpers';

interface ProductPreviewModalProps {
  product: (Product & Partial<ProductWithIngredients>) | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function ProductPreviewModal({
  product,
  isOpen,
  onClose,
}: ProductPreviewModalProps) {
  const { t } = useTranslation();
  const { data: allIngredients = [] } = useQuery<Ingredient[]>({
    queryKey: ['/api/ingredients'],
    enabled: isOpen && !product?.ingredients && !!product?.ingredientIds?.length,
  });

  if (!product) return null;

  const ingredients =
    product.ingredients ||
    (product.ingredientIds?.length
      ? (product.ingredientIds
          .map((id) => allIngredients.find((i) => i.id === id))
          .filter(Boolean) as Ingredient[])
      : []);

  const allergens = Array.from(
    new Set(ingredients.flatMap((i) => i.allergens || []).map((a) => translateAllergen(t, a))),
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">{product.name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Product Image */}
          <div className="w-full max-w-4xl h-[min(60vh,32rem)] mx-auto bg-muted rounded-lg flex items-center justify-center overflow-hidden p-2">
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                className="block max-w-full max-h-full object-contain"
              />
            ) : (
              <span className="text-muted-foreground">{t('modals.previewNoImage')}</span>
            )}
          </div>

          {/* Basic Information */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h3 className="font-semibold mb-2">{t('modals.previewBrand')}</h3>
              <p className="text-muted-foreground">{product.brand || t('common.notSpecified')}</p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">{t('modals.previewNetVolume')}</h3>
              <p className="text-muted-foreground">{formatVolume(product.netVolume) || t('common.notSpecified')}</p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">{t('modals.previewVintage')}</h3>
              <p className="text-muted-foreground">{product.vintage || t('common.notSpecified')}</p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">{t('modals.previewWineType')}</h3>
              <p className="text-muted-foreground">
                {product.wineType ? translateOption(t, 'wineTypes', product.wineType) : t('common.notSpecified')}
              </p>
            </div>
          </div>

          {/* Ingredients */}
          {ingredients.length > 0 && (
            <>
              <Separator />
              <div>
                <h3 className="text-lg font-semibold mb-4">{t('modals.previewIngredients')}</h3>
                <p className="leading-relaxed">
                  {ingredients.map((ing, i) => (
                    <span key={ing.id} className={ing.allergens?.length ? 'font-bold' : undefined}>
                      {ing.name}
                      {ing.eNumber && ` (${ing.eNumber})`}
                      {i < ingredients.length - 1 ? ', ' : '.'}
                    </span>
                  ))}
                </p>
                {allergens.length > 0 && (
                  <p className="mt-3 rounded-md border-l-4 border-primary bg-primary/5 px-3 py-2 text-sm">
                    <span className="font-semibold">{t('publicPassport.contains')}</span> {allergens.join(', ')}
                  </p>
                )}
                {product.packagingGases && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    {translateOption(t, 'packagingGases', product.packagingGases)}
                  </p>
                )}
              </div>
            </>
          )}

          <Separator />

          {/* Nutrition Declaration */}
          <div>
            <h3 className="text-lg font-semibold mb-4">{t('modals.previewNutrition')}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewEnergy')}</h4>
                <p className="text-sm text-muted-foreground">
                  {product.kcal ? `${product.kcal} kcal` : ''}
                  {product.kcal && product.kj ? ' / ' : ''}
                  {product.kj ? `${product.kj} kJ` : ''}
                  {!product.kcal && !product.kj && t('common.notSpecified')}
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewFat')}</h4>
                <p className="text-sm text-muted-foreground">{product.fat || '0g'}</p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewCarbohydrates')}</h4>
                <p className="text-sm text-muted-foreground">{product.carbohydrates || t('common.notSpecified')}</p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewSugarContent')}</h4>
                <p className="text-sm text-muted-foreground">{product.sugarContent || t('common.notSpecified')}</p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewAlcoholContent')}</h4>
                <p className="text-sm text-muted-foreground">
                  {product.alcoholContent
                    ? product.alcoholContent.includes('%')
                      ? product.alcoholContent
                      : `${product.alcoholContent}%`
                    : t('common.notSpecified')}
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewPortionSize')}</h4>
                <p className="text-sm text-muted-foreground">{product.portionSize || t('common.notSpecified')}</p>
              </div>
            </div>
          </div>

          <Separator />

          {/* Certifications */}
          <div>
            <h3 className="text-lg font-semibold mb-4">{t('modals.previewCertifications')}</h3>
            <div className="flex flex-wrap gap-2">
              {product.organic && (
                <Badge variant="secondary" className="bg-verified/10 text-verified border-verified/30">
                  {t('certifications.organic')}
                </Badge>
              )}
              {product.vegetarian && (
                <Badge variant="secondary" className="bg-verified/10 text-verified border-verified/30">
                  {t('certifications.vegetarian')}
                </Badge>
              )}
              {product.vegan && (
                <Badge variant="secondary" className="bg-verified/10 text-verified border-verified/30">
                  {t('certifications.vegan')}
                </Badge>
              )}
              {!product.organic && !product.vegetarian && !product.vegan && (
                <span className="text-muted-foreground">{t('certifications.none')}</span>
              )}
            </div>
          </div>

          {/* Responsible Consumption Warnings */}
          {(product.pregnancyWarning || product.ageWarning || product.drivingWarning) && (
            <>
              <Separator />
              <div>
                <h3 className="text-lg font-semibold mb-4">{t('modals.previewResponsibleConsumption')}</h3>
                <div className="flex flex-wrap items-center gap-6">
                  {product.pregnancyWarning && (
                    <div className="flex items-center gap-2.5">
                      <img src="/pregnancy.svg" alt={t('warnings.pregnancyAlt')} className="w-8 h-8" />
                      <span className="text-sm text-muted-foreground">
                        {t('warnings.pregnancyPreview')}
                      </span>
                    </div>
                  )}
                  {product.ageWarning && (
                    <div className="flex items-center gap-2.5">
                      <img src="/below18.svg" alt={t('warnings.ageAlt')} className="w-8 h-8" />
                      <span className="text-sm text-muted-foreground">
                        {t('warnings.agePreview')}
                      </span>
                    </div>
                  )}
                  {product.drivingWarning && (
                    <div className="flex items-center gap-2.5">
                      <img src="/nocar.svg" alt={t('warnings.drivingAlt')} className="w-8 h-8" />
                      <span className="text-sm text-muted-foreground">{t('warnings.drivingPreview')}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Food Business Operator Details */}
          {(product.operatorName ||
            product.operatorType ||
            product.operatorAddress ||
            product.operatorInfo) && (
            <>
              <Separator />
              <div>
                <h3 className="text-lg font-semibold mb-4">{t('modals.previewFboTitle')}</h3>
                <div className="space-y-2">
                  {product.operatorType && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewOperatorType')}</h4>
                      <p className="text-sm text-muted-foreground">
                        {translateOption(t, 'operatorTypes', product.operatorType)}
                      </p>
                    </div>
                  )}
                  {product.operatorName && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewOperatorName')}</h4>
                      <p className="text-sm text-muted-foreground">{product.operatorName}</p>
                    </div>
                  )}
                  {product.operatorAddress && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewAddress')}</h4>
                      <p className="text-sm text-muted-foreground">{product.operatorAddress}</p>
                    </div>
                  )}
                  {product.operatorInfo && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewAdditionalInfo')}</h4>
                      <p className="text-sm text-muted-foreground">{product.operatorInfo}</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Manufacturing Location Details */}
          {(product.manufacturingLocation ||
            product.manufacturingAddress ||
            product.manufacturingCity ||
            product.manufacturingCountry ||
            product.latitude ||
            product.manufacturingLatitude) && (
            <>
              <Separator />
              <div>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                  <h3 className="text-lg font-semibold">{t('modals.previewManufacturingTitle')}</h3>
                  {(product.latitude || product.manufacturingLatitude) &&
                    (product.longitude || product.manufacturingLongitude) && (
                      <a
                        href={`https://www.google.com/maps?q=${product.latitude || product.manufacturingLatitude},${product.longitude || product.manufacturingLongitude}`}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-verified bg-verified/10 hover:bg-verified/10 rounded-md border border-verified/30 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {t('modals.previewOpenMaps')}
                      </a>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {product.manufacturingLocation && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewFacility')}</h4>
                      <p className="text-sm text-muted-foreground">{product.manufacturingLocation}</p>
                    </div>
                  )}
                  {product.manufacturingAddress && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewAddress')}</h4>
                      <p className="text-sm text-muted-foreground">{product.manufacturingAddress}</p>
                    </div>
                  )}
                  {(product.manufacturingPostalCode || product.manufacturingCity || product.manufacturingState) && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewPostalCityRegion')}</h4>
                      <p className="text-sm text-muted-foreground">
                        {[
                          [product.manufacturingPostalCode, product.manufacturingCity]
                            .filter(Boolean)
                            .join(' '),
                          product.manufacturingState,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    </div>
                  )}
                  {product.manufacturingCountry && (
                    <div>
                      <h4 className="font-medium">{t('modals.previewCountry')}</h4>
                      <p className="text-sm text-muted-foreground">{product.manufacturingCountry}</p>
                    </div>
                  )}
                  {(product.latitude || product.manufacturingLatitude) && (
                    <div className="col-span-2">
                      <h4 className="font-medium">{t('modals.previewGpsCoords')}</h4>
                      <p className="text-sm text-muted-foreground font-mono">
                        {product.latitude || product.manufacturingLatitude},{' '}
                        {product.longitude || product.manufacturingLongitude}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <Separator />

          {/* Additional Details */}
          <div>
            <h3 className="text-lg font-semibold mb-4">{t('modals.previewAdditionalDetails')}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewCountryOfOrigin')}</h4>
                <p className="text-sm text-muted-foreground">
                  {product.countryOfOrigin || t('common.notSpecified')}
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewAppellation')}</h4>
                <p className="text-sm text-muted-foreground">{product.appellation || t('common.notSpecified')}</p>
              </div>
              <div>
                <h4 className="font-medium mb-2">SKU</h4>
                <p className="text-sm text-muted-foreground">{product.sku || t('common.notSpecified')}</p>
              </div>
              <div>
                <h4 className="font-medium mb-2">EAN</h4>
                <p className="text-sm text-muted-foreground">{product.ean || t('common.notSpecified')}</p>
              </div>
              <div>
                <h4 className="font-medium mb-2">{t('modals.previewPackagingGases')}</h4>
                <p className="text-sm text-muted-foreground">
                  {product.packagingGases
                    ? translateOption(t, 'packagingGases', product.packagingGases)
                    : t('common.notSpecified')}
                </p>
              </div>
              {product.qrUrl && (
                <div className="col-span-2">
                  <h4 className="font-medium mb-2">{t('modals.previewPublicPassportLink')}</h4>
                  <a
                    href={product.qrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1.5 break-all"
                  >
                    {product.qrUrl}
                    <ExternalLink className="h-3.5 w-3.5 flex-shrink-0" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
