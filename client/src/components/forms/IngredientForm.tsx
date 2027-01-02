import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { categoryOptions, allergenOptions } from '@/lib/mock-data';
import { translateAllergen, translateOption } from '@/i18n/helpers';
import type { Ingredient } from '@shared/schema';

const buildIngredientSchema = (requiredMsg: string) =>
  z.object({
    name: z.string().min(1, requiredMsg),
    category: z.string().optional(),
    eNumber: z.string().optional(),
    details: z.string().optional(),
    allergens: z.array(z.string()).default([]),
  });

type IngredientFormData = z.infer<ReturnType<typeof buildIngredientSchema>>;

interface IngredientFormProps {
  ingredient?: Ingredient;
  onSubmit: (data: IngredientFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export default function IngredientForm({
  ingredient,
  onSubmit,
  onCancel,
  isLoading = false,
}: IngredientFormProps) {
  const { t } = useTranslation();
  const form = useForm<IngredientFormData>({
    resolver: zodResolver(buildIngredientSchema(t('ingredientForm.nameRequired'))),
    defaultValues: ingredient
      ? {
          name: ingredient.name,
          category: ingredient.category || '',
          eNumber: ingredient.eNumber || '',
          details: ingredient.details || '',
          allergens: ingredient.allergens || [],
        }
      : {
          name: '',
          category: '',
          eNumber: '',
          details: '',
          allergens: [],
        },
  });

  const allergens = form.watch('allergens');

  const handleAllergenChange = (allergen: string, checked: boolean) => {
    if (checked) {
      form.setValue('allergens', [...allergens, allergen]);
    } else {
      form.setValue(
        'allergens',
        allergens.filter((a) => a !== allergen),
      );
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        {/* Ingredient Information */}
        <Card>
          <CardHeader>
            <CardTitle>{t('ingredientForm.infoCard')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('ingredientForm.nameLabel')}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder={t('ingredientForm.namePlaceholder')} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('ingredientForm.categoryLabel')}</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t('ingredientForm.categoryPlaceholder')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {categoryOptions.map((category) => (
                        <SelectItem key={category} value={category}>
                          {translateOption(t, 'categories', category)}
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
              name="eNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('ingredientForm.eNumberLabel')}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder={t('ingredientForm.eNumberPlaceholder')} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="details"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('ingredientForm.detailsLabel')}</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder={t('ingredientForm.detailsPlaceholder')}
                      className="h-24"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Allergens */}
        <Card>
          <CardHeader>
            <CardTitle>{t('ingredientForm.allergensCard')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              {allergenOptions.map((allergen) => (
                <div key={allergen} className="flex items-center space-x-2">
                  <Checkbox
                    id={allergen}
                    checked={allergens.includes(allergen)}
                    onCheckedChange={(checked) =>
                      handleAllergenChange(allergen, checked as boolean)
                    }
                  />
                  <label
                    htmlFor={allergen}
                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 capitalize"
                  >
                    {translateAllergen(t, allergen)}
                  </label>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Form Actions */}
        <div className="flex justify-end space-x-4">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading
              ? t('common.saving')
              : ingredient
                ? t('ingredientForm.updateButton')
                : t('ingredientForm.saveButton')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
