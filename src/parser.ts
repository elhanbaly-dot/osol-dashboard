import * as XLSX from 'xlsx'
import {
  ACCOUNTING_WARNING_KEYWORDS,
  BRANCH_ALIASES,
  computeBusinessDate,
  normalizeCategory,
} from './constants'
import { findMappingPreset, loadCustomBranchAliases } from './db'
import type {
  BranchId,
  InventoryColumnMapping,
  InventoryItem,
  SalesColumnMapping,
  SalesRecord,
  UploadKind,
} from './types'

export interface ParsedWorkbook {
  fileName: string
  workbook: XLSX.WorkBook
  sheetNames: string[]
}

export interface SheetData {
  sheetName: string
  headers: string[]
  rows: Record<string, unknown>[]
  signature: string
  accountingWarning: string | null
}

/** Convert Arabic-Indic / Persian digits to Western digits */
function normalizeDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
}

function cleanHeaderKey(h: string): string {
  return normalizeDigits(h)
    .toLowerCase()
    .replace(/[\u200f\u200e\ufeff]/g, '') // strip RTL/LTR/BOM marks
    .replace(/[_/\-–—()[\]{}:.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildHeaderSignature(headers: string[]): string {
  return [...headers]
    .map((h) => cleanHeaderKey(h))
    .filter(Boolean)
    .sort()
    .join('|')
}

export async function readSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  const lower = file.name.toLowerCase()
  const buffer = await file.arrayBuffer()
  let workbook: XLSX.WorkBook

  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    let text = ''
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      // Fallback for Excel Arabic CSV exports encoded in Windows-1256
      text = new TextDecoder('windows-1256').decode(buffer)
    }
    text = text.replace(/^\ufeff/, '')
    workbook = XLSX.read(text, { type: 'string', raw: true })
  } else {
    workbook = XLSX.read(buffer, { type: 'array', raw: true, cellDates: false })
  }

  return {
    fileName: file.name,
    workbook,
    sheetNames: workbook.SheetNames,
  }
}

export function extractSheetData(
  parsed: ParsedWorkbook,
  sheetName: string,
): SheetData {
  const sheet = parsed.workbook.Sheets[sheetName]
  if (!sheet) {
    return {
      sheetName,
      headers: [],
      rows: [],
      signature: '',
      accountingWarning: null,
    }
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  })

  if (matrix.length === 0) {
    return {
      sheetName,
      headers: [],
      rows: [],
      signature: '',
      accountingWarning: null,
    }
  }

  // Smart header row detection (skip top metadata/title banner rows if any)
  let headerRowIdx = 0
  let bestScore = -1
  const maxScan = Math.min(8, matrix.length)
  for (let i = 0; i < maxScan; i++) {
    const row = matrix[i]
    if (!Array.isArray(row)) continue
    const nonEmpty = row.filter((c) => String(c ?? '').trim().length > 0).length
    if (nonEmpty > bestScore) {
      bestScore = nonEmpty
      headerRowIdx = i
    }
  }

  const rawHeaders = (matrix[headerRowIdx] as unknown[]).map((c, idx) => {
    const cleaned = String(c ?? '')
      .replace(/[\u200f\u200e\ufeff]/g, '')
      .trim()
    return cleaned || `عمود_${idx + 1}`
  })

  // Ensure unique header names
  const seen = new Map<string, number>()
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0
    seen.set(h, count + 1)
    return count === 0 ? h : `${h} (${count + 1})`
  })

  const rows: Record<string, unknown>[] = []
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rawRow = matrix[r] as unknown[]
    if (!rawRow || rawRow.every((c) => String(c ?? '').trim() === '')) continue
    const obj: Record<string, unknown> = {}
    headers.forEach((h, idx) => {
      obj[h] = rawRow[idx] ?? ''
    })
    rows.push(obj)
  }

  const signature = buildHeaderSignature(headers)
  const accountingWarning = detectAccountingSource(parsed.fileName, sheetName, headers)

  return { sheetName, headers, rows, signature, accountingWarning }
}

