import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import {
  computeBranchTriplet,
  computePharmacistStats,
  exportReportExcel,
  generateWhatsAppSummary,
  getDataBounds,
} from '../analytics'
import {
  APP_NAME,
  BRANCH_META,
  CURRENCY_LABEL,
  PHARMACY_LOCATION,
  addDaysToKey,
  formatDateAr,
  formatInt,
  formatMoney,
  formatPct,
  formatRangeAr,
} from '../constants'
import type { InventoryItem, SalesRecord } from '../types'

type ReportPreset = 'lastDay' | '7d' | 'mtd' | '30d' | 'custom'

export function ReportsScreen({
  sales,
  inventory,
  isDemo,
  onNotify,
}: {
  sales: SalesRecord[]
  inventory: InventoryItem[]
  isDemo: boolean
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void
}) {
  const bounds = useMemo(() => getDataBounds(sales), [sales])
  const [preset, setPreset] = useState<ReportPreset>('lastDay')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (bounds.lastFullBusinessDate && !customStart && !customEnd) {
      setCustomStart(addDaysToKey(bounds.lastFullBusinessDate, -6))
      setCustomEnd(bounds.lastFullBusinessDate)
    }
  }, [bounds.lastFullBusinessDate, customStart, customEnd])

  const { startDate, endDate, title } = useMemo(() => {
    const anchor = bounds.lastFullBusinessDate ?? bounds.maxDate
    if (!anchor) return { startDate: null, endDate: null, title: 'بدون بيانات' }
    if (preset === 'lastDay') return { startDate: anchor, endDate: anchor, title: 'آخر يوم عمل كامل' }
    if (preset === '7d') return { startDate: addDaysToKey(anchor, -6), endDate: anchor, title: 'آخر 7 أيام عمل' }
    if (preset === 'mtd') return { startDate: `${anchor.slice(0, 7)}-01`, endDate: anchor, title: 'الشهر حتى اليوم' }
    if (preset === '30d') return { startDate: addDaysToKey(anchor, -29), endDate: anchor, title: 'آخر 30 يوم عمل' }
    return { startDate: customStart || null, endDate: customEnd || null, title: 'فترة مخصصة' }
  }, [preset, bounds, customStart, customEnd])

  const triplet = useMemo(
    () => computeBranchTriplet(sales, title, startDate, endDate),
    [sales, title, startDate, endDate],
  )

  const mtdAnchor = endDate ?? bounds.lastFullBusinessDate ?? bounds.currentBusinessDate
  const mtdStart = `${mtdAnchor.slice(0, 7)}-01`
  const mtdTriplet = useMemo(
    () => computeBranchTriplet(sales, 'من بداية الشهر', mtdStart, mtdAnchor),
    [sales, mtdStart, mtdAnchor],
  )

  const pharmacists = useMemo(
    () => computePharmacistStats(sales, startDate, endDate, 'all'),
    [sales, startDate, endDate],
  )

  const whatsAppText = useMemo(
    () => generateWhatsAppSummary(sales, startDate, endDate, title, isDemo),
    [sales, startDate, endDate, title, isDemo],
  )

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsAppText)
      setCopied(true)
      onNotify('تم نسخ ملخص واتساب النصي بنجاح', 'success')
      setTimeout(() => setCopied(false), 2400)
    } catch {
      // Fallback for older browsers / restricted iframes
      const ta = document.createElement('textarea')
      ta.value = whatsAppText
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        setCopied(true)
        onNotify('تم نسخ ملخص واتساب النصي بنجاح', 'success')
        setTimeout(() => setCopied(false), 2400)
      } catch {
        onNotify('تعذّر النسخ التلقائي — حدد النص وانسخه يدويًا', 'error')
      }
      document.body.removeChild(ta)
    }
  }

  const handleExportExcel = () => {
    if (sales.length === 0) {
      onNotify('لا توجد بيانات مبيعات لتصديرها', 'error')
      return
    }
    exportReportExcel(sales, inventory, startDate, endDate, title)
    onNotify('تم تحميل ملف التقرير بصيغة Excel', 'success')
  }

  const handlePrintPdf = () => {
    onNotify('في نافذة الطباعة اختر «حفظ بتنسيق PDF» للحصول على ملف عربي واضح', 'info')
    setTimeout(() => window.print(), 250)
  }

  return (
    <div className="screen-enter">
      {/* Dedicated Print-Only Header for crisp Arabic RTL PDF export */}
      <div className="print-only print-report-header">
        <div>
          <h1>{APP_NAME}</h1>
          <p>{PHARMACY_LOCATION}</p>
          {isDemo && (
            <p style={{ color: '#A6620C', fontWeight: 700, marginTop: 4 }}>
              تنبيه: يحتوي هذا التقرير على بيانات تجريبية للعرض فقط
            </p>
          )}
        </div>
        <div style={{ textAlign: 'left', fontSize: 11 }}>
          <div><strong>الفترة:</strong> {formatRangeAr(startDate, endDate)}</div>
          <div><strong>أيام العمل الكاملة:</strong> {formatInt(triplet.total.fullBusinessDays)}</div>
          <div><strong>تاريخ الطباعة:</strong> {formatDateAr(bounds.currentBusinessDate)}</div>
        </div>
      </div>

      <div className="page-header no-print">
        <div>
          <h1 className="page-title">التقارير والتصدير</h1>
          <p className="page-subtitle">
            ملخص واتساب نصي عربي صافي بدون نجوم أو تنسيق، وتصدير Excel و PDF للفترة المختارة
          </p>
        </div>
        <div className="flex-row">
          <button type="button" className="btn btn-soft" onClick={handleExportExcel}>
            <FileSpreadsheet size={16} />
            تصدير Excel
          </button>
          <button type="button" className="btn btn-primary" onClick={handlePrintPdf}>
            <Printer size={16} />
            تصدير PDF
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="filter-bar no-print">
        <div className="field">
          <span className="field-label">فترة التقرير</span>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${preset === 'lastDay' ? 'active' : ''}`}
              onClick={() => setPreset('lastDay')}
            >
              آخر يوم عمل كامل
            </button>
            <button
              type="button"
              className={`segmented-btn ${preset === '7d' ? 'active' : ''}`}
              onClick={() => setPreset('7d')}
            >
              آخر 7 أيام
            </button>
            <button
              type="button"
              className={`segmented-btn ${preset === 'mtd' ? 'active' : ''}`}
              onClick={() => setPreset('mtd')}
            >
              الشهر حتى اليوم
            </button>
            <button
              type="button"
              className={`segmented-btn ${preset === '30d' ? 'active' : ''}`}
              onClick={() => setPreset('30d')}
            >
              آخر 30 يوم
            </button>
            <button
              type="button"
              className={`segmented-btn ${preset === 'custom' ? 'active' : ''}`}
              onClick={() => setPreset('custom')}
            >
              مخصصة
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="filter-group">
            <div className="field">
              <label className="field-label">من</label>
              <input type="date" className="input" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label">إلى</label>
              <input type="date" className="input" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
            </div>
          </div>
        )}
      </div>

      {/* WhatsApp Plain-Text Summary */}
      <div className="card no-print">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <FileText size={18} style={{ color: 'var(--brand)' }} />
              ملخص واتساب النصي الجاهز للإرسال
            </h2>
            <p className="card-subtitle">
              نص عربي عادي تمامًا بدون نجوم (*) أو علامات تنسيق — مرتب بالإجماليات المختصرة ثم إجمالي الشهر
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleCopyWhatsApp}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'تم النسخ!' : 'نسخ ملخص واتساب'}
          </button>
        </div>

        <textarea
          className="whatsapp-box"
          readOnly
          value={whatsAppText}
          aria-label="نص ملخص واتساب"
        />
      </div>

      {/* Printable Financial Summary Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">ملخص الفترة المختارة</h2>
            <p className="card-subtitle">
              {formatRangeAr(triplet.total.startDate, triplet.total.endDate)} · {formatInt(triplet.total.fullBusinessDays)} يوم عمل كامل
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>الفرع</th>
                <th className="cell-num">صافي المبيعات ({CURRENCY_LABEL})</th>
                <th className="cell-num">الطلبات</th>
                <th className="cell-num">متوسط الفاتورة</th>
                <th className="cell-num">متوسط اليوم</th>
                <th className="cell-num">الحصة</th>
                <th className="cell-num">المرتجعات</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>الفرع الأول</strong></td>
                <td className="cell-num num">{formatMoney(triplet.branch1.totalSales)}</td>
                <td className="cell-num num">{formatInt(triplet.branch1.ordersCount)}</td>
                <td className="cell-num num">{formatMoney(triplet.branch1.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(triplet.branch1.dailyAverage)}</td>
                <td className="cell-num num">{formatPct(triplet.branch1.sharePercent)}</td>
                <td className="cell-num num text-negative">{formatMoney(triplet.branch1.returnsTotal)}</td>
              </tr>
              <tr>
                <td><strong>الفرع الثاني</strong></td>
                <td className="cell-num num">{formatMoney(triplet.branch2.totalSales)}</td>
                <td className="cell-num num">{formatInt(triplet.branch2.ordersCount)}</td>
                <td className="cell-num num">{formatMoney(triplet.branch2.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(triplet.branch2.dailyAverage)}</td>
                <td className="cell-num num">{formatPct(triplet.branch2.sharePercent)}</td>
                <td className="cell-num num text-negative">{formatMoney(triplet.branch2.returnsTotal)}</td>
              </tr>
              <tr className="total-row">
                <td>إجمالي الفرعين</td>
                <td className="cell-num num">{formatMoney(triplet.total.totalSales)}</td>
                <td className="cell-num num">{formatInt(triplet.total.ordersCount)}</td>
                <td className="cell-num num">{formatMoney(triplet.total.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(triplet.total.dailyAverage)}</td>
                <td className="cell-num num">100.00%</td>
                <td className="cell-num num text-negative">{formatMoney(triplet.total.returnsTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* MTD Summary Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">إجمالي الشهر حتى {formatDateAr(mtdAnchor)}</h2>
            <p className="card-subtitle">
              {formatInt(mtdTriplet.total.fullBusinessDays)} يوم عمل كامل · شامل الضريبة
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>الفرع</th>
                <th className="cell-num">صافي المبيعات ({CURRENCY_LABEL})</th>
                <th className="cell-num">الطلبات</th>
                <th className="cell-num">متوسط الفاتورة</th>
                <th className="cell-num">متوسط اليوم</th>
                <th className="cell-num">الحصة</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>الفرع الأول</strong></td>
                <td className="cell-num num">{formatMoney(mtdTriplet.branch1.totalSales)}</td>
                <td className="cell-num num">{formatInt(mtdTriplet.branch1.ordersCount)}</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.branch1.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.branch1.dailyAverage)}</td>
                <td className="cell-num num">{formatPct(mtdTriplet.branch1.sharePercent)}</td>
              </tr>
              <tr>
                <td><strong>الفرع الثاني</strong></td>
                <td className="cell-num num">{formatMoney(mtdTriplet.branch2.totalSales)}</td>
                <td className="cell-num num">{formatInt(mtdTriplet.branch2.ordersCount)}</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.branch2.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.branch2.dailyAverage)}</td>
                <td className="cell-num num">{formatPct(mtdTriplet.branch2.sharePercent)}</td>
              </tr>
              <tr className="total-row">
                <td>إجمالي الفرعين</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.total.totalSales)}</td>
                <td className="cell-num num">{formatInt(mtdTriplet.total.ordersCount)}</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.total.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(mtdTriplet.total.dailyAverage)}</td>
                <td className="cell-num num">100.00%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Pharmacists Printable Table */}
      {pharmacists.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">أداء الصيادلة خلال الفترة</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>الصيدلي</th>
                  <th>الفروع</th>
                  <th className="cell-num">المبيعات ({CURRENCY_LABEL})</th>
                  <th className="cell-num">الطلبات</th>
                  <th className="cell-num">متوسط الفاتورة</th>
                  <th className="cell-num">متوسط اليوم</th>
                </tr>
              </thead>
              <tbody>
                {pharmacists.map((p) => (
                  <tr key={p.pharmacist}>
                    <td><strong>{p.pharmacist}</strong></td>
                    <td>{p.branches.map((b) => BRANCH_META[b].name).join('، ')}</td>
                    <td className="cell-num num">{formatMoney(p.totalSales)}</td>
                    <td className="cell-num num">{formatInt(p.ordersCount)}</td>
                    <td className="cell-num num">{formatMoney(p.avgTicket)}</td>
                    <td className="cell-num num">{formatMoney(p.dailyAverage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
