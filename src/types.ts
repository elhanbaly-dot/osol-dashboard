export type BranchId = 'branch1' | 'branch2'

export type ScreenId = 'home' | 'pharmacists' | 'comparisons' | 'inventory' | 'reports' | 'profitability'

export type ThemeMode = 'light' | 'dark'

export type UploadKind = 'sales' | 'inventory'

export interface SalesRecord {
  id: string
  branchId: BranchId
  branchRaw: string
  orderId: string
  /** ISO timestamp string (local wall-clock YYYY-MM-DDTHH:mm:ss) */
  timestamp: string
  /** Computed business day YYYY-MM-DD (00:00–02:59 belongs to previous day) */
  businessDate: string
  pharmacist: string
  /** Net total incl. VAT (negative values = returns) */
  totalInclVat: number
  isReturn: boolean
  itemName?: string
  categoryRaw?: string
  categoryKey?: string
  qty?: number
  sourceFile?: string
}

export interface InventoryItem {
  id: string
  branchId: BranchId
  branchRaw: string
  itemName: string
  sku?: string
  categoryRaw: string
  categoryKey: string
  qtyOnHand: number
  /** Total cost value in SAR for qtyOnHand */
  costValue: number
  unitCost: number
  /** Optional YYYY-MM-DD */
  expiryDate?: string
  /** Optional YYYY-MM-DD */
  lastSaleDate?: string
  sourceFile?: string
}

export interface DatasetMeta {
  isDemo: boolean
  salesSourceFiles: string[]
  inventorySourceFiles: string[]
  salesUpdatedAt: string | null
  inventoryUpdatedAt: string | null
  hasExpiryDates: boolean
  hasInventoryLastSaleDate: boolean
  hasSalesItemNames: boolean
  salesRowCount: number
  inventoryRowCount: number
}

export interface SalesColumnMapping {
  datetime: string
  dateOnly: string
  timeOnly: string
  branch: string
  pharmacist: string
  orderId: string
  totalInclVat: string
  itemName: string
  category: string
  qty: string
  statusOrType: string
}

export interface InventoryColumnMapping {
  branch: string
  itemName: string
  sku: string
  category: string
  qtyOnHand: string
  costValue: string
  costMode: 'total' | 'unit'
  expiryDate: string
  lastSaleDate: string
}

export interface SavedMappingPreset {
  kind: UploadKind
  signature: string
  headers: string[]
  mapping: SalesColumnMapping | InventoryColumnMapping
  branchAliases: Record<string, BranchId>
  savedAt: string
}

export interface PeriodMetrics {
  label: string
  startDate: string | null
  endDate: string | null
  /** Number of full business days in the period */
  fullBusinessDays: number
  /** Whether the period includes an ongoing partial business day */
  hasPartialDay: boolean
  totalSales: number
  positiveSales: number
  returnsTotal: number
  returnsCount: number
  /** Unique order numbers count (excluding exact duplicate line items) */
  ordersCount: number
  /** Average invoice value (net total / unique orders count) */
  avgTicket: number
  /** Average sales per full business day (or available days if 0 full days) */
  dailyAverage: number
  /** Share of total across both branches (0..100) */
  sharePercent: number
}

export interface DailyBranchPoint {
  businessDate: string
  branch1Sales: number
  branch1Orders: number
  branch1Returns: number
  branch2Sales: number
  branch2Orders: number
  branch2Returns: number
  totalSales: number
  totalOrders: number
  isPartial: boolean
}

export interface PharmacistStats {
  pharmacist: string
  branches: BranchId[]
  primaryBranch: BranchId
  totalSales: number
  returnsTotal: number
  returnsCount: number
  ordersCount: number
  avgTicket: number
  workedDays: number
  dailyAverage: number
  sharePercent: number
  isCrossBranch: boolean
  hasUnusualShift: boolean
}

export interface CategoryBreakdown {
  categoryKey: string
  arabicName: string
  originalName: string
  units: number
  costValue: number
  itemCount: number
  sharePercent: number
}

export interface BranchInventorySummary {
  branchId: BranchId
  costValue: number
  units: number
  itemCount: number
  avgDailySales: number
  salesBaselineDays: number
  daysCoverage: number | null
  expiredCount: number
  nearExpiryCount: number
  stagnantCount: number
}

export type ExpiryStatus = 'expired' | 'critical30' | 'soon90' | 'watch180' | 'safe' | 'unknown'

export interface ExpiryAlertItem {
  item: InventoryItem
  daysToExpiry: number
  status: ExpiryStatus
}

export interface StagnantAlertItem {
  item: InventoryItem
  daysSinceLastSale: number | null
  source: 'inventory_date' | 'sales_history'
}

export interface ImportSummary {
  kind: UploadKind
  fileName: string
  importedCount: number
  duplicatesRemoved: number
  skippedRows: number
  returnsCount: number
  dateRange: string | null
  mode: 'merge' | 'replace'
}

export interface ProfitabilityData {
  marginOnInclVat: number
  marginPreVat?: number
  methodNote?: string
  abcHistory?: {year:string;salesPreVat:number;profit:number;marginPreVat:number;orders:number}[]
  purchases?: {month:string;branchId?:BranchId|null;totalInclVat:number;count:number;source?:string}[]
  historicalSales?: {month:string;branchId:BranchId;totalInclVat:number;profit:number;orders:number;days:number;source:string}[]
}