function detectAccountingSource(
  fileName: string,
  sheetName: string,
  headers: string[],
): string | null {
  const haystack = cleanHeaderKey(`${fileName} ${sheetName} ${headers.join(' ')}`)
  for (const kw of ACCOUNTING_WARNING_KEYWORDS) {
    if (haystack.includes(cleanHeaderKey(kw))) {
      return `تم اكتشاف مؤشر على أن هذا الملف قد يكون ملف «فواتير محاسبية / قيود يومية» (${kw}). لا تجمع مبيعات نقاط البيع (POS) مع فواتير المحاسبة أبدًا لأنهما نفس العمليات!`
    }
  }
  return null
}

// ============================================================
// Auto Column Mapping
// ============================================================

function findBestHeader(headers: string[], patterns: string[], exclude: string[] = []): string {
  const cleanedHeaders = headers.map((h) => ({ raw: h, clean: cleanHeaderKey(h) }))

  // Exact match first
  for (const p of patterns) {
    const cp = cleanHeaderKey(p)
    const exact = cleanedHeaders.find(
      (h) => h.clean === cp && !exclude.includes(h.raw),
    )
    if (exact) return exact.raw
  }

  // Contains match next
  for (const p of patterns) {
    const cp = cleanHeaderKey(p)
    const found = cleanedHeaders.find(
      (h) => h.clean.includes(cp) && !exclude.includes(h.raw),
    )
    if (found) return found.raw
  }

  return ''
}

export function autoDetectSalesMapping(
  headers: string[],
  signature: string,
): { mapping: SalesColumnMapping; fromPreset: boolean; branchAliases: Record<string, BranchId> } {
  const preset = findMappingPreset('sales', signature)
  if (preset) {
    return {
      mapping: preset.mapping as SalesColumnMapping,
      fromPreset: true,
      branchAliases: preset.branchAliases || {},
    }
  }

  const datetime = findBestHeader(headers, [
    'التاريخ والوقت',
    'تاريخ ووقت',
    'date and time',
    'datetime',
    'order date',
    'تاريخ الطلب',
    'وقت البيع',
    'date',
    'التاريخ',
  ])

  const timeOnly = findBestHeader(
    headers,
    ['الوقت فقط', 'الوقت', 'time', 'الساعة', 'hour'],
    datetime ? [datetime] : [],
  )

  const hasTimeInDatetime =
    cleanHeaderKey(datetime).includes('وقت') ||
    cleanHeaderKey(datetime).includes('time') ||
    cleanHeaderKey(datetime).includes('datetime')

  const branch = findBestHeader(headers, [
    'نقطة البيع',
    'point of sale',
    'pos config',
    'pos',
    'الفرع',
    'branch',
    'المتجر',
    'store',
    'session',
    'الجلسة',
  ])

  const pharmacist = findBestHeader(headers, [
    'الصيدلي',
    'اسم الصيدلي',
    'الكاشير',
    'البائع',
    'المستخدم',
    'الموظف',
    'pharmacist',
    'cashier',
    'salesperson',
    'responsible',
    'employee',
    'user',
  ])

  const orderId = findBestHeader(headers, [
    'رقم الطلب',
    'رقم الفاتورة',
    'رقم الايصال',
    'رقم الإيصال',
    'المرجع',
    'order ref',
    'order number',
    'order id',
    'receipt',
    'ref',
    'order',
    'invoice',
    'reference',
  ])

  const totalInclVat = findBestHeader(headers, [
    'الإجمالي شامل الضريبة',
    'الاجمالي شامل الضريبة',
    'شامل الضريبة',
    'صافي الإجمالي',
    'صافي المبيعات',
    'الإجمالي',
    'الاجمالي',
    'المبلغ',
    'total incl tax',
    'total incl vat',
    'amount total',
    'grand total',
    'net total',
    'price subtotal incl',
    'subtotal incl',
    'total',
    'amount',
    'net',
  ])

  const itemName = findBestHeader(headers, [
    'اسم الصنف',
    'الصنف',
    'اسم المنتج',
    'المنتج',
    'الدواء',
    'product name',
    'item name',
    'product',
    'item',
    'description',
  ])

  const category = findBestHeader(headers, [
    'فئة المنتج',
    'الفئة',
    'التصنيف',
    'المجموعة',
    'product category',
    'category',
    'categ',
    'group',
  ])

  const qty = findBestHeader(headers, [
    'الكمية',
    'عدد القطع',
    'qty',
    'quantity',
    'units',
  ])

  const statusOrType = findBestHeader(headers, [
    'نوع العملية',
    'نوع الطلب',
    'الحالة',
    'مرتجع',
    'type',
    'status',
    'state',
  ])

  return {
    mapping: {
      datetime: hasTimeInDatetime ? datetime : datetime,
      dateOnly: hasTimeInDatetime ? '' : datetime,
      timeOnly: hasTimeInDatetime ? '' : timeOnly,
      branch,
      pharmacist,
      orderId,
      totalInclVat,
      itemName,
      category,
      qty,
      statusOrType,
    },
    fromPreset: false,
    branchAliases: {},
  }
}

