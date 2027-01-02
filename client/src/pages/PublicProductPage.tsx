import { apiRequest } from '@/lib/queryClient';
import type { ProductWithIngredients } from '@shared/schema';
import { useEffect, useState } from 'react';
import { useParams } from 'wouter';
import { useTranslation } from 'react-i18next';
import { formatAbv, formatVolume } from '@/components/label/WineLabel';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import { translateAllergen, translateOption } from '@/i18n/helpers';

// Arrived by scanning the printed QR: log the scan with the location, if the shopper allows it.
function useLogScan(productId: number) {
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('src') || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        void fetch('/api/public/scans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId, lat: coords.latitude, lng: coords.longitude, source: 'qr' }),
        }).catch(() => {}),
      () => {},
      { timeout: 10000, maximumAge: 600000 },
    );
  }, [productId]);
}

const Row = ({ label, value }: { label: string; value?: string | null }) =>
  value ? (
    <tr className="border-t">
      <th scope="row" className="py-2.5 pr-4 text-left font-normal text-muted-foreground">
        {label}
      </th>
      <td className="py-2.5 text-right font-medium">{value}</td>
    </tr>
  ) : null;

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-t px-5 py-6 sm:px-8">
    <h2 className="mb-3 text-lg font-semibold">{title}</h2>
    {children}
  </section>
);

