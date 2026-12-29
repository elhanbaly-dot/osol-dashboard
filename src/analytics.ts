import * as XLSX from 'xlsx'
import {
  BRANCH_META,
  addDaysToKey,
  diffDaysKeys,
  formatDateAr,
  formatInt,
  formatMoney,
  formatRangeAr,
  getCategoryMeta,
  getCurrentBusinessDate,
} from './constants'
import type {
  BranchId,
  BranchInventorySummary,
  CategoryBreakdown,
  DailyBranchPoint,
  ExpiryAlertItem,
  ExpiryStatus,
  InventoryItem,
  PeriodMetrics,
  PharmacistStats,
  SalesRecord,
  StagnantAlertItem,
} from './types'

// ============================================================
// Core Date & Business-Day Helpers
// ============================================================

export function getAvailableBusinessDates(sales: SalesRecord[]): string[] {
  const set = new Set<string>()
  for (const r of sales) {
    if (r.businessDate) set.add(r.businessDate)
  }
  return Array.from(set).sort()
}

export function getDataBounds(sales: SalesRecord[]): {
  minDate: string | null
  maxDate: string | null
  allDates: string[]
  lastFullBusinessDate: string | null
  currentBusinessDate: string
  yesterdayBusinessDate: string
} {
  const currentBusinessDate = getCurrentBusinessDate()
  const yesterdayBusinessDate = addDaysToKey(currentBusinessDate, -1)
  const allDates = getAvailableBusinessDates(sales)
  if (allDates.length === 0) {
    return {
      minDate: null,
      maxDate: null,
      allDates: [],
      lastFullBusinessDate: null,
      currentBusinessDate,
      yesterdayBusinessDate,
    }
  }
  const minDate = allDates[0]
  const maxDate = allDates[allDates.length - 1]

  // Exclude today's ongoing business date if present, so "آخر يوم عمل كامل" is always complete
  const completedDates = allDates.filter((d) => d < currentBusinessDate)
  const lastFullBusinessDate =
    completedDates.length > 0 ? completedDates[completedDates.length - 1] : maxDate

  return {
    minDate,
    maxDate,
    allDates,
    lastFullBusinessDate,
    currentBusinessDate,
    yesterdayBusinessDate,
  }
}

export function filterSalesByRange(
  sales: SalesRecord[],
  startDate: string | null,
  endDate: string | null,
  branchFilter: BranchId | 'all' = 'all',
): SalesRecord[] {
  return sales.filter((r) => {
    if (branchFilter !== 'all' && r.branchId !== branchFilter) return false
    if (startDate && r.businessDate < startDate) return false
    if (endDate && r.businessDate > endDate) return false
    return true
  })
}

export function computePeriodMetrics(
  records: SalesRecord[],
  label: string,
  startDate: string | null,
  endDate: string | null,
  denominatorForShare?: number,
): PeriodMetrics {
  const currentBiz = getCurrentBusinessDate()
  const uniqueOrders = new Set<string>()
  const uniqueReturnOrders = new Set<string>()
  const uniqueDays = new Set<string>()
  let hasPartialDay = false

  let totalSales = 0
  let positiveSales = 0
  let returnsTotal = 0

  for (const r of records) {
    totalSales += r.totalInclVat
    if (r.totalInclVat < 0) {
      returnsTotal += r.totalInclVat
      uniqueReturnOrders.add(`${r.branchId}|${r.orderId}`)
    } else {
      positiveSales += r.totalInclVat
    }
    uniqueOrders.add(`${r.branchId}|${r.orderId}`)
    if (r.businessDate) {
      uniqueDays.add(r.businessDate)
      if (r.businessDate >= currentBiz) hasPartialDay = true
    }
  }

  const fullDaysSet = Array.from(uniqueDays).filter((d) => d < currentBiz)
  const fullBusinessDays = fullDaysSet.length
  const divisorDays = fullBusinessDays > 0 ? fullBusinessDays : uniqueDays.size

  const ordersCount = uniqueOrders.size
  const avgTicket = ordersCount > 0 ? totalSales / ordersCount : 0
  const dailyAverage = divisorDays > 0 ? totalSales / divisorDays : 0
  const sharePercent =
    denominatorForShare !== undefined && Math.abs(denominatorForShare) > 0.001
      ? (totalSales / denominatorForShare) * 100
      : denominatorForShare === undefined
        ? 100
        : 0

  const actualDates = Array.from(uniqueDays).sort()

  return {
    label,
    startDate: startDate ?? (actualDates[0] ?? null),
    endDate: endDate ?? (actualDates[actualDates.length - 1] ?? null),
    fullBusinessDays,
    hasPartialDay,
    totalSales: round2(totalSales),
    positiveSales: round2(positiveSales),
    returnsTotal: round2(returnsTotal),
    returnsCount: uniqueReturnOrders.size,
    ordersCount,
    avgTicket: round2(avgTicket),
    dailyAverage: round2(dailyAverage),
    sharePercent: round2(sharePercent),
  }
}

