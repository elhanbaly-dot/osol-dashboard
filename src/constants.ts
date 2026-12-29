import type { BranchId } from './types'

export const APP_NAME = 'لوحة متابعة صيدلية أصول الدواء'
export const PHARMACY_LOCATION = 'المجمعة — المملكة العربية السعودية'
export const CURRENCY_LABEL = 'ر.س'
export const BUSINESS_DAY_CUTOFF_HOUR = 3 // 00:00 to 02:59:59 belongs to previous business day

export const BRANCH_META: Record<
  BranchId,
  {
    id: BranchId
    name: string
    shortName: string
    posCode: string
    colorLight: string
    colorDark: string
    shiftSummary: string
    usualPharmacists: string[]
  }
> = {
  branch1: {
    id: 'branch1',
    name: 'الفرع الأول',
    shortName: 'فرع 1',
    posCode: 'OSOL 1 POS',
    colorLight: '#0D7A66',
    colorDark: '#2BB59A',
    shiftSummary: 'ضياء (6 ص – 4 م) · عبدالله الجوهري (4 م – 2 ف)',
    usualPharmacists: ['ضياء', 'عبدالله الجوهري'],
  },
  branch2: {
    id: 'branch2',
    name: 'الفرع الثاني',
    shortName: 'فرع 2',
    posCode: 'OSOL 2 POS',
    colorLight: '#2563A8',
    colorDark: '#5E9CE6',
    shiftSummary: 'حسام (8:30 ص – منتصف الليل مع استراحة ظهرًا)',
    usualPharmacists: ['حسام'],
  },
}

export const BRANCH_ALIASES: Record<string, BranchId> = {
  'osol 1 pos': 'branch1',
  'osol1 pos': 'branch1',
  'osol 1': 'branch1',
  'osol1': 'branch1',
  'osoul 1 pos': 'branch1',
  'osoul 1': 'branch1',
  'branch 1': 'branch1',
  'branch1': 'branch1',
  'pos 1': 'branch1',
  'الفرع الأول': 'branch1',
  'الفرع الاول': 'branch1',
  'الفرع 1': 'branch1',
  'فرع 1': 'branch1',
  'فرع الأول': 'branch1',
  'فرع الاول': 'branch1',
  'أصول 1': 'branch1',
  'اصول 1': 'branch1',
  'osol 2 pos': 'branch2',
  'osol2 pos': 'branch2',
  'osol 2': 'branch2',
  'osol2': 'branch2',
  'osoul 2 pos': 'branch2',
  'osoul 2': 'branch2',
  'branch 2': 'branch2',
  'branch2': 'branch2',
  'pos 2': 'branch2',
  'الفرع الثاني': 'branch2',
  'الفرع 2': 'branch2',
  'فرع 2': 'branch2',
  'فرع الثاني': 'branch2',
  'أصول 2': 'branch2',
  'اصول 2': 'branch2',
}

export interface CategoryMeta {
  key: string
  arabic: string
  original: string
  color: string
}

export const CATEGORY_DEFINITIONS: Record<string, CategoryMeta> = {
  MEDICINE: {
    key: 'MEDICINE',
    arabic: 'دواء',
    original: 'MEDICINE',
    color: '#0D7A66',
  },
  'MEDICAL COSMOTICS': {
    key: 'MEDICAL COSMOTICS',
    arabic: 'مستحضرات تجميل طبية',
    original: 'MEDICAL COSMOTICS',
    color: '#2563A8',
  },
  COSMETICS: {
    key: 'COSMETICS',
    arabic: 'تجميل',
    original: 'COSMETICS',
    color: '#C26A3D',
  },
  BABYFOOD: {
    key: 'BABYFOOD',
    arabic: 'لبن أطفال',
    original: 'BABYFOOD',
    color: '#2F8F83',
  },
  DIAPERS: {
    key: 'DIAPERS',
    arabic: 'حفاضات',
    original: 'DIAPERS',
    color: '#7B6D8D',
  },
  'MEDICAL SUPPLIES AND TOOLS': {
    key: 'MEDICAL SUPPLIES AND TOOLS',
    arabic: 'مستلزمات وأدوات طبية',
    original: 'MEDICAL SUPPLIES AND TOOLS',
    color: '#4E7A9B',
  },
}