export function autoDetectInventoryMapping(
  headers: string[],
  signature: string,
): { mapping: InventoryColumnMapping; fromPreset: boolean; branchAliases: Record<string, BranchId> } {
  const preset = findMappingPreset('inventory', signature)
  if (preset) {
    return {
      mapping: preset.mapping as InventoryColumnMapping,
      fromPreset: true,
      branchAliases: preset.branchAliases || {},
    }
  }

  const branch = findBestHeader(headers, [
    'الفرع',
    'نقطة البيع',
    'المستودع',
    'الموقع',
    'branch',
    'warehouse',
    'location',
    'pos',
    'store',
  ])

  const itemName = findBestHeader(headers, [
    'اسم الصنف',
    'الصنف',
    'اسم المنتج',
    'المنتج',
    'الدواء',
    'product name',
    'item name',
    'product',
    'item',
    'name',
  ])

  const sku = findBestHeader(headers, [
    'الكود',
    'الباركود',
    'رمز الصنف',
    'barcode',
    'sku',
    'code',
    'internal reference',
    'default code',
  ])

  const category = findBestHeader(headers, [
    'فئة المنتج',
    'الفئة',
    'التصنيف',
    'المجموعة',
    'product category',
    'category',
    'categ',
  ])

  const qtyOnHand = findBestHeader(headers, [
    'الكمية في اليد',
    'الرصيد',
    'المتوفر',
    'الكمية المتاحة',
    'الكمية',
    'qty on hand',
    'quantity on hand',
    'on hand',
    'available qty',
    'stock',
    'qty',
    'quantity',
  ])

  const costValue = findBestHeader(headers, [
    'قيمة التكلفة',
    'إجمالي التكلفة',
    'اجمالي التكلفة',
    'قيمة المخزون',
    'total cost',
    'stock value',
    'inventory value',
    'value',
    'cost value',
    'تكلفة الوحدة',
    'سعر التكلفة',
    'التكلفة',
    'standard price',
    'unit cost',
    'cost',
  ])

  const cleanCost = cleanHeaderKey(costValue)
  const costMode: 'total' | 'unit' =
    cleanCost.includes('وحدة') ||
    cleanCost.includes('unit') ||
    cleanCost.includes('standard price') ||
    cleanCost.includes('سعر التكلفة')
      ? 'unit'
      : 'total'

  const expiryDate = findBestHeader(headers, [
    'تاريخ الانتهاء',
    'انتهاء الصلاحية',
    'الصلاحية',
    'expiry date',
    'expiration date',
    'expiry',
    'expiration',
    'exp date',
    'use date',
  ])

  const lastSaleDate = findBestHeader(headers, [
    'آخر تاريخ بيع',
    'اخر تاريخ بيع',
    'آخر بيع',
    'اخر بيع',
    'last sale date',
    'last sold',
    'last sale',
    'last movement',
  ])

  return {
    mapping: {
      branch,
      itemName,
      sku,
      category,
      qtyOnHand,
      costValue,
      costMode,
      expiryDate,
      lastSaleDate,
    },
    fromPreset: false,
    branchAliases: {},
  }
}