export function computeBranchTriplet(
  sales: SalesRecord[],
  label: string,
  startDate: string | null,
  endDate: string | null,
): { branch1: PeriodMetrics; branch2: PeriodMetrics; total: PeriodMetrics } {
  const filtered = filterSalesByRange(sales, startDate, endDate, 'all')
  const totalRaw = computePeriodMetrics(filtered, label, startDate, endDate)
  const b1Records = filtered.filter((r) => r.branchId === 'branch1')
  const b2Records = filtered.filter((r) => r.branchId === 'branch2')

  return {
    branch1: computePeriodMetrics(b1Records, label, startDate, endDate, totalRaw.totalSales),
    branch2: computePeriodMetrics(b2Records, label, startDate, endDate, totalRaw.totalSales),
    total: { ...totalRaw, sharePercent: 100 },
  }
}

export function computeDailySeries(
  sales: SalesRecord[],
  startDate: string | null,
  endDate: string | null,
  maxDays = 30,
): DailyBranchPoint[] {
  const currentBiz = getCurrentBusinessDate()
  const filtered = filterSalesByRange(sales, startDate, endDate, 'all')
  const map = new Map<
    string,
    {
      b1Sales: number
      b1Returns: number
      b1Orders: Set<string>
      b2Sales: number
      b2Returns: number
      b2Orders: Set<string>
    }
  >()

  for (const r of filtered) {
    let bucket = map.get(r.businessDate)
    if (!bucket) {
      bucket = {
        b1Sales: 0,
        b1Returns: 0,
        b1Orders: new Set(),
        b2Sales: 0,
        b2Returns: 0,
        b2Orders: new Set(),
      }
      map.set(r.businessDate, bucket)
    }
    if (r.branchId === 'branch1') {
      bucket.b1Sales += r.totalInclVat
      if (r.totalInclVat < 0) bucket.b1Returns += r.totalInclVat
      bucket.b1Orders.add(r.orderId)
    } else {
      bucket.b2Sales += r.totalInclVat
      if (r.totalInclVat < 0) bucket.b2Returns += r.totalInclVat
      bucket.b2Orders.add(r.orderId)
    }
  }

  let keys = Array.from(map.keys()).sort()
  if (maxDays > 0 && keys.length > maxDays) {
    keys = keys.slice(keys.length - maxDays)
  }

  return keys.map((k) => {
    const b = map.get(k)!
    const b1 = round2(b.b1Sales)
    const b2 = round2(b.b2Sales)
    return {
      businessDate: k,
      branch1Sales: b1,
      branch1Orders: b.b1Orders.size,
      branch1Returns: round2(b.b1Returns),
      branch2Sales: b2,
      branch2Orders: b.b2Orders.size,
      branch2Returns: round2(b.b2Returns),
      totalSales: round2(b1 + b2),
      totalOrders: b.b1Orders.size + b.b2Orders.size,
      isPartial: k >= currentBiz,
    }
  })
}