const CATEGORY_SYNONYMS: Record<string, string> = {
  medicine: 'MEDICINE',
  medicines: 'MEDICINE',
  drug: 'MEDICINE',
  drugs: 'MEDICINE',
  rx: 'MEDICINE',
  otc: 'MEDICINE',
  دواء: 'MEDICINE',
  أدوية: 'MEDICINE',
  ادوية: 'MEDICINE',
  cosmetics: 'COSMETICS',
  cosmetic: 'COSMETICS',
  beauty: 'COSMETICS',
  تجميل: 'COSMETICS',
  مستحضرات: 'COSMETICS',
  babyfood: 'BABYFOOD',
  'baby food': 'BABYFOOD',
  'baby milk': 'BABYFOOD',
  infant: 'BABYFOOD',
  'لبن أطفال': 'BABYFOOD',
  'لبن اطفال': 'BABYFOOD',
  'حليب أطفال': 'BABYFOOD',
  'حليب اطفال': 'BABYFOOD',
  diapers: 'DIAPERS',
  diaper: 'DIAPERS',
  حفاضات: 'DIAPERS',
  حفائظ: 'DIAPERS',
  'medical supplies and tools': 'MEDICAL SUPPLIES AND TOOLS',
  'medical supplies': 'MEDICAL SUPPLIES AND TOOLS',
  'medical tools': 'MEDICAL SUPPLIES AND TOOLS',
  supplies: 'MEDICAL SUPPLIES AND TOOLS',
  'مستلزمات وأدوات طبية': 'MEDICAL SUPPLIES AND TOOLS',
  'مستلزمات وادوات طبية': 'MEDICAL SUPPLIES AND TOOLS',
  'مستلزمات طبية': 'MEDICAL SUPPLIES AND TOOLS',
  'medical cosmotics': 'MEDICAL COSMOTICS',
  'medical cosmetics': 'MEDICAL COSMOTICS',
  'dermo cosmetics': 'MEDICAL COSMOTICS',
  dermocosmetics: 'MEDICAL COSMOTICS',
  'مستحضرات تجميل طبية': 'MEDICAL COSMOTICS',
  'تجميل طبي': 'MEDICAL COSMOTICS',
}

export function normalizeCategory(raw: string | undefined | null): CategoryMeta {
  const cleaned = (raw ?? '').toString().trim()
  if (!cleaned) {
    return { key: 'UNCATEGORIZED', arabic: 'غير مصنف', original: 'غير مصنف', color: '#7D928D' }
  }
  const upper = cleaned.toUpperCase().replace(/\s+/g, ' ')
  if (CATEGORY_DEFINITIONS[upper]) {
    return CATEGORY_DEFINITIONS[upper]
  }
  const lower = cleaned.toLowerCase().replace(/\s+/g, ' ')
  const mappedKey = CATEGORY_SYNONYMS[lower]
  if (mappedKey && CATEGORY_DEFINITIONS[mappedKey]) {
    return CATEGORY_DEFINITIONS[mappedKey]
  }
  // Substring fallback for Dawa Tech hierarchical categories like "All / MEDICINE"
  const parts = cleaned.split('/').map((p) => p.trim())
  const lastPart = parts[parts.length - 1]
  if (lastPart && lastPart !== cleaned) {
    const sub = normalizeCategory(lastPart)
    if (sub.key !== lastPart.toUpperCase()) return sub
  }
  return {
    key: upper,
    arabic: cleaned,
    original: cleaned,
    color: '#6C8480',
  }
}

export function getCategoryMeta(key: string, fallbackRaw?: string): CategoryMeta {
  if (CATEGORY_DEFINITIONS[key]) return CATEGORY_DEFINITIONS[key]
  return normalizeCategory(fallbackRaw ?? key)
}

