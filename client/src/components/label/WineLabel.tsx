import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { useQuery } from '@tanstack/react-query';
import type { ProductWithIngredients } from '@shared/schema';

// Standard 750 ml Bordeaux back label: 100 x 120 mm (~42% of a 236 mm circumference).
// All coordinates are millimetres. Positions are fixed, so an empty field leaves blank space.
const W = 100;
const H = 120;
const PAD = 6;
const QR = 25; // above the ~20 mm minimum for reliable phone scanning
const INK = '#241A2B';
const MUTED = '#6A6672';
const GRAPE = '#6B1F3A';
const SANS = '"Public Sans", Arial, sans-serif';
const SERIF = 'Gloock, Georgia, serif';

/** "14", "13.5%", "13.5 % vol" -> "14% vol" */
export const formatAbv = (v?: string | null) =>
  v ? `${String(v).replace(/\s*%?\s*(vol\.?)?\s*$/i, '')}% vol` : '';

/** "750", "750ml", "750 ML" -> "750 ml" */
export const formatVolume = (v?: string | null) => {
  if (!v) return '';
  const trimmed = String(v).trim();
  if (!trimmed) return '';
  const withoutUnit = trimmed.replace(/\s*ml\.?$/i, '').trim();
  return `${withoutUnit} ml`;
};

export const PACKAGING_GASES: Record<string, string> = {
  may_happen: 'Bottling may happen in a protective atmosphere',
  bottled: 'Bottled in a protective atmosphere',
};

export const PRODUCTION_URL = 'https://wine-label-management-system.onrender.com';

/**
 * Resolves the public base URL for QR codes and DPP passport links.
 * Always resolves to the exact origin through which the user is accessing the application
 * (e.g. localhost during local dev, container host in Docker, or the Render production URL),
 * ensuring the QR code and public passport links always match the environment where they were created.
 */
export function pickPublicBase(publicUrl?: string, origin?: string) {
  const currentOrigin =
    origin || (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  const base = currentOrigin || publicUrl || PRODUCTION_URL;
  return base.replace(/\/$/, '');
}

/** Public base URL for QR codes, matching the origin currently accessed by the user. */
export function useDppBase() {
  const { data } = useQuery<{ publicUrl?: string }>({ queryKey: ['/api/config'] });
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : undefined;
  return pickPublicBase(data?.publicUrl, origin);
}

/** URL the printed QR code opens: the public DPP page. Prefers permanent stored qrUrl from database. */
export function useDppUrl(productId?: number, storedQrUrl?: string | null) {
  const base = useDppBase();
  if (storedQrUrl) return storedQrUrl;
  return productId ? `${base}/qr/product/${productId}?src=qr` : '';
}

/** High-resolution PNG of the QR code for printers that don't take SVG. */
export async function downloadQrPng(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = await QRCode.toDataURL(url, { width: 1000, margin: 2, errorCorrectionLevel: 'M' });
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** QR code as a single SVG path in module units (size x size). */
export function qrPath(text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  let d = '';
  for (let r = 0; r < modules.size; r++)
    for (let c = 0; c < modules.size; c++) if (modules.get(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { size: modules.size, d };
}

type Word = { text: string; bold?: boolean };

// ponytail: wraps by average glyph width (0.52 em), not real font metrics; fine for label copy
function wrap(words: Word[], widthMm: number, fontMm: number, maxLines: number) {
  const maxChars = Math.floor(widthMm / (fontMm * 0.52));
  const lines: Word[][] = [[]];
  let len = 0;
  for (const w of words) {
    if (len + w.text.length > maxChars && len > 0) {
      if (lines.length === maxLines) break;
      lines.push([]);
      len = 0;
    }
    lines[lines.length - 1].push(w);
    len += w.text.length + 1;
  }
  return lines.filter((l) => l.length);
}

const toWords = (s?: string | null): Word[] =>
  (s || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => ({ text }));

function Lines({
  lines,
  x,
  y,
  size,
  lead = 1.3,
  fill = INK,
}: {
  lines: Word[][];
  x: number;
  y: number;
  size: number;
  lead?: number;
  fill?: string;
}) {
  return (
    <text x={x} y={y} fontFamily={SANS} fontSize={size} fill={fill}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : size * lead}>
          {line.map((w, j) => (
            <tspan key={j} fontWeight={w.bold ? 700 : 400}>
              {(j ? ' ' : '') + w.text}
            </tspan>
          ))}
        </tspan>
      ))}
    </text>
  );
}