export function findSeriesExtrema(
  series: DailyBranchPoint[],
  field: 'totalSales' | 'branch1Sales' | 'branch2Sales',
): { highest: DailyBranchPoint | null; lowest: DailyBranchPoint | null } {
  // Exclude partial ongoing day and zero-sales days for branch-specific lowest check
  const completed = series.filter((p) => !p.isPartial && (field === 'totalSales' || p[field] !== 0))
  const pool = completed.length > 0 ? completed : series
  if (pool.length === 0) return { highest: null, lowest: null }

  let highest = pool[0]
  let lowest = pool[0]
  for (const p of pool) {
    if (p[field] > highest[field]) highest = p
    if (p[field] < lowest[field]) lowest = p
  }
  return { highest, lowest }
}

// ============================================================
// Pharmacists Analytics
// ============================================================

export function computePharmacistStats(
  sales: SalesRecord[],
  startDate: string | null,
  endDate: string | null,
  branchFilter: BranchId | 'all',
): PharmacistStats[] {
  const filtered = filterSalesByRange(sales, startDate, endDate, branchFilter)
  const map = new Map<
    string,
    {
      pharmacist: string
      branchTotals: Record<BranchId, number>
      totalSales: number
      returnsTotal: number
      returnOrders: Set<string>
      orders: Set<string>
      workedDays: Set<string>
      branches: Set<BranchId>
    }
  >()

  let grandTotal = 0

  for (const r of filtered) {
    grandTotal += r.totalInclVat
    const name = r.pharmacist || 'غير محدد'
    let entry = map.get(name)
    if (!entry) {
      entry = {
        pharmacist: name,
        branchTotals: { branch1: 0, branch2: 0 },
        totalSales: 0,
        returnsTotal: 0,
        returnOrders: new Set(),
        orders: new Set(),
        workedDays: new Set(),
        branches: new Set(),
      }
      map.set(name, entry)
    }
    entry.totalSales += r.totalInclVat
    entry.branchTotals[r.branchId] += r.totalInclVat
    if (r.totalInclVat < 0) {
      entry.returnsTotal += r.totalInclVat
      entry.returnOrders.add(`${r.branchId}|${r.orderId}`)
    }
    entry.orders.add(`${r.branchId}|${r.orderId}`)
    entry.workedDays.add(r.businessDate)
    entry.branches.add(r.branchId)
  }

  const list: PharmacistStats[] = Array.from(map.values()).map((e) => {
    const branches = Array.from(e.branches).sort()
    const primaryBranch: BranchId =
      e.branchTotals.branch1 >= e.branchTotals.branch2 ? 'branch1' : 'branch2'
    const ordersCount = e.orders.size
    const workedDays = e.workedDays.size
    const avgTicket = ordersCount > 0 ? e.totalSales / ordersCount : 0
    const dailyAverage = workedDays > 0 ? e.totalSales / workedDays : 0
    const sharePercent = Math.abs(grandTotal) > 0.001 ? (e.totalSales / grandTotal) * 100 : 0

    // Detect if pharmacist worked outside their usual branch (shift swap)
    const workedOutsideUsual =
      (BRANCH_META.branch1.usualPharmacists.includes(e.pharmacist) && e.branches.has('branch2')) ||
      (BRANCH_META.branch2.usualPharmacists.includes(e.pharmacist) && e.branches.has('branch1'))

    return {
      pharmacist: e.pharmacist,
      branches,
      primaryBranch,
      totalSales: round2(e.totalSales),
      returnsTotal: round2(e.returnsTotal),
      returnsCount: e.returnOrders.size,
      ordersCount,
      avgTicket: round2(avgTicket),
      workedDays,
      dailyAverage: round2(dailyAverage),
      sharePercent: round2(sharePercent),
      isCrossBranch: branches.length > 1,
      hasUnusualShift: workedOutsideUsual,
    }
  })

  return list.sort((a, b) => b.totalSales - a.totalSales)
}

// ============================================================
// Inventory Analytics
// ============================================================

export function getExpiryStatus(daysToExpiry: number): ExpiryStatus {
  if (daysToExpiry < 0) return 'expired'
  if (daysToExpiry <= 30) return 'critical30'
  if (daysToExpiry <= 90) return 'soon90'
  if (daysToExpiry <= 180) return 'watch180'
  return 'safe'
}