export const ACCOUNTING_WARNING_KEYWORDS = [
  'account.move',
  'journal entry',
  'journal entries',
  'journal item',
  'general ledger',
  'accounting invoice',
  'account invoice',
  'customer invoice',
  'فواتير المحاسبة',
  'فاتورة محاسبية',
  'فواتير محاسبية',
  'قيود محاسبية',
  'دفتر اليومية',
  'القيود اليومية',
  'قيد يومية',
  'حركة حساب',
  'account_move',
]

export const STORAGE_KEYS = {
  theme: 'osol_theme_mode',
  presets: 'osol_mapping_presets_v1',
  customBranchAliases: 'osol_branch_aliases_v1',
  stagnantThreshold: 'osol_stagnant_days_v1',
}

// ============================================================
// Number & Date Formatting Helpers
// ============================================================

const moneyFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const intFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const percentFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return moneyFmt.format(safe)
}

export function formatSAR(value: number): string {
  return `${formatMoney(value)} ${CURRENCY_LABEL}`
}

export function formatSignedSAR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  const prefix = safe > 0.004 ? '+' : safe < -0.004 ? '-' : ''
  return `${prefix}${formatMoney(Math.abs(safe))} ${CURRENCY_LABEL}`
}

export function formatInt(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return intFmt.format(Math.round(safe))
}

export function formatPct(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return `${percentFmt.format(safe)}%`
}

export function formatSignedPct(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  const prefix = safe > 0.004 ? '+' : safe < -0.004 ? '-' : ''
  return `${prefix}${percentFmt.format(Math.abs(safe))}%`
}

/** Format a local Date object as YYYY-MM-DD */
export function toDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Parse YYYY-MM-DD into a local Date at noon (avoids DST issues) */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0)
}

export function addDaysToKey(key: string, delta: number): string {
  const d = parseDateKey(key)
  d.setDate(d.getDate() + delta)
  return toDateKey(d)
}

export function diffDaysKeys(a: string, b: string): number {
  const da = parseDateKey(a).getTime()
  const db = parseDateKey(b).getTime()
  return Math.round((da - db) / 86400000)
}

/**
 * Mandatory Business Day Rule:
 * Any transaction from 00:00:00 to 02:59:59 belongs to the PREVIOUS business day.
 */
export function computeBusinessDate(year: number, month: number, day: number, hour: number): string {
  const d = new Date(year, month - 1, day, 12, 0, 0, 0)
  if (hour >= 0 && hour < BUSINESS_DAY_CUTOFF_HOUR) {
    d.setDate(d.getDate() - 1)
  }
  return toDateKey(d)
}

/** Current real-clock business date */
export function getCurrentBusinessDate(now = new Date()): string {
  return computeBusinessDate(now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours())
}

const ARABIC_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
]

export function formatDateAr(key: string | null | undefined, withWeekday = false): string {
  if (!key) return '—'
  const parts = key.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return key
  const d = parseDateKey(key)
  const monthName = ARABIC_MONTHS[d.getMonth()]
  const base = `${parts[2]} ${monthName} ${parts[0]}`
  return withWeekday ? `${ARABIC_DAYS[d.getDay()]}، ${base}` : base
}

export function formatShortDateAr(key: string | null | undefined): string {
  if (!key) return '—'
  const parts = key.split('-').map(Number)
  if (parts.length !== 3) return key
  const monthName = ARABIC_MONTHS[(parts[1] || 1) - 1]
  return `${parts[2]} ${monthName}`
}

export function formatRangeAr(start: string | null, end: string | null): string {
  if (!start || !end) return 'لا توجد بيانات'
  if (start === end) return formatDateAr(start, true)
  return `من ${formatDateAr(start)} إلى ${formatDateAr(end)}`
}

export function formatMonthYearAr(key: string): string {
  const parts = key.split('-').map(Number)
  if (parts.length < 2) return key
  return `${ARABIC_MONTHS[(parts[1] || 1) - 1]} ${parts[0]}`
}
