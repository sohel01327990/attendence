import type { ClassGroupConfig } from '../types/attendance';

export type { ClassGroupConfig };

export const CLASS_CATALOG: ClassGroupConfig[] = [
  { className: 'নবম', sections: ['এ', 'বি'] },
  { className: 'দশম', sections: ['এ', 'বি'] },
  {
    className: 'প্রথম সেমিস্টার',
    sections: ['কম্পিউটার', 'সিভিল', 'ইলেকট্রিক্যাল'],
  },
  {
    className: 'তৃতীয় সেমিস্টার',
    sections: ['কম্পিউটার', 'সিভিল', 'ইলেকট্রিক্যাল'],
  },
  {
    className: '৪র্থ সেমিস্টার',
    sections: ['কম্পিউটার', 'সিভিল', 'ইলেকট্রিক্যাল'],
  },
  {
    className: '৬ষ্ঠ সেমিস্টার',
    sections: ['কম্পিউটার', 'সিভিল', 'ইলেকট্রিক্যাল'],
  },
];

export const ALL_CLASS_NAMES = CLASS_CATALOG.map((c) => c.className);

export const ALL_SECTIONS = [
  'এ',
  'বি',
  'কম্পিউটার',
  'সিভিল',
  'ইলেকট্রিক্যাল',
];

export function getEffectiveCatalog(
  customCatalog?: ClassGroupConfig[]
): ClassGroupConfig[] {
  return customCatalog && customCatalog.length > 0 ? customCatalog : CLASS_CATALOG;
}

export function getSectionsForClass(
  className: string,
  customCatalog?: ClassGroupConfig[]
): string[] {
  const catalog = getEffectiveCatalog(customCatalog);
  const found = catalog.find((c) => c.className === className);
  if (found && found.sections.length > 0) return found.sections;
  const allSecs = Array.from(new Set(catalog.flatMap((c) => c.sections)));
  return allSecs.length > 0 ? allSecs : ALL_SECTIONS;
}

export function formatClassDisplay(className: string, section: string): string {
  if (!section) return className;
  if (section === 'এ' || section === 'বি') {
    return `${className}-${section}`;
  }
  return `${className} (${section})`;
}
