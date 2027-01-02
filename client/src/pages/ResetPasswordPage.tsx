import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import { Link } from 'wouter';
import { z } from 'zod';

const buildResetSchema = (invalidEmail: string) =>
  z.object({
    email: z.string().email(invalidEmail),
  });

type ResetFormData = z.infer<ReturnType<typeof buildResetSchema>>;

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const { resetPassword } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const form = useForm<ResetFormData>({
    resolver: zodResolver(buildResetSchema(t('auth.validationInvalidEmail'))),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (data: ResetFormData) => {
    setIsLoading(true);
    try {
      console.log('Attempting password reset for:', data.email);
      const result = await resetPassword(data.email);
      console.log('Password reset result:', result);

      if (result.success) {
        setEmailSent(true);
        toast({
          title: t('auth.resetSentTitle'),
          description: t('auth.resetSentDescription'),
        });
      } else {
        console.error('Password reset failed:', result.error);
        toast({
          title: t('auth.resetFailedTitle'),
          description: result.error || t('common.tryAgain'),
          variant: 'destructive',
        });
      }
    } catch (error) {
      console.error('Password reset error:', error);
      toast({
        title: t('common.error'),
        description: t('common.unexpectedError'),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t('auth.resetTitle')}</CardTitle>
          <CardDescription>
            {t('auth.resetSubtitle')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {emailSent ? (
            <div className="text-center space-y-4">
              <h3 className="text-lg font-medium">{t('auth.checkEmailTitle')}</h3>
              <p className="text-muted-foreground">
                {t('auth.checkEmailDescription')}
              </p>
              <Button variant="outline" className="mt-4" onClick={() => setEmailSent(false)}>
                {t('common.tryAgain')}
              </Button>
              <Link href="/login" className="mt-4 block font-medium text-primary underline underline-offset-4">
                {t('auth.backToLogin')}
              </Link>
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('auth.emailLabel')}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t('auth.emailPlaceholder')}
                          type="email"
                          {...field}
                          disabled={isLoading}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? t('auth.sending') : t('auth.sendResetLink')}
                </Button>

                <div className="text-center mt-4">
                  <Link href="/login" className="font-medium text-primary underline underline-offset-4">
                    {t('auth.backToLogin')}
                  </Link>
                </div>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