export function computeInventoryAnalytics(
  inventory: InventoryItem[],
  sales: SalesRecord[],
  baselineDays = 30,
  stagnantThresholdDays = 60,
): {
  branches: Record<BranchId, BranchInventorySummary>
  totalCostValue: number
  totalUnits: number
  totalItemCount: number
  totalAvgDailySales: number
  totalDaysCoverage: number | null
  categoriesAll: CategoryBreakdown[]
  categoriesByBranch: Record<BranchId, CategoryBreakdown[]>
  expiryAlerts: ExpiryAlertItem[]
  stagnantAlerts: StagnantAlertItem[]
  hasExpiryData: boolean
  hasStagnantSource: boolean
} {
  const today = getCurrentBusinessDate()
  const bounds = getDataBounds(sales)
  const endRef = bounds.lastFullBusinessDate
  const startRef = endRef && baselineDays > 0 ? addDaysToKey(endRef, -(baselineDays - 1)) : null

  const triplet = computeBranchTriplet(sales, `آخر ${baselineDays} يوم عمل`, startRef, endRef)

  const hasExpiryData = inventory.some((i) => Boolean(i.expiryDate))
  const hasInventoryLastSale = inventory.some((i) => Boolean(i.lastSaleDate))
  const hasSalesItemNames = sales.some((s) => Boolean(s.itemName))

  // Build map of latest sale date per (branch|itemName) from sales history
  const lastSaleFromSales = new Map<string, string>()
  if (hasSalesItemNames) {
    for (const s of sales) {
      if (!s.itemName || s.totalInclVat < 0) continue
      const key = `${s.branchId}|${s.itemName.trim().toLowerCase()}`
      const prev = lastSaleFromSales.get(key)
      if (!prev || s.businessDate > prev) {
        lastSaleFromSales.set(key, s.businessDate)
      }
    }
  }

  const expiryAlerts: ExpiryAlertItem[] = []
  const stagnantAlerts: StagnantAlertItem[] = []

  const branchBuckets: Record<
    BranchId,
    {
      cost: number
      units: number
      items: number
      expired: number
      nearExpiry: number
      stagnant: number
      cats: Map<string, { raw: string; units: number; cost: number; count: number }>
    }
  > = {
    branch1: { cost: 0, units: 0, items: 0, expired: 0, nearExpiry: 0, stagnant: 0, cats: new Map() },
    branch2: { cost: 0, units: 0, items: 0, expired: 0, nearExpiry: 0, stagnant: 0, cats: new Map() },
  }

  const allCats = new Map<string, { raw: string; units: number; cost: number; count: number }>()

  for (const item of inventory) {
    const b = branchBuckets[item.branchId]
    b.cost += item.costValue
    b.units += item.qtyOnHand
    b.items += 1

    const catKey = item.categoryKey || 'UNCATEGORIZED'
    const bc = b.cats.get(catKey) ?? { raw: item.categoryRaw, units: 0, cost: 0, count: 0 }
    bc.units += item.qtyOnHand
    bc.cost += item.costValue
    bc.count += 1
    b.cats.set(catKey, bc)

    const ac = allCats.get(catKey) ?? { raw: item.categoryRaw, units: 0, cost: 0, count: 0 }
    ac.units += item.qtyOnHand
    ac.cost += item.costValue
    ac.count += 1
    allCats.set(catKey, ac)

    // Expiry check
    if (item.expiryDate && item.qtyOnHand > 0) {
      const daysLeft = diffDaysKeys(item.expiryDate, today)
      const status = getExpiryStatus(daysLeft)
      if (status === 'expired') b.expired += 1
      if (status === 'critical30' || status === 'soon90') b.nearExpiry += 1
      if (status !== 'safe' && status !== 'unknown') {
        expiryAlerts.push({ item, daysToExpiry: daysLeft, status })
      }
    }

    // Stagnant item check (only items currently in stock)
    if (item.qtyOnHand > 0) {
      if (item.lastSaleDate) {
        const since = diffDaysKeys(today, item.lastSaleDate)
        if (since >= stagnantThresholdDays) {
          b.stagnant += 1
          stagnantAlerts.push({ item, daysSinceLastSale: since, source: 'inventory_date' })
        }
      } else if (hasSalesItemNames && bounds.minDate) {
        const spanDays = diffDaysKeys(today, bounds.minDate)
        const key = `${item.branchId}|${item.itemName.trim().toLowerCase()}`
        const lastSold = lastSaleFromSales.get(key)
        if (lastSold) {
          const since = diffDaysKeys(today, lastSold)
          if (since >= stagnantThresholdDays) {
            b.stagnant += 1
            stagnantAlerts.push({ item, daysSinceLastSale: since, source: 'sales_history' })
          }
        } else if (spanDays >= stagnantThresholdDays) {
          b.stagnant += 1
          stagnantAlerts.push({ item, daysSinceLastSale: null, source: 'sales_history' })
        }
      }
    }
  }

  const totalCostValue = round2(branchBuckets.branch1.cost + branchBuckets.branch2.cost)
  const totalUnits = round2(branchBuckets.branch1.units + branchBuckets.branch2.units)
  const totalItemCount = branchBuckets.branch1.items + branchBuckets.branch2.items

  const buildBranchSummary = (branchId: BranchId, metrics: PeriodMetrics): BranchInventorySummary => {
    const b = branchBuckets[branchId]
    const costValue = round2(b.cost)
    const avgDaily = metrics.dailyAverage
    return {
      branchId,
      costValue,
      units: round2(b.units),
      itemCount: b.items,
      avgDailySales: avgDaily,
      salesBaselineDays: metrics.fullBusinessDays,
      daysCoverage: avgDaily > 0 ? round2(costValue / avgDaily) : null,
      expiredCount: b.expired,
      nearExpiryCount: b.nearExpiry,
      stagnantCount: b.stagnant,
    }
  }

  const mapCategories = (
    source: Map<string, { raw: string; units: number; cost: number; count: number }>,
    denom: number,
  ): CategoryBreakdown[] =>
    Array.from(source.entries())
      .map(([key, v]) => {
        const meta = getCategoryMeta(key, v.raw)
        return {
          categoryKey: key,
          arabicName: meta.arabic,
          originalName: meta.original,
          units: round2(v.units),
          costValue: round2(v.cost),
          itemCount: v.count,
          sharePercent: denom > 0 ? round2((v.cost / denom) * 100) : 0,
        }
      })
      .sort((a, b) => b.costValue - a.costValue)

  const b1Summary = buildBranchSummary('branch1', triplet.branch1)
  const b2Summary = buildBranchSummary('branch2', triplet.branch2)
  const totalAvgDailySales = triplet.total.dailyAverage
  const totalDaysCoverage = totalAvgDailySales > 0 ? round2(totalCostValue / totalAvgDailySales) : null

  return {
    branches: { branch1: b1Summary, branch2: b2Summary },
    totalCostValue,
    totalUnits,
    totalItemCount,
    totalAvgDailySales,
    totalDaysCoverage,
    categoriesAll: mapCategories(allCats, totalCostValue),
    categoriesByBranch: {
      branch1: mapCategories(branchBuckets.branch1.cats, b1Summary.costValue),
      branch2: mapCategories(branchBuckets.branch2.cats, b2Summary.costValue),
    },
    expiryAlerts: expiryAlerts.sort((a, b) => a.daysToExpiry - b.daysToExpiry),
    stagnantAlerts: stagnantAlerts.sort(
      (a, b) => (b.daysSinceLastSale ?? 9999) - (a.daysSinceLastSale ?? 9999),
    ),
    hasExpiryData,
    hasStagnantSource: hasInventoryLastSale || hasSalesItemNames,
  }
}

