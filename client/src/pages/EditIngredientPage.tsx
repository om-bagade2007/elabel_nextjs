import { useLocation, useParams } from 'wouter';
import { useTranslation } from 'react-i18next';
import IngredientForm from '@/components/forms/IngredientForm';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiRequest } from '@/lib/queryClient';
import type { Ingredient } from '@shared/schema';

export default function EditIngredientPage() {
  const { t } = useTranslation();
  const params = useParams();
  const ingredientId = params.id ? parseInt(params.id) : undefined;
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: ingredient, isLoading } = useQuery({
    queryKey: ['/api/ingredients', ingredientId],
    queryFn: async () => {
      const response = await apiFetch(`/api/ingredients/${ingredientId}`);
      if (!response.ok) throw new Error('Failed to fetch ingredient');
      return response.json() as Promise<Ingredient>;
    },
    enabled: !!ingredientId,
  });

  const updateIngredientMutation = useMutation({
    mutationFn: (data: any) =>
      apiRequest(`/api/ingredients/${ingredientId}`, { method: 'PUT', data }),
    onSuccess: (updatedIngredient) => {
      queryClient.invalidateQueries({ queryKey: ['/api/ingredients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/ingredients', ingredientId] });
      toast({
        title: t('ingredientForm.updatedTitle'),
        description: t('ingredientForm.updatedDescription', { name: updatedIngredient.name }),
      });
      setLocation('/ingredients');
    },
    onError: () => {
      toast({
        title: t('ingredientForm.updateErrorTitle'),
        description: t('common.tryAgain'),
        variant: 'destructive',
      });
    },
  });

  if (!ingredientId) {
    setLocation('/ingredients');
    return null;
  }

  const handleSubmit = async (data: any) => {
    updateIngredientMutation.mutate(data);
  };

  const handleCancel = () => {
    setLocation('/ingredients');
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground">{t('ingredientForm.loadingIngredient')}</div>
        </div>
      </div>
    );
  }

  if (!ingredient) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground">{t('ingredientForm.notFound')}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="mb-2 text-4xl">{t('ingredientForm.editTitle')}</h1>
        <p className="text-muted-foreground">{t('ingredientForm.editSubtitle')}</p>
      </div>

      <IngredientForm
        ingredient={ingredient}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
        isLoading={updateIngredientMutation.isPending}
      />
    </div>
  );
}
