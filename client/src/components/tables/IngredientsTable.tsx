import { Edit, MoreVertical, Copy, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { translateAllergen, translateOption } from '@/i18n/helpers';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import type { Ingredient } from '@shared/schema';

interface IngredientsTableProps {
  ingredients: Ingredient[];
  onEdit?: (ingredient: Ingredient) => void;
  onDelete?: (ingredient: Ingredient) => void;
  onDuplicate?: (ingredient: Ingredient) => void;
}

export default function IngredientsTable({
  ingredients,
  onEdit,
  onDelete,
  onDuplicate,
}: IngredientsTableProps) {
  const { t } = useTranslation();

  return (
    <div className="overflow-x-auto rounded-[10px] border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted border-b border-border">
            <TableHead className="text-left px-6 py-4 text-sm font-semibold text-foreground">
              {t('ingredients.table.name')}
            </TableHead>
            <TableHead className="text-left px-6 py-4 text-sm font-semibold text-foreground">
              {t('ingredients.table.category')}
            </TableHead>
            <TableHead className="text-left px-6 py-4 text-sm font-semibold text-foreground">
              {t('ingredients.table.eNumber')}
            </TableHead>
            <TableHead className="text-left px-6 py-4 text-sm font-semibold text-foreground">
              {t('ingredients.table.allergens')}
            </TableHead>
            <TableHead className="text-left px-6 py-4 text-sm font-semibold text-foreground">
              {t('ingredients.table.actions')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-gray-200">
          {ingredients.map((ingredient) => (
            <TableRow key={ingredient.id} className="hover:bg-muted transition-colors">
              <TableCell className="px-6 py-4">
                <div className="font-medium text-foreground">{ingredient.name}</div>
              </TableCell>
              <TableCell className="px-6 py-4 text-muted-foreground">
                {ingredient.category ? translateOption(t, 'categories', ingredient.category) : '-'}
              </TableCell>
              <TableCell className="px-6 py-4 text-muted-foreground">{ingredient.eNumber || '-'}</TableCell>
              <TableCell className="px-6 py-4">
                {ingredient.allergens && ingredient.allergens.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {ingredient.allergens.map((allergen) => (
                      <Badge
                        key={allergen}
                        variant="secondary"
                        className="bg-orange-100 text-orange-800 hover:bg-orange-100"
                      >
                        {translateAllergen(t, allergen)}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground">{t('common.none')}</span>
                )}
              </TableCell>
              <TableCell className="px-6 py-4">
                <div className="flex items-center space-x-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEdit?.(ingredient)}
                    aria-label={t('ingredients.table.editAria', { name: ingredient.name })}
                    className="text-muted-foreground hover:text-primary p-1"
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('ingredients.table.moreActionsAria', { name: ingredient.name })}
                        className="text-muted-foreground hover:text-primary p-1"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => onEdit?.(ingredient)}>
                        <Edit className="w-4 h-4 mr-2" />
                        {t('ingredients.table.edit')}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onDuplicate?.(ingredient)}>
                        <Copy className="w-4 h-4 mr-2" />
                        {t('ingredients.table.duplicate')}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => onDelete?.(ingredient)}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        {t('ingredients.table.delete')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