export function isMappingComplete(
  kind: UploadKind,
  mapping: SalesColumnMapping | InventoryColumnMapping,
): boolean {
  if (kind === 'sales') {
    const m = mapping as SalesColumnMapping
    const hasDate = Boolean(m.datetime || m.dateOnly)
    return Boolean(hasDate && m.branch && m.totalInclVat)
  }
  const m = mapping as InventoryColumnMapping
  return Boolean(m.branch && m.itemName && m.qtyOnHand && m.costValue)
}

// ============================================================
// Branch & Value Parsers
// ============================================================

export function resolveBranch(
  raw: unknown,
  extraAliases: Record<string, BranchId> = {},
): BranchId | null {
  const s = String(raw ?? '')
    .replace(/[\u200f\u200e\ufeff]/g, '')
    .trim()
  if (!s) return null
  const lower = normalizeDigits(s).toLowerCase().replace(/\s+/g, ' ')
  const combined = { ...BRANCH_ALIASES, ...loadCustomBranchAliases(), ...extraAliases }

  if (combined[lower]) return combined[lower]
  if (combined[s]) return combined[s]

  // Substring smart matching for Dawa Tech POS names like "OSOL 1 POS/0042"
  if (/osol\s*1|osoul\s*1|branch\s*1|فرع\s*1|فرع\s*الأول|فرع\s*الاول|الفرع\s*الأول|الفرع\s*الاول/.test(lower)) {
    return 'branch1'
  }
  if (/osol\s*2|osoul\s*2|branch\s*2|فرع\s*2|فرع\s*الثاني|الفرع\s*الثاني/.test(lower)) {
    return 'branch2'
  }
  return null
}

export function collectUnrecognizedBranches(
  rows: Record<string, unknown>[],
  branchColumn: string,
  extraAliases: Record<string, BranchId> = {},
): string[] {
  if (!branchColumn) return []
  const set = new Set<string>()
  for (const row of rows) {
    const raw = String(row[branchColumn] ?? '').trim()
    if (!raw) continue
    if (!resolveBranch(raw, extraAliases)) {
      set.add(raw)
    }
  }
  return Array.from(set).slice(0, 15)
}

export function parseFlexibleNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (raw === null || raw === undefined) return null
  let s = normalizeDigits(String(raw))
    .replace(/\u066c/g, ',') // Arabic thousands separator ٬
    .replace(/\u066b/g, '.') // Arabic decimal separator ٫
    .replace(/[\u200f\u200e\ufeff\s]/g, '')
    .replace(/SAR|SR|ر\.س|ريال|رس/gi, '')
    .trim()

  if (!s) return null
  // Parentheses indicate negative accounting amount e.g. (125.50)
  let neg = false
  if (s.startsWith('(') && s.endsWith(')')) {
    neg = true
    s = s.slice(1, -1)
  }
  if (s.startsWith('-')) {
    neg = true
    s = s.slice(1)
  } else if (s.startsWith('+')) {
    s = s.slice(1)
  }

  // Handle thousand separators vs decimal comma
  const commaCount = (s.match(/,/g) || []).length
  const dotCount = (s.match(/\./g) || []).length
  if (commaCount > 0 && dotCount > 0) {
    s = s.replace(/,/g, '')
  } else if (commaCount === 1 && dotCount === 0) {
    const parts = s.split(',')
    if (parts[1].length === 2 || parts[1].length === 1) {
      s = s.replace(',', '.')
    } else {
      s = s.replace(/,/g, '')
    }
  } else if (commaCount > 1) {
    s = s.replace(/,/g, '')
  }

  const num = Number(s)
  if (!Number.isFinite(num)) return null
  return neg ? -Math.abs(num) : num
}

