import { useState, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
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
import { Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';

const buildPasswordSchema = (invalidEmail: string, min8: string) =>
  z.object({
    email: z.string().email(invalidEmail),
    password: z.string().min(8, min8),
  });

type PasswordFormData = z.infer<ReturnType<typeof buildPasswordSchema>>;

export default function LoginPage() {
  const { t } = useTranslation();
  const [, setLocation] = useLocation();
  const { loginWithPassword } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('expired=1')) {
      toast({
        title: t('auth.sessionExpiredTitle'),
        description: t('auth.sessionExpiredDescription'),
        variant: 'destructive',
      });
      window.history.replaceState({}, '', '/login');
    }
  }, [toast, t]);

  const passwordForm = useForm<PasswordFormData>({
    resolver: zodResolver(
      buildPasswordSchema(t('auth.validationInvalidEmail'), t('auth.validationPasswordMin8')),
    ),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onPasswordSubmit = async (data: PasswordFormData) => {
    setIsLoading(true);
    try {
      console.log('Attempting password login for:', data.email);
      const result = await loginWithPassword(data.email, data.password);
      console.log('Login result:', result);

      if (result.success) {
        toast({
          title: t('auth.loginSuccessTitle'),
          description: t('auth.loginSuccessDescription'),
        });
        // Redirect to the products page or dashboard
        setLocation('/products');
      } else {
        console.error('Login failed:', result.error);
        toast({
          title: t('auth.loginFailedTitle'),
          description: result.error || t('auth.loginFailedDescription'),
          variant: 'destructive',
          duration: 6000,
        });
      }
    } catch (error) {
      console.error('Login error:', error);
      toast({
        title: t('common.error'),
        description: t('common.unexpectedError'),
        variant: 'destructive',
        duration: 6000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t('auth.loginTitle')}</CardTitle>
          <CardDescription>{t('auth.loginSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...passwordForm}>
            <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
              <FormField
                control={passwordForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="email">{t('auth.emailLabel')}</FormLabel>
                    <FormControl>
                      <Input
                        id="email"
                        aria-label={t('auth.emailLabel')}
                        placeholder={t('auth.emailPlaceholder')}
                        type="email"
                        {...field}
                        disabled={isLoading}
                        className="h-11"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={passwordForm.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="password">{t('auth.passwordLabel')}</FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          id="password"
                          aria-label={t('auth.passwordLabel')}
                          placeholder={t('auth.passwordPlaceholder')}
                          type={showPassword ? 'text' : 'password'}
                          {...field}
                          disabled={isLoading}
                          className="h-11 pr-10"
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                        aria-label={showPassword ? t('auth.hide') : t('auth.show')}
                        title={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((visible) => !visible)}
                      >
                        {showPassword ? <EyeOff /> : <Eye />}
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full h-11 text-base font-medium"
                disabled={isLoading}
              >
                {isLoading ? t('auth.loggingIn') : t('auth.loginButton')}
              </Button>
            </form>
          </Form>

          <div className="mt-6 space-y-2 text-center text-sm">
            <p className="text-muted-foreground">
              {t('auth.noAccount')}{' '}
              <Link href="/register" className="font-medium text-primary underline underline-offset-4">
                {t('auth.registerLink')}
              </Link>
            </p>
            <Link href="/reset-password" className="block font-medium text-primary underline underline-offset-4">
              {t('auth.forgotPassword')}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
