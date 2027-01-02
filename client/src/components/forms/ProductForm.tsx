import { useTranslation } from 'react-i18next';
import { translateOption } from '@/i18n/helpers';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useState, useEffect, useRef } from 'react';
import { z } from 'zod';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { operatorTypeOptions, wineTypeOptions } from '@/lib/mock-data';
import type { Product } from '@shared/schema';
import { insertProductSchema } from '@shared/schema';
import { apiFetch, apiRequest } from '@/lib/queryClient';
import { Label } from '../ui/label';
import IngredientPicker from './IngredientPicker';
import {
  MapPin,
  LocateFixed,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  detectAutomaticLocation,
  searchCoordinatesFromAddress,
  type LocationDetails,
} from '@/lib/geolocation';

const productFormSchema = insertProductSchema;
type ProductFormData = z.infer<typeof productFormSchema>;

interface ProductFormProps {
  product?: Product;
  onSubmit: (data: ProductFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export default function ProductForm({
  product,
  onSubmit,
  onCancel,
  isLoading = false,
}: ProductFormProps) {
  const { t } = useTranslation();
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // Manufacturing location state
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [isSearchingCoordinates, setIsSearchingCoordinates] = useState(false);
  const [addressSearchQuery, setAddressSearchQuery] = useState('');
  const [locationStatus, setLocationStatus] = useState<{
    type: 'idle' | 'detecting' | 'success' | 'fallback' | 'error';
    message: string;
  }>({ type: 'idle', message: '' });

  const form = useForm<ProductFormData>({
    resolver: zodResolver(productFormSchema),
    // null -> undefined so optional zod fields accept stored values; unknown keys are stripped
    defaultValues: product
      ? ({
          ...Object.fromEntries(Object.entries(product).map(([k, v]) => [k, v ?? undefined])),
          manufacturingLatitude: product.manufacturingLatitude || product.latitude || undefined,
          manufacturingLongitude: product.manufacturingLongitude || product.longitude || undefined,
          latitude: product.latitude || product.manufacturingLatitude || undefined,
          longitude: product.longitude || product.manufacturingLongitude || undefined,
        } as ProductFormData)
      : {
          name: '',
          organic: false,
          vegetarian: false,
          vegan: false,
          manufacturingLocation: '',
          manufacturingAddress: '',
          manufacturingCity: '',
          manufacturingState: '',
          manufacturingCountry: '',
          manufacturingPostalCode: '',
          manufacturingLatitude: '',
          manufacturingLongitude: '',
          latitude: '',
          longitude: '',
        },
  });

  const applyLocationToForm = (loc: Partial<LocationDetails>, overwriteEmpty = false) => {
    const setField = (
      name:
        | 'latitude'
        | 'manufacturingLatitude'
        | 'longitude'
        | 'manufacturingLongitude'
        | 'manufacturingLocation'
        | 'manufacturingAddress'
        | 'manufacturingCity'
        | 'manufacturingState'
        | 'manufacturingCountry'
        | 'manufacturingPostalCode',
      val?: string,
    ) => {
      if (overwriteEmpty || val) {
        form.setValue(name, val || '', { shouldDirty: true });
      }
    };

    setField('latitude', loc.latitude);
    setField('manufacturingLatitude', loc.latitude);
    setField('longitude', loc.longitude);
    setField('manufacturingLongitude', loc.longitude);
    setField('manufacturingLocation', loc.manufacturingLocation);
    setField('manufacturingAddress', loc.manufacturingAddress);
    setField('manufacturingCity', loc.manufacturingCity);
    setField('manufacturingState', loc.manufacturingState);
    setField('manufacturingCountry', loc.manufacturingCountry);
    setField('manufacturingPostalCode', loc.manufacturingPostalCode);
  };

  const handleFetchAutoLocation = async (isManual = false) => {
    void isManual;
    setAddressSearchQuery('');
    setIsDetectingLocation(true);
    setLocationStatus({
      type: 'detecting',
      message: t('productForm.autoFetchingMsg'),
    });

    try {
      const loc = await detectAutomaticLocation();
      applyLocationToForm(loc, false);

      setLocationStatus({
        type: loc.source === 'gps' ? 'success' : 'fallback',
        message:
          loc.source === 'gps'
            ? t('productForm.gpsFetchedMsg')
            : t('productForm.ipFallbackMsg'),
      });
    } catch (err: any) {
      console.warn('Auto location detection failed:', err);
      setLocationStatus({
        type: 'error',
        message: t('productForm.autoLocationUnavailableMsg'),
      });
    } finally {
      setIsDetectingLocation(false);
    }
  };

  // Automatically fetch manufacturing location on initial load when adding a new product
  useEffect(() => {
    if (!product) {
      handleFetchAutoLocation(false);
    }
  }, [product]);

  const handleSearchCoordinates = async () => {
    const query =
      addressSearchQuery.trim() ||
      form.getValues('manufacturingAddress') ||
      form.getValues('manufacturingLocation') ||
      [
        form.getValues('manufacturingPostalCode'),
        form.getValues('manufacturingCity'),
        form.getValues('manufacturingState'),
        form.getValues('manufacturingCountry'),
      ]
        .filter(Boolean)
        .join(', ');

    if (!query) {
      setLocationStatus({
        type: 'error',
        message: t('productForm.searchMissingQueryMsg'),
      });
      return;
    }

    setIsSearchingCoordinates(true);
    try {
      const result = await searchCoordinatesFromAddress(query);
      if (result) {
        applyLocationToForm(result, true);
        setLocationStatus({
          type: 'success',
          message: t('productForm.coordsUpdatedMsg', {
            lat: result.latitude,
            lng: result.longitude,
          }),
        });
      } else {
        setLocationStatus({
          type: 'error',
          message: t('productForm.coordsNotFoundMsg'),
        });
      }
    } catch {
      setLocationStatus({
        type: 'error',
        message: t('productForm.coordsSearchFailedMsg'),
      });
    } finally {
      setIsSearchingCoordinates(false);
    }
  };

  return (
    <div className="space-y-8">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          {/* Product Information */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.productInfoCard')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.nameLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.namePlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.nameHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="brand"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.brandLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.brandPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.brandHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="netVolume"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.netVolumeLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.netVolumePlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.netVolumeHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {/*<FormField
                  control={form.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SKU</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. WIN-001" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ean"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>EAN</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. 1234567890123" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />*/}
              </div>
            </CardContent>
          </Card>

          {/* Wine Details */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.wineDetailsCard')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="vintage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.vintageLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.vintagePlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.vintageHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="wineType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.wineTypeLabel')}</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value || undefined}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={t('productForm.wineTypePlaceholder')} />
                          </SelectTrigger>
                        </FormControl>
                        <Label className="text-xs text-muted-foreground">
                          {t('productForm.wineTypeHelp')}
                        </Label>
                        <SelectContent>
                          {wineTypeOptions.map((type) => (
                            <SelectItem key={type} value={type}>
                              {translateOption(t, 'wineTypes', type)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sugarContent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.sugarContentLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.sugarContentPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.sugarContentHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="appellation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.appellationLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.appellationPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.appellationHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="alcoholContent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.alcoholContentLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.alcoholContentPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.alcoholContentHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {/*<FormField
                  control={form.control}
                  name="countryOfOrigin"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Country of Origin</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. France" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />*/}
              </div>
            </CardContent>
          </Card>

          {/* Ingredients */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.ingredientsCard')}</CardTitle>
              <CardDescription>
                {t('productForm.ingredientsCardDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <FormField
                control={form.control}
                name="ingredientIds"
                render={({ field }) => (
                  <FormItem>
                    <IngredientPicker value={field.value} onChange={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="packagingGases"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('productForm.packagingGasesLabel')}</FormLabel>
                    <FormControl>
                      <select
                        {...field}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      >
                        <option value="">{t('packagingGases.none')}</option>
                        <option value="may_happen">
                          {t('packagingGases.may_happen')}
                        </option>
                        <option value="bottled">{t('packagingGases.bottled')}</option>
                      </select>
                    </FormControl>
                    <Label className="text-xs text-muted-foreground">
                      {t('productForm.packagingGasesHelp')}
                    </Label>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Nutrition Information */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.nutritionCard')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="portionSize"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.portionSizeLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.portionSizePlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.portionSizeHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {/*<FormField
                  control={form.control}
                  name="kcal"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Calories (kcal)</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. 85" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />*/}
                <div className="flex gap-4">
                  <FormField
                    control={form.control}
                    name="kcal"
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormLabel>{t('productForm.energyKcalLabel')}</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            placeholder={t('productForm.energyKcalPlaceholder')}
                            onChange={(e) => {
                              const value = e.target.value;
                              field.onChange(value);
                              form.setValue(
                                'kj',
                                value ? (parseFloat(value) * 4.184).toFixed(2) : '',
                              );
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="kj"
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormLabel>{t('productForm.energyKjLabel')}</FormLabel>
                        <FormControl>
                          <Input {...field} type="number" placeholder={t('productForm.energyKjPlaceholder')} readOnly />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="fat"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('nutrition.fat')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.fatPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">{t('productForm.fatHelp')}</Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="carbohydrates"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('nutrition.carbohydrates')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.carbohydratesPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">{t('productForm.carbohydratesHelp')}</Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="saturates"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('nutrition.saturates')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.saturatesPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">{t('productForm.saturatesHelp')}</Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sugar"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('nutrition.sugar')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.sugarPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">{t('productForm.sugarHelp')}</Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="protein"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('nutrition.protein')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.proteinPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">{t('productForm.proteinHelp')}</Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="salt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('nutrition.salt')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.saltPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">{t('productForm.saltHelp')}</Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Responsible Consumption */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.responsibleConsumptionCard')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-6">
                <FormField
                  control={form.control}
                  name="pregnancyWarning"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-x-6">
                      <div className="flex items-center space-x-4">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>{t('warnings.pregnancyFormTitle')}</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            {t('warnings.pregnancyFormDesc')}
                          </p>
                        </div>
                      </div>
                      <img src="/pregnancy.svg" alt={t('warnings.pregnancyAlt')} className="w-10 h-10" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ageWarning"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-x-6">
                      <div className="flex items-center space-x-4">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>{t('warnings.ageFormTitle')}</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            {t('warnings.ageFormDesc')}
                          </p>
                        </div>
                      </div>
                      <img src="/below18.svg" alt={t('warnings.ageAlt')} className="w-10 h-10" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="drivingWarning"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-x-6">
                      <div className="flex items-center space-x-4">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>{t('warnings.drivingFormTitle')}</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            {t('warnings.drivingFormDesc')}
                          </p>
                        </div>
                      </div>
                      <img src="/nocar.svg" alt={t('warnings.drivingAlt')} className="w-10 h-10" />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Certifications */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.certificationsCard')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-6">
                <FormField
                  control={form.control}
                  name="organic"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-x-4">
                      <div className="flex items-center space-x-4">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>{t('certifications.organic')}</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            {t('certifications.organicDesc')}
                          </p>
                        </div>
                      </div>
                      <img src="/organic.svg" alt={t('certifications.organic')} className="w-10 h-10" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="vegetarian"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-x-4">
                      <div className="flex items-center space-x-4">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>{t('certifications.vegetarian')}</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            {t('certifications.vegetarianDesc')}
                          </p>
                        </div>
                      </div>
                      <img src="/veg.svg" alt={t('certifications.vegetarian')} className="w-10 h-10" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="vegan"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-x-4">
                      <div className="flex items-center space-x-4">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>{t('certifications.vegan')}</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            {t('certifications.veganDesc')}
                          </p>
                        </div>
                      </div>
                      <img src="/vegan.svg" alt={t('certifications.vegan')} className="w-10 h-10" />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Manufacturing Location Details */}
          <Card className="border-verified/30 shadow-sm">
            <CardHeader className="border-b pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-verified/10 text-verified rounded-lg">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <CardTitle className="text-xl">{t('productForm.manufacturingCard')}</CardTitle>
                      <CardDescription className="mt-1">
                        {t('productForm.manufacturingCardDesc')}
                      </CardDescription>
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={() => handleFetchAutoLocation(true)}
                  disabled={isDetectingLocation}
                  className="min-h-11 gap-2 self-start sm:self-auto"
                >
                  {isDetectingLocation ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t('productForm.fetchingLocation')}</span>
                    </>
                  ) : (
                    <>
                      <LocateFixed className="w-4 h-4" />
                      <span>{t('productForm.autoFetchLocation')}</span>
                    </>
                  )}
                </Button>
              </div>

              {/* Status Banner */}
              {locationStatus.message && (
                <div
                  className={`mt-4 p-3 rounded-lg flex items-start gap-3 text-sm transition-all ${
                    locationStatus.type === 'success'
                      ? 'bg-verified/10 text-verified border border-verified/30'
                      : locationStatus.type === 'fallback'
                        ? 'bg-primary/5 text-primary border border-primary/20'
                        : locationStatus.type === 'detecting'
                          ? 'bg-muted text-foreground border border-border'
                          : 'bg-muted text-foreground border border-border'
                  }`}
                >
                  {locationStatus.type === 'detecting' ? (
                    <Loader2 className="w-4 h-4 mt-0.5 animate-spin flex-shrink-0 text-verified" />
                  ) : locationStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0 text-verified" />
                  ) : (
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-muted-foreground" />
                  )}
                  <div className="flex-1">
                    <p>{locationStatus.message}</p>
                  </div>
                </div>
              )}
            </CardHeader>

            <CardContent className="space-y-6 pt-6">
              {/* Coordinate Search & GPS Coordinates grouped together */}
              <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-verified" />
                    <span>{t('productForm.coordSearchHeading')}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      value={addressSearchQuery}
                      onChange={(e) => setAddressSearchQuery(e.target.value)}
                      placeholder={t('productForm.coordSearchPlaceholder')}
                      className="bg-white text-sm"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSearchCoordinates();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      onClick={handleSearchCoordinates}
                      disabled={isSearchingCoordinates}
                      className="whitespace-nowrap"
                    >
                      {isSearchingCoordinates ? (
                        <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                      ) : (
                        <Search className="w-4 h-4 mr-1.5" />
                      )}
                      {t('productForm.findCoordinates')}
                    </Button>
                  </div>
                </div>

                <div className="border-t border-border/70 pt-4 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{t('productForm.gpsCoordinatesHeading')}</span>
                      <span className="text-xs text-muted-foreground">
                        {t('productForm.gpsFormatNote')}
                      </span>
                    </div>

                    {form.watch('latitude') && form.watch('longitude') && (
                      <div className="flex items-center gap-2 text-xs">
                        <a
                          href={`https://www.google.com/maps?q=${form.watch('latitude')},${form.watch('longitude')}`}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-verified hover:text-verified font-medium underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {t('productForm.previewOnMap')}
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="latitude"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center justify-between">
                            <span>{t('productForm.latitudeLabel')}</span>
                            <span className="text-xs text-muted-foreground font-normal">
                              {t('productForm.latitudeRange')}
                            </span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                field.onChange(val);
                                form.setValue('manufacturingLatitude', val);
                              }}
                              placeholder={t('productForm.latitudePlaceholder')}
                              className="bg-white font-mono text-sm"
                            />
                          </FormControl>
                          <Label className="text-xs text-muted-foreground">
                            {t('productForm.latitudeHelp')}
                          </Label>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="longitude"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center justify-between">
                            <span>{t('productForm.longitudeLabel')}</span>
                            <span className="text-xs text-muted-foreground font-normal">
                              {t('productForm.longitudeRange')}
                            </span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                field.onChange(val);
                                form.setValue('manufacturingLongitude', val);
                              }}
                              placeholder={t('productForm.longitudePlaceholder')}
                              className="bg-white font-mono text-sm"
                            />
                          </FormControl>
                          <Label className="text-xs text-muted-foreground">
                            {t('productForm.longitudeHelp')}
                          </Label>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              </div>

              {/* European / French Address Format Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="manufacturingLocation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.facilityLabel')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder={t('productForm.facilityPlaceholder')}
                        />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.facilityHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="manufacturingAddress"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.streetLabel')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder={t('productForm.streetPlaceholder')}
                        />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.streetHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="manufacturingPostalCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.postalCodeLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value || ''} placeholder={t('productForm.postalCodePlaceholder')} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="manufacturingCity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.cityLabel')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder={t('productForm.cityPlaceholder')}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="manufacturingState"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.stateLabel')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value || ''}
                          placeholder={t('productForm.statePlaceholder')}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="manufacturingCountry"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.countryLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value || ''} placeholder={t('productForm.countryPlaceholder')} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Food Business Operator */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.fboCard')}</CardTitle>
              <CardDescription>
                {t('productForm.fboCardDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="operatorType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.operatorTypeLabel')}</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value || undefined}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={t('productForm.operatorTypePlaceholder')} />
                          </SelectTrigger>
                        </FormControl>
                        <Label className="text-xs text-muted-foreground">
                          {t('productForm.operatorTypeHelp')}
                        </Label>
                        <SelectContent>
                          {operatorTypeOptions.map((type) => (
                            <SelectItem key={type} value={type}>
                              {translateOption(t, 'operatorTypes', type)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="operatorName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.operatorNameLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.operatorNamePlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.operatorNameHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="operatorAddress"
                render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.operatorAddressLabel')}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          placeholder={t('productForm.operatorAddressPlaceholder')}
                          className="h-20"
                        />
                      </FormControl>
                    <Label className="text-xs text-muted-foreground">
                      {t('productForm.operatorAddressHelp')}
                    </Label>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="operatorInfo"
                render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.operatorInfoLabel')}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          placeholder={t('productForm.operatorInfoPlaceholder')}
                          className="h-20"
                        />
                      </FormControl>
                    <Label className="text-xs text-muted-foreground">
                      {t('productForm.operatorInfoHelp')}
                    </Label>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Logistics */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.logisticsCard')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="countryOfOrigin"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.countryOfOriginLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.countryOfOriginPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.countryOfOriginHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.skuLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.skuPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.skuHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ean"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.eanLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('productForm.eanPlaceholder')} />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.eanHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Portability */}
          <Card>
            <CardHeader>
              <CardTitle>{t('productForm.portabilityCard')}</CardTitle>
              <CardDescription>
                {t('productForm.portabilityCardDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-3.5 bg-verified/10 border border-verified/30 rounded-lg flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-verified flex-shrink-0 mt-0.5" />
                <div className="text-xs text-foreground leading-relaxed">
                  <p className="font-semibold text-sm text-foreground mb-0.5">
                    {t('productForm.autoDppTitle')}
                  </p>
                  {t('productForm.autoDppDesc')}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="externalLink"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.externalLinkLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} type="url" placeholder="https://example.com/product" />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.externalLinkHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="redirectLink"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('productForm.redirectLinkLabel')}</FormLabel>
                      <FormControl>
                        <Input {...field} type="url" placeholder="https://redirect.com/product" />
                      </FormControl>
                      <Label className="text-xs text-muted-foreground">
                        {t('productForm.redirectLinkHelp')}
                      </Label>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="imageUrl"
                  render={({ field }) => (
                    <FormItem className="md:col-span-2">
                      <FormLabel>{t('productForm.productImageLabel')}</FormLabel>
                      <FormControl>
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            ref={imageInputRef}
                            type="file"
                            accept="image/*"
                            disabled={isUploadingImage}
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;

                              setSelectedImageName(file.name);
                              setIsUploadingImage(true);
                              setImageUploadError(null);
                              const formData = new FormData();
                              formData.append('file', file);

                              try {
                                const response = await apiFetch('/api/get-url', {
                                  method: 'POST',
                                  body: formData,
                                });

                                const data = await response.json().catch(() => ({}));
                                if (!response.ok) {
                                  throw new Error(
                                    data.error || `Image upload failed (${response.status})`,
                                  );
                                }
                                if (typeof data.url !== 'string' || !data.url) {
                                  throw new Error('Image upload returned no image URL.');
                                }

                                field.onChange(data.url);
                              } catch (error) {
                                console.error('Upload failed:', error);
                                setImageUploadError(
                                  error instanceof Error
                                    ? error.message
                                    : 'Image upload failed. Please try again.',
                                );
                              } finally {
                                setIsUploadingImage(false);
                              }
                            }}
                          />
                          <Button
                            type="button"
                            onClick={() => imageInputRef.current?.click()}
                            disabled={isUploadingImage}
                            className="min-h-11 gap-2 font-medium shadow-sm"
                          >
                            {isUploadingImage ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>{t('productForm.uploadingImage')}</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-4 h-4" />
                                <span>
                                  {field.value
                                    ? t('productForm.changeProductImage')
                                    : t('productForm.chooseProductImage')}
                                </span>
                              </>
                            )}
                          </Button>
                          <span className="text-sm text-muted-foreground">
                            {selectedImageName ||
                              (field.value ? t('productForm.imageUploaded') : t('productForm.imageSpecHint'))}
                          </span>
                        </div>
                      </FormControl>

                      {field.value && (
                        <div className="mt-3">
                          <img
                            src={field.value}
                            alt="Uploaded"
                            className="w-32 h-32 object-cover rounded-md border"
                          />
                        </div>
                      )}
                      {imageUploadError && (
                        <p role="alert" className="text-sm text-destructive">
                          {imageUploadError}
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Form Actions */}
          <div className="flex justify-end space-x-4">
            <Button type="button" variant="outline" onClick={onCancel} disabled={isLoading}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isLoading || isUploadingImage}>
              {isUploadingImage
                ? t('productForm.uploadingImage')
                : isLoading
                  ? t('common.saving')
                  : product
                    ? t('productForm.saveChanges')
                    : t('productForm.createProduct')}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