interface ParsedDateTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  iso: string
  dateKey: string
  businessDate: string
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function buildParsedDateTime(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
  second = 0,
): ParsedDateTime | null {
  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null
  }
  const h = Math.max(0, Math.min(23, Math.floor(hour)))
  const min = Math.max(0, Math.min(59, Math.floor(minute)))
  const sec = Math.max(0, Math.min(59, Math.floor(second)))
  const dateKey = `${year}-${pad2(month)}-${pad2(day)}`
  const iso = `${dateKey}T${pad2(h)}:${pad2(min)}:${pad2(sec)}`
  const businessDate = computeBusinessDate(year, month, day, h)
  return { year, month, day, hour: h, minute: min, second: sec, iso, dateKey, businessDate }
}

function parseTimePart(raw: unknown): { h: number; m: number; s: number } | null {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number' && raw >= 0 && raw < 1) {
    const totalSec = Math.round(raw * 86400)
    return {
      h: Math.floor(totalSec / 3600) % 24,
      m: Math.floor((totalSec % 3600) / 60),
      s: totalSec % 60,
    }
  }
  const str = normalizeDigits(String(raw)).trim()
  const match = str.match(/(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(am|pm|ص|م)?/i)
  if (!match) return null
  let h = Number(match[1])
  const m = Number(match[2])
  const s = Number(match[3] || 0)
  const ampm = (match[4] || '').toLowerCase()
  if ((ampm === 'pm' || ampm === 'م') && h < 12) h += 12
  if ((ampm === 'am' || ampm === 'ص') && h === 12) h = 0
  return { h, m, s }
}

export function parseFlexibleDateTime(
  rawDate: unknown,
  rawTime?: unknown,
): ParsedDateTime | null {
  if (rawDate === null || rawDate === undefined || rawDate === '') return null

  const explicitTime = parseTimePart(rawTime)

  // Excel serial date number
  if (typeof rawDate === 'number' && rawDate > 25000 && rawDate < 80000) {
    const code = XLSX.SSF.parse_date_code(rawDate)
    if (code) {
      return buildParsedDateTime(
        code.y,
        code.m,
        code.d,
        explicitTime ? explicitTime.h : code.H,
        explicitTime ? explicitTime.m : code.M,
        explicitTime ? explicitTime.s : Math.floor(code.S),
      )
    }
  }

  const str = normalizeDigits(String(rawDate)).trim()
  if (!str) return null

  // ISO style: YYYY-MM-DD or YYYY/MM/DD with optional time
  let match = str.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(am|pm|ص|م)?)?/i,
  )
  if (match) {
    let h = explicitTime ? explicitTime.h : Number(match[4] ?? 12)
    const min = explicitTime ? explicitTime.m : Number(match[5] ?? 0)
    const sec = explicitTime ? explicitTime.s : Number(match[6] ?? 0)
    const ampm = (match[7] || '').toLowerCase()
    if (!explicitTime && match[4] !== undefined) {
      if ((ampm === 'pm' || ampm === 'م') && h < 12) h += 12
      if ((ampm === 'am' || ampm === 'ص') && h === 12) h = 0
    }
    return buildParsedDateTime(Number(match[1]), Number(match[2]), Number(match[3]), h, min, sec)
  }

  // DD/MM/YYYY or DD-MM-YYYY (Saudi standard)
  match = str.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(am|pm|ص|م)?)?/i,
  )
  if (match) {
    let d = Number(match[1])
    let mo = Number(match[2])
    const y = Number(match[3])
    // If second number > 12, it must be day (MM/DD/YYYY)
    if (mo > 12 && d <= 12) {
      const tmp = d
      d = mo
      mo = tmp
    }
    let h = explicitTime ? explicitTime.h : Number(match[4] ?? 12)
    const min = explicitTime ? explicitTime.m : Number(match[5] ?? 0)
    const sec = explicitTime ? explicitTime.s : Number(match[6] ?? 0)
    const ampm = (match[7] || '').toLowerCase()
    if (!explicitTime && match[4] !== undefined) {
      if ((ampm === 'pm' || ampm === 'م') && h < 12) h += 12
      if ((ampm === 'am' || ampm === 'ص') && h === 12) h = 0
    }
    return buildParsedDateTime(y, mo, d, h, min, sec)
  }

  // Last resort JS Date parse
  const parsed = new Date(str)
  if (!Number.isNaN(parsed.getTime())) {
    return buildParsedDateTime(
      parsed.getFullYear(),
      parsed.getMonth() + 1,
      parsed.getDate(),
      explicitTime ? explicitTime.h : parsed.getHours(),
      explicitTime ? explicitTime.m : parsed.getMinutes(),
      explicitTime ? explicitTime.s : parsed.getSeconds(),
    )
  }

  return null
}

