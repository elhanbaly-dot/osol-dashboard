import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Users } from 'lucide-react'
import { computePharmacistStats, getDataBounds } from '../analytics'
import { PharmacistsChart } from '../components/Charts'
import {
  BRANCH_META,
  CURRENCY_LABEL,
  addDaysToKey,
  formatInt,
  formatMoney,
  formatPct,
  formatRangeAr,
} from '../constants'
import type { BranchId, SalesRecord, ThemeMode } from '../types'

type PresetId = 'mtd' | '7d' | '30d' | 'all' | 'custom'

export function PharmacistsScreen({
  sales,
  theme,
}: {
  sales: SalesRecord[]
  theme: ThemeMode
}) {
  const bounds = useMemo(() => getDataBounds(sales), [sales])
  const [branchFilter, setBranchFilter] = useState<BranchId | 'all'>('all')
  const [preset, setPreset] = useState<PresetId>('mtd')
  const [customStart, setCustomStart] = useState<string>('')
  const [customEnd, setCustomEnd] = useState<string>('')

  useEffect(() => {
    if (bounds.minDate && bounds.maxDate && !customStart && !customEnd) {
      setCustomStart(bounds.minDate)
      setCustomEnd(bounds.lastFullBusinessDate ?? bounds.maxDate)
    }
  }, [bounds.minDate, bounds.maxDate, bounds.lastFullBusinessDate, customStart, customEnd])

  const { startDate, endDate } = useMemo(() => {
    const anchor = bounds.lastFullBusinessDate ?? bounds.maxDate
    if (!anchor) return { startDate: null, endDate: null }
    if (preset === 'mtd') return { startDate: `${anchor.slice(0, 7)}-01`, endDate: anchor }
    if (preset === '7d') return { startDate: addDaysToKey(anchor, -6), endDate: anchor }
    if (preset === '30d') return { startDate: addDaysToKey(anchor, -29), endDate: anchor }
    if (preset === 'custom') return { startDate: customStart || null, endDate: customEnd || null }
    return { startDate: bounds.minDate, endDate: bounds.maxDate }
  }, [preset, bounds, customStart, customEnd])

  const stats = useMemo(
    () => computePharmacistStats(sales, startDate, endDate, branchFilter),
    [sales, startDate, endDate, branchFilter],
  )

  const totalSales = useMemo(
    () => stats.reduce((acc, p) => acc + p.totalSales, 0),
    [stats],
  )
  const totalOrders = useMemo(
    () => stats.reduce((acc, p) => acc + p.ordersCount, 0),
    [stats],
  )

  return (
    <div className="screen-enter">
      <div className="page-header">
        <div>
          <h1 className="page-title">أداء الصيادلة</h1>
          <p className="page-subtitle">
            مرتب تنازليًا حسب المبيعات · يعتمد على اسم الصيدلي الفعلي في الملف لمراعاة تبديلات الورديات
          </p>
        </div>
        <span className="badge badge-neutral" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>
          {formatRangeAr(startDate, endDate)}
        </span>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <div className="filter-group">
          <div className="field">
            <span className="field-label">الفرع</span>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${branchFilter === 'all' ? 'active' : ''}`}
                onClick={() => setBranchFilter('all')}
              >
                الكل
              </button>
              <button
                type="button"
                className={`segmented-btn ${branchFilter === 'branch1' ? 'active' : ''}`}
                onClick={() => setBranchFilter('branch1')}
              >
                الفرع الأول
              </button>
              <button
                type="button"
                className={`segmented-btn ${branchFilter === 'branch2' ? 'active' : ''}`}
                onClick={() => setBranchFilter('branch2')}
              >
                الفرع الثاني
              </button>
            </div>
          </div>

          <div className="field">
            <span className="field-label">الفترة</span>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${preset === 'mtd' ? 'active' : ''}`}
                onClick={() => setPreset('mtd')}
              >
                الشهر الحالي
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
                className={`segmented-btn ${preset === '30d' ? 'active' : ''}`}
                onClick={() => setPreset('30d')}
              >
                آخر 30 يوم
              </button>
              <button
                type="button"
                className={`segmented-btn ${preset === 'all' ? 'active' : ''}`}
                onClick={() => setPreset('all')}
              >
                كل الفترة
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
        </div>

        {preset === 'custom' && (
          <div className="filter-group">
            <div className="field">
              <label className="field-label">من</label>
              <input
                type="date"
                className="input"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">إلى</label>
              <input
                type="date"
                className="input"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {stats.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Users size={26} />
            </div>
            <h3>لا توجد مبيعات للصيادلة في هذه الفترة</h3>
            <p>جرّب اختيار فترة أخرى أو رفع ملف مبيعات يحتوي على عمود الصيدلي.</p>
          </div>
        </div>
      ) : (
        <>
          {/* Ranking Cards */}
          <div className="pharma-grid">
            {stats.map((p, idx) => (
              <article key={p.pharmacist} className="pharma-card">
                <div className="flex-between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                  <div className="flex-row" style={{ gap: 10, minWidth: 0, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                    <span className="pharma-rank" style={{ marginTop: 2 }}>{idx + 1}</span>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ fontSize: '1.02rem' }}>{p.pharmacist}</strong>
                      <div className="flex-row" style={{ marginTop: 4, gap: 5 }}>
                        {p.branches.map((b) => (
                          <span key={b} className={`badge ${b === 'branch1' ? 'badge-b1' : 'badge-b2'}`}>
                            {BRANCH_META[b].name}
                          </span>
                        ))}
                        {(p.isCrossBranch || p.hasUnusualShift) && (
                          <span className="badge badge-warning" title="ظهر في أكثر من فرع أو خارج فرعه المعتاد">
                            <ArrowLeftRight size={11} />
                            تبديل وردية
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="badge badge-neutral" style={{ flexShrink: 0 }}>
                    <span className="num">{formatPct(p.sharePercent)}</span>
                  </span>
                </div>

                <div>
                  <span className="kpi-value num">{formatMoney(p.totalSales)}</span>
                  <span className="kpi-currency">{CURRENCY_LABEL}</span>
                </div>

                <div className="kpi-stats">
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">عدد الطلبات</span>
                    <span className="kpi-stat-val">
                      <span className="num">{formatInt(p.ordersCount)}</span> طلب
                    </span>
                  </div>
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">متوسط الفاتورة</span>
                    <span className="kpi-stat-val">
                      <span className="num">{formatMoney(p.avgTicket)}</span> {CURRENCY_LABEL}
                    </span>
                  </div>
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">متوسط اليوم</span>
                    <span className="kpi-stat-val">
                      <span className="num">{formatMoney(p.dailyAverage)}</span> {CURRENCY_LABEL}
                    </span>
                  </div>
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">أيام العمل الفعلية</span>
                    <span className="kpi-stat-val">
                      <span className="num">{formatInt(p.workedDays)}</span> يوم
                    </span>
                  </div>
                </div>

                {p.returnsCount > 0 && (
                  <div className="kpi-returns-note">
                    <span>مرتجعات مسجلة ({formatInt(p.returnsCount)})</span>
                    <span className="ret-val">
                      <span className="num">{formatMoney(p.returnsTotal)}</span> {CURRENCY_LABEL}
                    </span>
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Chart */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">مقارنة مبيعات الصيادلة</h2>
                <p className="card-subtitle">إجمالي المبالغ شامل الضريبة بعد خصم المرتجعات</p>
              </div>
            </div>
            <PharmacistsChart data={stats} theme={theme} />
          </div>

          {/* Detailed Table */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">الجدول التفصيلي</h2>
                <p className="card-subtitle">{formatRangeAr(startDate, endDate)}</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>الصيدلي</th>
                    <th>الفروع</th>
                    <th className="cell-num">المبيعات ({CURRENCY_LABEL})</th>
                    <th className="cell-num">الطلبات</th>
                    <th className="cell-num">متوسط الفاتورة</th>
                    <th className="cell-num">أيام العمل</th>
                    <th className="cell-num">متوسط اليوم</th>
                    <th className="cell-num">الحصة</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((p, idx) => (
                    <tr key={p.pharmacist}>
                      <td>{idx + 1}</td>
                      <td>
                        <strong>{p.pharmacist}</strong>
                      </td>
                      <td>{p.branches.map((b) => BRANCH_META[b].name).join('، ')}</td>
                      <td className="cell-num">
                        <strong className="num">{formatMoney(p.totalSales)}</strong>
                      </td>
                      <td className="cell-num num">{formatInt(p.ordersCount)}</td>
                      <td className="cell-num num">{formatMoney(p.avgTicket)}</td>
                      <td className="cell-num num">{formatInt(p.workedDays)}</td>
                      <td className="cell-num num">{formatMoney(p.dailyAverage)}</td>
                      <td className="cell-num num">{formatPct(p.sharePercent)}</td>
                    </tr>
                  ))}
                  <tr className="total-row">
                    <td colSpan={3}>الإجمالي</td>
                    <td className="cell-num num">{formatMoney(totalSales)}</td>
                    <td className="cell-num num">{formatInt(totalOrders)}</td>
                    <td className="cell-num num">
                      {formatMoney(totalOrders > 0 ? totalSales / totalOrders : 0)}
                    </td>
                    <td className="cell-num">—</td>
                    <td className="cell-num">—</td>
                    <td className="cell-num num">100.00%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="info-strip">
            <span>
              <strong>مرجع الورديات المعتادة:</strong> الفرع الأول — {BRANCH_META.branch1.shiftSummary} · الفرع الثاني — {BRANCH_META.branch2.shiftSummary}. تُحسب الأرقام دائمًا حسب الاسم المسجل في ملف المبيعات.
            </span>
          </div>
        </>
      )}
    </div>
  )
}