// ============================================================
// WhatsApp Plain-Text Summary (STRICTLY NO ASTERISKS / MARKDOWN)
// ============================================================

export function generateWhatsAppSummary(
  sales: SalesRecord[],
  periodStart: string | null,
  periodEnd: string | null,
  periodTitle: string,
  isDemo: boolean,
): string {
  const bounds = getDataBounds(sales)
  const period = computeBranchTriplet(sales, periodTitle, periodStart, periodEnd)

  // MTD anchored to the selected period end date (or latest available business date)
  const mtdAnchor = periodEnd ?? bounds.lastFullBusinessDate ?? bounds.currentBusinessDate
  const mtdStart = `${mtdAnchor.slice(0, 7)}-01`
  const mtd = computeBranchTriplet(sales, 'من بداية الشهر', mtdStart, mtdAnchor)

  const lines: string[] = []
  lines.push('تقرير مبيعات صيدلية أصول الدواء')
  if (isDemo) {
    lines.push('تنبيه: هذه الأرقام تجريبية للعرض فقط')
  }
  lines.push(`الفترة المختارة: ${formatRangeAr(period.total.startDate, period.total.endDate)} (${period.total.fullBusinessDays} يوم عمل كامل)`)
  lines.push('المبالغ بالريال السعودي وشاملة الضريبة')
  lines.push('')
  lines.push('ملخص الفترة المختارة:')
  lines.push(`الفرع الأول: ${formatMoney(period.branch1.totalSales)} ر.س (${formatInt(period.branch1.ordersCount)} طلب)`)
  lines.push(`الفرع الثاني: ${formatMoney(period.branch2.totalSales)} ر.س (${formatInt(period.branch2.ordersCount)} طلب)`)
  lines.push(`إجمالي الفرعين: ${formatMoney(period.total.totalSales)} ر.س (${formatInt(period.total.ordersCount)} طلب)`)
  lines.push('')
  lines.push(`إجمالي الشهر حتى ${formatDateAr(mtdAnchor)} (${mtd.total.fullBusinessDays} يوم عمل كامل):`)
  lines.push(`الفرع الأول: ${formatMoney(mtd.branch1.totalSales)} ر.س (${formatInt(mtd.branch1.ordersCount)} طلب)`)
  lines.push(`الفرع الثاني: ${formatMoney(mtd.branch2.totalSales)} ر.س (${formatInt(mtd.branch2.ordersCount)} طلب)`)
  lines.push(`إجمالي الفرعين من بداية الشهر: ${formatMoney(mtd.total.totalSales)} ر.س (${formatInt(mtd.total.ordersCount)} طلب)`)

  return lines.join('\n')
}