const OPERATOR_LABEL_KEY: Record<string, string> = {
  Bottler: 'operatorTypes.label.Bottler',
  Packager: 'operatorTypes.label.Packager',
  Producer: 'operatorTypes.label.Producer',
  Vendor: 'operatorTypes.label.Vendor',
  Importer: 'operatorTypes.label.Importer',
  'Producer and Bottler': 'operatorTypes.label.Producer and Bottler',
};

type Props = { product: ProductWithIngredients; qrUrl: string; className?: string };

const WineLabel = forwardRef<SVGSVGElement, Props>(({ product: p, qrUrl, className }, ref) => {
  const { t } = useTranslation();
  const effectiveQr = qrUrl || p.qrUrl;
  const qr = effectiveQr ? qrPath(effectiveQr) : null;
  const inner = W - PAD * 2;

  const nameLines = wrap(toWords(p.name), inner, 7, 2);
  const origin = [p.appellation, p.vintage].filter(Boolean).join(', ');

  // Allergens are printed in bold (EU 1169/2011 art. 21)
  const ingredientWords: Word[] = (p.ingredients || []).flatMap((ing, i, all) => {
    const label = ing.eNumber ? `${ing.name} (${ing.eNumber})` : ing.name;
    const bold = !!ing.allergens?.length;
    return toWords(label + (i < all.length - 1 ? ',' : '.')).map((w) => ({ ...w, bold }));
  });
  const ingredientLines = wrap(ingredientWords, inner, 2.8, 5);

  const energyValue = [p.kj && `${p.kj} kJ`, p.kcal && `${p.kcal} kcal`].filter(Boolean).join(' / ');
  const energy = energyValue ? t('label.energyPer100ml', { energy: energyValue }) : '';

  const warnings = [
    p.pregnancyWarning && { href: '/pregnancy.svg', title: t('warnings.pregnancyShort') },
    p.ageWarning && { href: '/below18.svg', title: t('warnings.ageShort') },
    p.drivingWarning && { href: '/nocar.svg', title: t('warnings.drivingShort') },
  ].filter(Boolean) as { href: string; title: string }[];

  const operatorWidth = W - PAD * 2 - QR - 4;
  const operatorLines = wrap(
    [
      ...toWords(p.operatorName).map((w) => ({ ...w, bold: true })),
      ...toWords(p.operatorAddress),
    ],
    operatorWidth,
    2.6,
    4,
  );
  const qrY = 80;
  const operatorPrefix = p.operatorType && OPERATOR_LABEL_KEY[p.operatorType]
    ? t(OPERATOR_LABEL_KEY[p.operatorType])
    : '';

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      width={`${W}mm`}
      height={`${H}mm`}
      role="img"
      aria-label={t('label.ariaLabel', { name: p.name })}
      className={className}
    >
      <rect width={W} height={H} fill="#FFFFFF" />
      <rect x={1.5} y={1.5} width={W - 3} height={H - 3} fill="none" stroke={GRAPE} strokeWidth={0.4} />

      {/* Identity */}
      {p.brand && <Lines lines={[toWords(p.brand)]} x={PAD} y={PAD + 5} size={3.2} fill={MUTED} />}
      <text x={PAD} y={PAD + 13} fontFamily={SERIF} fontSize={7} fill={INK}>
        {nameLines.map((line, i) => (
          <tspan key={i} x={PAD} dy={i === 0 ? 0 : 8}>
            {line.map((w) => w.text).join(' ')}
          </tspan>
        ))}
      </text>
      {origin && <Lines lines={[toWords(origin)]} x={PAD} y={PAD + 13 + nameLines.length * 8 - 1} size={3.4} fill={MUTED} />}
      <line x1={PAD} x2={W - PAD} y1={38} y2={38} stroke={GRAPE} strokeWidth={0.3} />

      {/* Ingredients */}
      {ingredientLines.length > 0 && (
        <>
          <text x={PAD} y={44} fontFamily={SANS} fontSize={3} fontWeight={700} fill={INK}>
            {t('label.ingredients')}
          </text>
          <Lines lines={ingredientLines} x={PAD} y={48.5} size={2.8} />
        </>
      )}

      {/* Nutrition + warnings */}
      {energy && <Lines lines={[toWords(energy)]} x={PAD} y={67} size={2.6} fill={MUTED} />}
      {warnings.map((w, i) => (
        <image key={w.href} href={w.href} x={PAD + i * 9} y={69} width={7.5} height={7.5}>
          <title>{w.title}</title>
        </image>
      ))}

      {/* Operator */}
      {operatorPrefix && (
        <Lines lines={[toWords(operatorPrefix)]} x={PAD} y={qrY + 3} size={2.4} fill={MUTED} />
      )}
      {operatorLines.length > 0 && <Lines lines={operatorLines} x={PAD} y={qrY + 7} size={2.6} />}
      {p.countryOfOrigin && (
        <Lines
          lines={[toWords(t('label.productOf', { country: p.countryOfOrigin }))]}
          x={PAD}
          y={qrY + 21}
          size={2.6}
        />
      )}

      {/* DPP QR: fixed bottom-right */}
      {qr && (
        <>
          <g transform={`translate(${W - PAD - QR} ${qrY}) scale(${QR / qr.size})`}>
            <path d={qr.d} fill={INK} shapeRendering="crispEdges" />
          </g>
          <text x={W - PAD - QR / 2} y={qrY + QR + 3.5} textAnchor="middle" fontFamily={SANS} fontSize={2.2} fill={MUTED}>
            {t('label.scanForDetails')}
          </text>
        </>
      )}

      {/* Mandatory particulars, same visual field */}
      <text x={PAD} y={H - PAD} fontFamily={SANS} fontSize={5} fontWeight={700} fill={INK}>
        {[formatVolume(p.netVolume), formatAbv(p.alcoholContent)]
          .filter(Boolean)
          .join('   ')}
      </text>
    </svg>
  );
});
WineLabel.displayName = 'WineLabel';
export default WineLabel;

