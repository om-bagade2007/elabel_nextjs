import { useLocation } from 'wouter';
import { useTranslation } from 'react-i18next';
import { User, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';

export default function Navigation() {
  const [location, setLocation] = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();

  const handleLogout = () => {
    logout();
    setLocation('/');
    toast({
      title: t('nav.loggedOut'),
    });
  };

  const navItems = [
    { label: t('nav.home'), path: '/', id: 'landing' },
    { label: t('nav.products'), path: '/products', id: 'products', protected: true },
    { label: t('nav.ingredients'), path: '/ingredients', id: 'ingredients', protected: true },
  ];

  const handleNavClick = (path: string, isProtected: boolean) => {
    if (isProtected && !isAuthenticated) {
      setLocation('/login');
      toast({
        title: t('nav.loginRequiredTitle'),
        description: t('nav.loginRequiredDescription'),
        variant: 'destructive',
      });
      return;
    }
    setLocation(path);
  };

  const isActive = (path: string) => (path === '/' ? location === '/' : location.startsWith(path));

  return (
    <nav className="sticky top-0 z-50 border-b bg-card/95 backdrop-blur" aria-label={t('nav.mainLabel')}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-8 sm:px-6 lg:px-8">
        <button onClick={() => setLocation('/')} className="shrink-0 font-display text-lg text-primary sm:text-xl">
          {t('common.brand')}
        </button>

        <div className="flex min-w-0 flex-1 items-center sm:gap-2">
          {navItems.slice(1).map((item) => (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.path, item.protected || false)}
              aria-current={isActive(item.path) ? 'page' : undefined}
              className={`min-h-11 rounded-md px-2 text-sm sm:px-3 transition-colors hover:bg-muted ${
                isActive(item.path) ? 'font-semibold text-primary' : 'text-muted-foreground'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LanguageSwitcher compact className="sm:hidden" />
          <LanguageSwitcher className="hidden sm:inline-flex" />
          {isAuthenticated ? (
            <>
              <span className="hidden max-w-48 truncate text-sm text-muted-foreground lg:block">
                {user?.email || user?.id}
              </span>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4 sm:mr-2" />
                <span className="sr-only sm:not-sr-only">{t('nav.logout')}</span>
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setLocation('/login')}>
              <User className="h-4 w-4 sm:mr-2" />
              <span className="sr-only sm:not-sr-only">{t('nav.login')}</span>
            </Button>
          )}
        </div>
      </div>
    </nav>
  );
}