// ============================================================
// Multi-Sheet Excel Report Exporter
// ============================================================

export function exportReportExcel(
  sales: SalesRecord[],
  inventory: InventoryItem[],
  startDate: string | null,
  endDate: string | null,
  reportLabel: string,
): void {
  const wb = XLSX.utils.book_new()
  wb.Workbook = { Views: [{ RTL: true }] }

  const triplet = computeBranchTriplet(sales, reportLabel, startDate, endDate)
  const summaryRows = [
    {
      النطاق: 'الفرع الأول',
      الفترة: formatRangeAr(triplet.branch1.startDate, triplet.branch1.endDate),
      'أيام العمل الكاملة': triplet.branch1.fullBusinessDays,
      'صافي المبيعات (ر.س)': triplet.branch1.totalSales,
      'عدد الطلبات': triplet.branch1.ordersCount,
      'متوسط الفاتورة (ر.س)': triplet.branch1.avgTicket,
      'متوسط اليوم (ر.س)': triplet.branch1.dailyAverage,
      'الحصة (%)': triplet.branch1.sharePercent,
      'قيمة المرتجعات (ر.س)': triplet.branch1.returnsTotal,
      'عدد المرتجعات': triplet.branch1.returnsCount,
    },
    {
      النطاق: 'الفرع الثاني',
      الفترة: formatRangeAr(triplet.branch2.startDate, triplet.branch2.endDate),
      'أيام العمل الكاملة': triplet.branch2.fullBusinessDays,
      'صافي المبيعات (ر.س)': triplet.branch2.totalSales,
      'عدد الطلبات': triplet.branch2.ordersCount,
      'متوسط الفاتورة (ر.س)': triplet.branch2.avgTicket,
      'متوسط اليوم (ر.س)': triplet.branch2.dailyAverage,
      'الحصة (%)': triplet.branch2.sharePercent,
      'قيمة المرتجعات (ر.س)': triplet.branch2.returnsTotal,
      'عدد المرتجعات': triplet.branch2.returnsCount,
    },
    {
      النطاق: 'إجمالي الفرعين',
      الفترة: formatRangeAr(triplet.total.startDate, triplet.total.endDate),
      'أيام العمل الكاملة': triplet.total.fullBusinessDays,
      'صافي المبيعات (ر.س)': triplet.total.totalSales,
      'عدد الطلبات': triplet.total.ordersCount,
      'متوسط الفاتورة (ر.س)': triplet.total.avgTicket,
      'متوسط اليوم (ر.س)': triplet.total.dailyAverage,
      'الحصة (%)': 100,
      'قيمة المرتجعات (ر.س)': triplet.total.returnsTotal,
      'عدد المرتجعات': triplet.total.returnsCount,
    },
  ]
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows)
  wsSummary['!cols'] = Array(10).fill({ wch: 20 })
  XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص الفترة')

  const daily = computeDailySeries(sales, startDate, endDate, 0)
  const dailyRows = daily.map((d) => ({
    'يوم العمل': d.businessDate,
    'مبيعات الفرع الأول (ر.س)': d.branch1Sales,
    'طلبات الفرع الأول': d.branch1Orders,
    'مبيعات الفرع الثاني (ر.س)': d.branch2Sales,
    'طلبات الفرع الثاني': d.branch2Orders,
    'إجمالي الفرعين (ر.س)': d.totalSales,
    'إجمالي الطلبات': d.totalOrders,
  }))
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows)
  wsDaily['!cols'] = Array(7).fill({ wch: 20 })
  XLSX.utils.book_append_sheet(wb, wsDaily, 'المبيعات اليومية')

  const pharmacists = computePharmacistStats(sales, startDate, endDate, 'all')
  const pharmaRows = pharmacists.map((p) => ({
    الصيدلي: p.pharmacist,
    الفروع: p.branches.map((b) => BRANCH_META[b].name).join('، '),
    'صافي المبيعات (ر.س)': p.totalSales,
    'عدد الطلبات': p.ordersCount,
    'متوسط الفاتورة (ر.س)': p.avgTicket,
    'أيام العمل': p.workedDays,
    'متوسط اليوم (ر.س)': p.dailyAverage,
    'الحصة (%)': p.sharePercent,
    'المرتجعات (ر.س)': p.returnsTotal,
  }))
  const wsPharma = XLSX.utils.json_to_sheet(pharmaRows)
  wsPharma['!cols'] = Array(9).fill({ wch: 19 })
  XLSX.utils.book_append_sheet(wb, wsPharma, 'الصيادلة')

  if (inventory.length > 0) {
    const invRows = inventory.map((i) => {
      const cat = getCategoryMeta(i.categoryKey, i.categoryRaw)
      return {
        الفرع: BRANCH_META[i.branchId].name,
        الصنف: i.itemName,
        الكود: i.sku ?? '',
        'الفئة بالعربية': cat.arabic,
        'الفئة الأصلية': cat.original,
        'الكمية في اليد': i.qtyOnHand,
        'قيمة التكلفة (ر.س)': i.costValue,
        'تاريخ الانتهاء': i.expiryDate ?? '',
        'آخر بيع': i.lastSaleDate ?? '',
      }
    })
    const wsInv = XLSX.utils.json_to_sheet(invRows)
    wsInv['!cols'] = Array(9).fill({ wch: 20 })
    XLSX.utils.book_append_sheet(wb, wsInv, 'المخزون')
  }

  const fileTag = `${startDate ?? 'all'}_${endDate ?? 'all'}`
  XLSX.writeFile(wb, `تقرير_أصول_الدواء_${fileTag}.xlsx`)
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