const PublicProductPage = () => {
  const { t } = useTranslation();
  const params = useParams();
  const id = params?.id ? Number.parseInt(params.id, 10) : Number.NaN;
  const [product, setProduct] = useState<ProductWithIngredients | null>(null);
  const [loadErrorKey, setLoadErrorKey] = useState<string | null>(null);
  useLogScan(id);

  useEffect(() => {
    let cancelled = false;
    if (!Number.isInteger(id) || id < 1) {
      setLoadErrorKey('publicPassport.invalidQr');
      return;
    }
    apiRequest(`/api/public/products/${id}`)
      .then((res) => {
        if (cancelled) return;
        const p = res.data || res;
        if (p.redirectLink) window.location.replace(p.redirectLink);
        else setProduct(p);
      })
      .catch(() => !cancelled && setLoadErrorKey('publicPassport.loadError'));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loadErrorKey || !product) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-muted-foreground">
        <LanguageSwitcher />
        <p role={loadErrorKey ? 'alert' : 'status'}>
          {loadErrorKey ? t(loadErrorKey) : t('publicPassport.loadingProduct')}
        </p>
      </main>
    );
  }

  const p = product;
  const ingredients = p.ingredients || [];
  const allergens = Array.from(
    new Set(ingredients.flatMap((i) => i.allergens || []).map((a) => translateAllergen(t, a))),
  );
  const energy = [p.kj && `${p.kj} kJ`, p.kcal && `${p.kcal} kcal`].filter(Boolean).join(' / ');
  const certifications = [
    p.organic && t('certifications.organic'),
    p.vegetarian && t('certifications.vegetarian'),
    p.vegan && t('certifications.vegan'),
  ].filter(Boolean) as string[];
  const warnings = [
    p.pregnancyWarning && { src: '/pregnancy.svg', text: t('warnings.pregnancyShort') },
    p.ageWarning && { src: '/below18.svg', text: t('warnings.ageShort') },
    p.drivingWarning && { src: '/nocar.svg', text: t('warnings.drivingShort') },
  ].filter(Boolean) as { src: string; text: string }[];
  const lat = p.latitude || p.manufacturingLatitude;
  const lng = p.longitude || p.manufacturingLongitude;
  const keyFacts = [
    [t('publicPassport.volume'), formatVolume(p.netVolume)],
    [t('publicPassport.alcohol'), formatAbv(p.alcoholContent)],
    [t('publicPassport.vintage'), p.vintage],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-card sm:my-8 sm:min-h-0 sm:rounded-[10px] sm:border">
      <header className="px-5 pb-6 pt-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t('publicPassport.passportLabel')}{' '}
            <span className="text-foreground">DPP-{p.id}</span>
            {p.ean && <>, EAN {p.ean}</>}
          </p>
          <LanguageSwitcher />
        </div>
        {p.brand && <p className="mt-4 text-muted-foreground">{p.brand}</p>}
        <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">{p.name}</h1>
        {(p.wineType || p.appellation) && (
          <p className="mt-2 text-muted-foreground">
            {[translateOption(t, 'wineTypes', p.wineType), p.appellation].filter(Boolean).join(', ')}
          </p>
        )}
        {keyFacts.length > 0 && (
          <dl className="mt-6 grid grid-cols-3 gap-3">
            {keyFacts.map(([label, value]) => (
              <div key={label} className="rounded-md bg-muted px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {p.imageUrl && (
        <div className="flex h-72 items-center justify-center bg-muted p-4">
          <img src={p.imageUrl} alt={p.name} className="block max-h-full max-w-full object-contain" />
        </div>
      )}

      {ingredients.length > 0 && (
        <Section title={t('publicPassport.ingredients')}>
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
          {p.packagingGases && (
            <p className="mt-3 text-sm text-muted-foreground">
              {translateOption(t, 'packagingGases', p.packagingGases)}
            </p>
          )}
        </Section>
      )}

      {(energy || p.fat || p.carbohydrates) && (
        <Section title={t('publicPassport.nutritionDeclaration')}>
          <table className="w-full text-sm">
            <caption className="mb-2 text-left text-muted-foreground">
              {t('publicPassport.nutritionCaption')}
            </caption>
            <tbody>
              <Row label={t('nutrition.energy')} value={energy} />
              <Row label={t('nutrition.fat')} value={p.fat} />
              <Row label={t('nutrition.saturates')} value={p.saturates} />
              <Row label={t('nutrition.carbohydrates')} value={p.carbohydrates} />
              <Row label={t('nutrition.sugar')} value={p.sugar} />
              <Row label={t('nutrition.protein')} value={p.protein} />
              <Row label={t('nutrition.salt')} value={p.salt} />
            </tbody>
          </table>
          {p.portionSize && (
            <p className="mt-3 text-sm text-muted-foreground">
              {t('publicPassport.portion')} {p.portionSize}
            </p>
          )}
        </Section>
      )}

      {warnings.length > 0 && (
        <Section title={t('publicPassport.responsibleConsumption')}>
          <ul className="space-y-3">
            {warnings.map((w) => (
              <li key={w.src} className="flex items-center gap-3">
                <img src={w.src} alt="" className="h-10 w-10" />
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {certifications.length > 0 && (
        <Section title={t('publicPassport.certifications')}>
          <ul className="flex flex-wrap gap-2">
            {certifications.map((c) => (
              <li key={c} className="rounded-md bg-verified/10 px-3 py-1.5 text-sm font-medium text-verified">
                {c}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(p.manufacturingLocation || p.manufacturingAddress || lat) && (
        <Section title={t('publicPassport.whereMade')}>
          <address className="not-italic leading-relaxed">
            {p.manufacturingLocation && <span className="block font-medium">{p.manufacturingLocation}</span>}
            {p.manufacturingAddress && <span className="block">{p.manufacturingAddress}</span>}
            {(p.manufacturingCity || p.manufacturingPostalCode || p.manufacturingState || p.manufacturingCountry) && (
              <span className="block">
                {[
                  [p.manufacturingPostalCode, p.manufacturingCity].filter(Boolean).join(' '),
                  p.manufacturingState,
                  p.manufacturingCountry,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            )}
          </address>
          {lat && lng && (
            <a
              href={`https://www.google.com/maps?q=${lat},${lng}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4"
            >
              {t('publicPassport.viewOnMap')} ({Number(lat).toFixed(4)}, {Number(lng).toFixed(4)})
            </a>
          )}
        </Section>
      )}

      {(p.operatorName || p.operatorAddress || p.countryOfOrigin) && (
        <Section title={t('publicPassport.producer')}>
          <address className="not-italic leading-relaxed">
            {p.operatorType && p.operatorType !== 'None' && (
              <span className="block text-sm text-muted-foreground">
                {translateOption(t, 'operatorTypes', p.operatorType)}
              </span>
            )}
            {p.operatorName && <span className="block font-medium">{p.operatorName}</span>}
            {p.operatorAddress && <span className="block whitespace-pre-line">{p.operatorAddress}</span>}
            {p.countryOfOrigin && (
              <span className="mt-2 block">
                {t('publicPassport.productOf', { country: p.countryOfOrigin })}
              </span>
            )}
          </address>
          {p.operatorInfo && <p className="mt-3 text-sm text-muted-foreground">{p.operatorInfo}</p>}
        </Section>
      )}

      <footer className="border-t px-5 py-6 text-sm text-muted-foreground sm:px-8">
        {t('publicPassport.footer')}
        {p.sku && (
          <span className="block">
            {t('publicPassport.skuPrefix')} {p.sku}
          </span>
        )}
      </footer>
    </main>
  );
};

export default PublicProductPage;
