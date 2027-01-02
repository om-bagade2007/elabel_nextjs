import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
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

const buildRegisterSchema = (t: TFunction) =>
  z
    .object({
      email: z.string().email(t('auth.validationInvalidEmail')),
      password: z
        .string()
        .min(8, t('auth.validationPasswordMin8'))
        .regex(/[A-Z]/, t('auth.validationUppercase'))
        .regex(/[a-z]/, t('auth.validationLowercase'))
        .regex(/[0-9]/, t('auth.validationNumber'))
        .regex(/[^A-Za-z0-9]/, t('auth.validationSpecial')),
      confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t('auth.validationPasswordsMismatch'),
      path: ['confirmPassword'],
    });

type PasswordFormData = z.infer<ReturnType<typeof buildRegisterSchema>>;

function getRegistrationErrorMessage(t: TFunction, error?: string) {
  if (error?.toLowerCase().includes('rate limit')) {
    return t('auth.registerRateLimit');
  }

  return error || t('common.tryAgain');
}

export default function RegisterPage() {
  const { t } = useTranslation();
  const [, setLocation] = useLocation();
  const { register } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const registerSchema = buildRegisterSchema(t);
  const passwordForm = useForm<PasswordFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onPasswordSubmit = async (data: PasswordFormData) => {
    setIsLoading(true);
    try {
      console.log('Starting registration process with:', {
        email: data.email,
        passwordLength: data.password.length,
        passwordValid: registerSchema.safeParse(data).success,
      });

      const result = await register(data.email, data.password);
      console.log('Registration result:', result);

      if (result.success) {
        toast({
          title: t('auth.registerSuccessTitle'),
          description: t('auth.registerSuccessDescription'),
          duration: 6000,
        });
        setLocation('/login');
      } else {
        console.error('Registration failed:', result.error);
        toast({
          title: t('auth.registerFailedTitle'),
          description: getRegistrationErrorMessage(t, result.error),
          variant: 'destructive',
          duration: 6000,
        });
      }
    } catch (error) {
      console.error('Registration error:', error);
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
          <CardTitle>{t('auth.registerTitle')}</CardTitle>
          <CardDescription>{t('auth.registerSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...passwordForm}>
            <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
              <FormField
                control={passwordForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('auth.emailLabel')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('auth.emailPlaceholder')} type="email" {...field} />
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
                    <FormLabel>{t('auth.passwordLabel')}</FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          placeholder={t('auth.passwordPlaceholder')}
                          type={showPassword ? 'text' : 'password'}
                          className="pr-10"
                          {...field}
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
                    <p className="text-sm text-muted-foreground">
                      {t('auth.passwordRequirements')}
                    </p>
                  </FormItem>
                )}
              />
              <FormField
                control={passwordForm.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('auth.confirmPasswordLabel')}</FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          placeholder={t('auth.confirmPasswordPlaceholder')}
                          type={showConfirmPassword ? 'text' : 'password'}
                          className="pr-10"
                          {...field}
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                        aria-label={
                          showConfirmPassword
                            ? t('auth.hideConfirmPassword')
                            : t('auth.showConfirmPassword')
                        }
                        aria-pressed={showConfirmPassword}
                        onClick={() => setShowConfirmPassword((visible) => !visible)}
                      >
                        {showConfirmPassword ? <EyeOff /> : <Eye />}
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
                {isLoading ? t('auth.creatingAccount') : t('auth.createAccountButton')}
              </Button>
            </form>
          </Form>

          <div className="mt-4 text-center text-sm">
            <p className="text-muted-foreground">
              {t('auth.hasAccount')}{' '}
              <Link href="/login" className="font-medium text-primary underline underline-offset-4">
                {t('auth.loginLink')}
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
