/**
 * Labels / formatting mirrored from the Flutter app (PKour-fe) so the manager
 * shows content the way users see it.
 * Sources: shared/constants/feature_labels.dart, spot_tipo.dart, event_category.dart,
 * community event detail `_costDisplay`, assets/i18n/it.json.
 */

export interface FeatureInfo {
  key: string;
  label: string;
  /** URL of the app's SVG icon (copied to public/icons/app). */
  icon: string;
}

const FEATURE_LABELS: Record<string, string> = {
  muretto: 'Muretto',
  muro: 'Muro',
  sbarra: 'Sbarra',
  'doppio muretto': 'Doppio muretto',
  trampolino: 'Trampolino',
  'asfalto piano': 'Superficie di cemento',
  'prato piano': 'Prato piano',
  rampa: 'Rampa',
  'piattaforma rialzata': 'Piattaforma rialzata',
  scale: 'Scale',
  pietre: 'Pietre',
  sabbia: 'Sabbia',
  acqua: 'Acqua',
  panchina: 'Panchina',
};

const iconUrl = (name: string) => `icons/app/${encodeURIComponent(name)}.svg`;

/** Same normalization as the app: lowercase, no accents, `-`/`_` → space. */
function normalizeFeature(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Known features only (the app hides unknown values and import:/source:/layer: tags). */
export function spotFeatures(values: string[] | null | undefined): FeatureInfo[] {
  const seen = new Set<string>();
  const out: FeatureInfo[] = [];
  for (const raw of values ?? []) {
    const key = normalizeFeature(raw);
    const label = FEATURE_LABELS[key];
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, label, icon: iconUrl(key) });
  }
  return out;
}

/** Raw feature values the app would hide — useful for moderators to spot junk data. */
export function unknownSpotFeatures(values: string[] | null | undefined): string[] {
  return (values ?? []).filter((v) => !FEATURE_LABELS[normalizeFeature(v)]);
}

const TIPO_LABELS: Record<string, string> = {
  outdoor: "All'aperto",
  indoor: 'Al chiuso',
  cliff_dive: 'Cliff dive',
};

export function spotTipoLabel(tipo: string | null | undefined): string {
  if (!tipo) return '—';
  return TIPO_LABELS[tipo] ?? tipo;
}

const CATEGORY_LABELS: Record<string, string> = {
  competition: 'Competizione',
  training: 'Allenamento',
  workshop: 'Workshop',
  show: 'Spettacolo',
  open_gym: 'Open gym',
  jam: 'Jam',
};

export function eventCategoryLabel(category: string | null | undefined): string | null {
  if (!category) return null;
  return CATEGORY_LABELS[category] ?? category;
}

/** App `_costDisplay`: FREE → Gratuito, amount > 0 → money (stored in EUR), PAID → A pagamento. */
export function eventCostLabel(e: {
  costo_label: string | null;
  costo_amount: number | null;
  costo_currency: string | null;
}): string | null {
  const label = (e.costo_label ?? '').trim().toUpperCase();
  if (label === 'FREE') return 'Gratuito';
  if (e.costo_amount != null && e.costo_amount > 0) {
    try {
      return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: e.costo_currency || 'EUR',
      }).format(e.costo_amount);
    } catch {
      return `${e.costo_amount} ${e.costo_currency ?? 'EUR'}`;
    }
  }
  if (label === 'PAID') return 'A pagamento';
  return e.costo_label?.trim() || null;
}

/** App timing chip: Oggi / Domani / Tra N giorni / In corso / Terminato. */
export function eventTimingLabel(startsAt: string, endsAt: string, now = new Date()): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (end <= now) return 'Terminato';
  if (start <= now) return 'In corso';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(start) - day(now)) / 86_400_000);
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Domani';
  return `Tra ${days} giorni`;
}

/** Contact icon like the app: mail if it looks like an email, number if phone, else link. */
export function contactIcon(contatto: string): string {
  const v = contatto.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return iconUrl('mail');
  if (/^\+?[\d\s().-]{6,}$/.test(v)) return iconUrl('number');
  return iconUrl('link');
}

export function contactHref(contatto: string): string | null {
  const v = contatto.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`;
  if (/^\+?[\d\s().-]{6,}$/.test(v)) return `tel:${v.replace(/[^\d+]/g, '')}`;
  return externalHref(v);
}

export function isEmailOrPhoneContact(contatto: string): boolean {
  const v = contatto.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return true;
  if (!v || /[A-Za-z@]/.test(v)) return false;
  const digits = v.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

/** Users often omit the scheme on links: add https:// for display links. */
export function externalHref(link: string | null | undefined): string | null {
  const v = (link ?? '').trim();
  if (!v || /\s/.test(v)) return null;
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+/.test(v)) return `https://${v}`;
  return null;
}

export const APP_ICONS = {
  interested: iconUrl('interested'),
  link: iconUrl('link'),
  pin: iconUrl('pin'),
};

/** Google Maps views for a coordinate (no API key needed for these). */
export function googleMapsViews(lat: number, lon: number) {
  return {
    satelliteEmbed: `https://maps.google.com/maps?q=${lat},${lon}&t=k&z=19&output=embed`,
    streetViewEmbed: `https://maps.google.com/maps?layer=c&cbll=${lat},${lon}&cbp=12,0,0,0,0&output=svembed`,
    // 3D can't be embedded without a paid Maps JS key: open Google Earth / Maps 3D in a new tab.
    earth3d: `https://earth.google.com/web/@${lat},${lon},0a,250d,35y,0h,65t,0r`,
    maps3d: `https://www.google.com/maps/@${lat},${lon},150a,35y,0h,65t/data=!3m1!1e3`,
    streetViewLink: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`,
    mapsLink: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
  };
}