// ============================================================
// Normalize Rows into Domain Records
// ============================================================

export function normalizeSalesRows(
  rows: Record<string, unknown>[],
  mapping: SalesColumnMapping,
  fileName: string,
  extraAliases: Record<string, BranchId> = {},
): {
  records: SalesRecord[]
  skippedRows: number
  duplicatesRemoved: number
} {
  const records: SalesRecord[] = []
  const seenKeys = new Set<string>()
  let skippedRows = 0
  let duplicatesRemoved = 0

  rows.forEach((row, idx) => {
    const rawDate = mapping.datetime ? row[mapping.datetime] : row[mapping.dateOnly]
    const rawTime = mapping.timeOnly ? row[mapping.timeOnly] : undefined
    const dt = parseFlexibleDateTime(rawDate, rawTime)
    if (!dt) {
      skippedRows++
      return
    }

    const branchRaw = String(row[mapping.branch] ?? '').trim()
    const branchId = resolveBranch(branchRaw, extraAliases)
    if (!branchId) {
      skippedRows++
      return
    }

    const numVal = parseFlexibleNumber(row[mapping.totalInclVat])
    if (numVal === null) {
      skippedRows++
      return
    }

    // Check optional status/type for return hint
    let total = Math.round(numVal * 100) / 100
    const statusText = mapping.statusOrType ? String(row[mapping.statusOrType] ?? '').toLowerCase() : ''
    const mentionsReturn =
      statusText.includes('مرتجع') ||
      statusText.includes('استرجاع') ||
      statusText.includes('return') ||
      statusText.includes('refund') ||
      statusText.includes('credit')
    if (mentionsReturn && total > 0) {
      total = -total
    }

    const pharmacistRaw = mapping.pharmacist ? String(row[mapping.pharmacist] ?? '').trim() : ''
    const pharmacist = pharmacistRaw || 'غير محدد'
    const orderIdRaw = mapping.orderId ? String(row[mapping.orderId] ?? '').trim() : ''
    const orderId = orderIdRaw || `${branchId}-${dt.dateKey}-${idx + 1}`
    const itemName = mapping.itemName ? String(row[mapping.itemName] ?? '').trim() || undefined : undefined
    const categoryRaw = mapping.category ? String(row[mapping.category] ?? '').trim() || undefined : undefined
    const catMeta = categoryRaw ? normalizeCategory(categoryRaw) : undefined
    const qtyVal = mapping.qty ? parseFlexibleNumber(row[mapping.qty]) : null

    // Exact duplicate protection (re-exported overlapping lines)
    const dedupKey = `${branchId}|${orderId}|${dt.iso}|${total.toFixed(2)}|${pharmacist}|${itemName ?? ''}|${qtyVal ?? ''}`
    if (seenKeys.has(dedupKey)) {
      duplicatesRemoved++
      return
    }
    seenKeys.add(dedupKey)

    records.push({
      id: `s-${branchId}-${dt.businessDate}-${idx}-${Math.abs(hashCode(dedupKey))}`,
      branchId,
      branchRaw,
      orderId,
      timestamp: dt.iso,
      businessDate: dt.businessDate,
      pharmacist,
      totalInclVat: total,
      isReturn: total < 0,
      itemName,
      categoryRaw,
      categoryKey: catMeta?.key,
      qty: qtyVal !== null ? qtyVal : undefined,
      sourceFile: fileName,
    })
  })

  return { records, skippedRows, duplicatesRemoved }
}

