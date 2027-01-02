import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import type { Product } from '@shared/schema';

interface DeleteConfirmationModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isLoading?: boolean;
}

export default function DeleteConfirmationModal({
  product,
  isOpen,
  onClose,
  onConfirm,
  isLoading = false,
}: DeleteConfirmationModalProps) {
  const { t } = useTranslation();
  if (!product) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-destructive" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold">
                {t('modals.deleteProductTitle')}
              </DialogTitle>
              <p className="text-sm text-muted-foreground mt-1">{t('modals.deleteCannotUndo')}</p>
            </div>
          </div>
        </DialogHeader>

        <div className="py-4">
          <p className="text-foreground/80">
            <Trans
              i18nKey="modals.deleteConfirmText"
              values={{ name: product.name }}
              components={{ 1: <span className="font-semibold" /> }}
            />
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={isLoading}>
            {isLoading ? t('modals.deleting') : t('modals.deleteProductButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