/** The rendered label as standalone SVG markup (pictograms inlined), for download and print. */
async function standaloneSvg(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute('class');
  for (const img of Array.from(clone.querySelectorAll('image'))) {
    const href = img.getAttribute('href');
    if (!href || href.startsWith('data:')) continue;
    const text = await fetch(href).then((r) => r.text());
    img.setAttribute('href', `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`);
  }
  return new XMLSerializer().serializeToString(clone);
}

/** Save the rendered label as a standalone .svg. */
export async function downloadSvg(svg: SVGSVGElement, filename: string) {
  const blob = new Blob([await standaloneSvg(svg)], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking synchronously can cancel the download in Chromium
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Print the label at true size (100 x 120 mm) from a hidden frame, so no pop-up is needed. */
export async function printSvg(svg: SVGSVGElement, title: string) {
  const markup = await standaloneSvg(svg);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(
    '<!doctype html><html><head><meta charset="utf-8">' +
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gloock&family=Public+Sans:wght@400;500;600;700&display=swap">' +
      `<style>@page{size:${W}mm ${H}mm;margin:0}html,body{margin:0}svg{display:block;width:${W}mm;height:${H}mm}</style>` +
      `</head><body>${markup}</body></html>`,
  );
  doc.close();
  doc.title = title;
  await Promise.race([doc.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60000);
}