export function normalizeInventoryRows(
  rows: Record<string, unknown>[],
  mapping: InventoryColumnMapping,
  fileName: string,
  extraAliases: Record<string, BranchId> = {},
): {
  items: InventoryItem[]
  skippedRows: number
  duplicatesRemoved: number
} {
  const items: InventoryItem[] = []
  const seenKeys = new Set<string>()
  let skippedRows = 0
  let duplicatesRemoved = 0

  rows.forEach((row, idx) => {
    const branchRaw = String(row[mapping.branch] ?? '').trim()
    const branchId = resolveBranch(branchRaw, extraAliases)
    const itemName = String(row[mapping.itemName] ?? '').trim()
    if (!branchId || !itemName) {
      skippedRows++
      return
    }

    const qty = parseFlexibleNumber(row[mapping.qtyOnHand]) ?? 0
    const rawCost = parseFlexibleNumber(row[mapping.costValue])
    if (rawCost === null) {
      skippedRows++
      return
    }

    const costValue =
      mapping.costMode === 'unit'
        ? Math.round(rawCost * qty * 100) / 100
        : Math.round(rawCost * 100) / 100
    const unitCost =
      mapping.costMode === 'unit'
        ? Math.round(rawCost * 100) / 100
        : qty !== 0
          ? Math.round((costValue / qty) * 100) / 100
          : 0

    const sku = mapping.sku ? String(row[mapping.sku] ?? '').trim() || undefined : undefined
    const categoryRaw = mapping.category ? String(row[mapping.category] ?? '').trim() : ''
    const catMeta = normalizeCategory(categoryRaw)

    const expParsed = mapping.expiryDate ? parseFlexibleDateTime(row[mapping.expiryDate]) : null
    const lastSaleParsed = mapping.lastSaleDate
      ? parseFlexibleDateTime(row[mapping.lastSaleDate])
      : null

    const dedupKey = `${branchId}|${sku ?? itemName}|${expParsed?.dateKey ?? ''}|${qty}|${costValue.toFixed(2)}`
    if (seenKeys.has(dedupKey)) {
      duplicatesRemoved++
      return
    }
    seenKeys.add(dedupKey)

    items.push({
      id: `i-${branchId}-${idx}-${Math.abs(hashCode(dedupKey))}`,
      branchId,
      branchRaw,
      itemName,
      sku,
      categoryRaw: categoryRaw || catMeta.original,
      categoryKey: catMeta.key,
      qtyOnHand: Math.round(qty * 100) / 100,
      costValue,
      unitCost,
      expiryDate: expParsed?.dateKey,
      lastSaleDate: lastSaleParsed?.dateKey,
      sourceFile: fileName,
    })
  })

  return { items, skippedRows, duplicatesRemoved }
}

function hashCode(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  }
  return h
}

export function mergeSalesRecords(
  existing: SalesRecord[],
  incoming: SalesRecord[],
): { merged: SalesRecord[]; duplicatesRemoved: number } {
  const seen = new Set<string>()
  const out: SalesRecord[] = []
  let duplicatesRemoved = 0

  for (const r of existing) {
    const key = `${r.branchId}|${r.orderId}|${r.timestamp}|${r.totalInclVat.toFixed(2)}|${r.pharmacist}|${r.itemName ?? ''}`
    seen.add(key)
    out.push(r)
  }
  for (const r of incoming) {
    const key = `${r.branchId}|${r.orderId}|${r.timestamp}|${r.totalInclVat.toFixed(2)}|${r.pharmacist}|${r.itemName ?? ''}`
    if (seen.has(key)) {
      duplicatesRemoved++
      continue
    }
    seen.add(key)
    out.push(r)
  }
  return { merged: out, duplicatesRemoved }
}
