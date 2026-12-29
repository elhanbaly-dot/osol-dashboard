import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus, Scale } from 'lucide-react'
import {
  computeDailySeries,
  computePeriodMetrics,
  filterSalesByRange,
  getDataBounds,
} from '../analytics'
import { ComparisonBarChart } from '../components/Charts'
import {
  BRANCH_META,
  CURRENCY_LABEL,
  addDaysToKey,
  formatInt,
  formatMoney,
  formatPct,
  formatRangeAr,
  formatShortDateAr,
  formatSignedPct,
  formatSignedSAR,
} from '../constants'
import type { BranchId, PeriodMetrics, SalesRecord, ThemeMode } from '../types'

function calcDelta(current: number, baseline: number) {
  const diff = current - baseline
  const pct = Math.abs(baseline) > 0.001 ? (diff / Math.abs(baseline)) * 100 : null
  const dir: 'up' | 'down' | 'flat' = diff > 0.004 ? 'up' : diff < -0.004 ? 'down' : 'flat'
  return { diff, pct, dir }
}

export function ComparisonsScreen({
  sales,
  theme,
}: {
  sales: SalesRecord[]
  theme: ThemeMode
}) {
  const bounds = useMemo(() => getDataBounds(sales), [sales])
  const [mode, setMode] = useState<'periods' | 'branches'>('periods')
  const [branchFilter, setBranchFilter] = useState<BranchId | 'all'>('all')

  const [aStart, setAStart] = useState('')
  const [aEnd, setAEnd] = useState('')
  const [bStart, setBStart] = useState('')
  const [bEnd, setBEnd] = useState('')

  useEffect(() => {
    if (!bounds.lastFullBusinessDate || (aStart && aEnd)) return
    const anchor = bounds.lastFullBusinessDate
    setAStart(addDaysToKey(anchor, -6))
    setAEnd(anchor)
    setBStart(addDaysToKey(anchor, -13))
    setBEnd(addDaysToKey(anchor, -7))
  }, [bounds.lastFullBusinessDate, aStart, aEnd])

  const applyQuickPreset = (days: number) => {
    const anchor = bounds.lastFullBusinessDate ?? bounds.maxDate
    if (!anchor) return
    setAStart(addDaysToKey(anchor, -(days - 1)))
    setAEnd(anchor)
    setBStart(addDaysToKey(anchor, -(days * 2 - 1)))
    setBEnd(addDaysToKey(anchor, -days))
  }

  const applyMonthPreset = () => {
    const anchor = bounds.lastFullBusinessDate ?? bounds.maxDate
    if (!anchor) return
    const thisMonthStart = `${anchor.slice(0, 7)}-01`
    const [y, m] = anchor.split('-').map(Number)
    const prevMonthLast = addDaysToKey(thisMonthStart, -1)
    const prevMonthStart = `${prevMonthLast.slice(0, 7)}-01`
    // Same day count into previous month for fair comparison
    const dayNum = Number(anchor.slice(8, 10))
    const prevMonthMaxDays = new Date(y, m - 1, 0).getDate()
    const fairEnd = `${prevMonthLast.slice(0, 7)}-${String(Math.min(dayNum, prevMonthMaxDays)).padStart(2, '0')}`
    setAStart(thisMonthStart)
    setAEnd(anchor)
    setBStart(prevMonthStart)
    setBEnd(fairEnd)
  }

  // Period vs Period metrics (A = current/first selected, B = baseline/second selected)
  const periodA = useMemo(
    () =>
      computePeriodMetrics(
        filterSalesByRange(sales, aStart || null, aEnd || null, branchFilter),
        'الفترة الأولى (أ)',
        aStart || null,
        aEnd || null,
      ),
    [sales, aStart, aEnd, branchFilter],
  )

  const periodB = useMemo(
    () =>
      computePeriodMetrics(
        filterSalesByRange(sales, bStart || null, bEnd || null, branchFilter),
        'الفترة المقارنة (ب)',
        bStart || null,
        bEnd || null,
      ),
    [sales, bStart, bEnd, branchFilter],
  )

  // Branch vs Branch metrics (in Period A)
  const branch1M = useMemo(() => {
    const r1 = filterSalesByRange(sales, aStart || null, aEnd || null, 'branch1')
    const rt = filterSalesByRange(sales, aStart || null, aEnd || null, 'all')
    const tot = rt.reduce((s, r) => s + r.totalInclVat, 0)
    return computePeriodMetrics(r1, BRANCH_META.branch1.name, aStart || null, aEnd || null, tot)
  }, [sales, aStart, aEnd])

  const branch2M = useMemo(() => {
    const r2 = filterSalesByRange(sales, aStart || null, aEnd || null, 'branch2')
    const rt = filterSalesByRange(sales, aStart || null, aEnd || null, 'all')
    const tot = rt.reduce((s, r) => s + r.totalInclVat, 0)
    return computePeriodMetrics(r2, BRANCH_META.branch2.name, aStart || null, aEnd || null, tot)
  }, [sales, aStart, aEnd])

  // Daily chart overlay data
  const periodOverlay = useMemo(() => {
    const sA = computeDailySeries(sales, aStart || null, aEnd || null, 0)
    const sB = computeDailySeries(sales, bStart || null, bEnd || null, 0)
    const len = Math.max(sA.length, sB.length)
    const valOf = (d: (typeof sA)[number] | undefined) =>
      !d ? 0 : branchFilter === 'branch1' ? d.branch1Sales : branchFilter === 'branch2' ? d.branch2Sales : d.totalSales

    const labels = Array.from({ length: len }, (_, i) => `يوم ${i + 1}`)
    const valuesA = Array.from({ length: len }, (_, i) => valOf(sA[i]))
    const valuesB = Array.from({ length: len }, (_, i) => valOf(sB[i]))
    return { labels, valuesA, valuesB }
  }, [sales, aStart, aEnd, bStart, bEnd, branchFilter])

  const branchOverlay = useMemo(() => {
    const s = computeDailySeries(sales, aStart || null, aEnd || null, 0)
    return {
      labels: s.map((d) => formatShortDateAr(d.businessDate)),
      valuesA: s.map((d) => d.branch1Sales),
      valuesB: s.map((d) => d.branch2Sales),
    }
  }, [sales, aStart, aEnd])

  const leftM: PeriodMetrics = mode === 'periods' ? periodA : branch1M
  const rightM: PeriodMetrics = mode === 'periods' ? periodB : branch2M

  const salesDelta = calcDelta(leftM.totalSales, rightM.totalSales)
  const ordersDelta = calcDelta(leftM.ordersCount, rightM.ordersCount)
  const ticketDelta = calcDelta(leftM.avgTicket, rightM.avgTicket)
  const dailyDelta = calcDelta(leftM.dailyAverage, rightM.dailyAverage)

  const renderDeltaBadge = (d: ReturnType<typeof calcDelta>, suffix: string, isMoney = true) => (
    <span className={`delta-pill ${d.dir}`}>
      {d.dir === 'up' ? <ArrowUpRight size={14} /> : d.dir === 'down' ? <ArrowDownRight size={14} /> : <Minus size={14} />}
      <span>
        <span className="num">
          {isMoney
            ? formatSignedSAR(d.diff).replace(` ${CURRENCY_LABEL}`, '')
            : `${d.diff > 0 ? '+' : ''}${formatInt(d.diff)}`}
        </span>{' '}
        {suffix}
      </span>
      {d.pct !== null && (
        <span className="num" style={{ opacity: 0.9 }}>
          ({formatSignedPct(d.pct)})
        </span>
      )}
    </span>
  )

  return (
    <div className="screen-enter">
      <div className="page-header">
        <div>
          <h1 className="page-title">المقارنات المالية</h1>
          <p className="page-subtitle">
            قارن أي فترتين زمنيتين أو قارن أداء الفرعين في نفس الفترة بالريال والنسبة المئوية
          </p>
        </div>
        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${mode === 'periods' ? 'active' : ''}`}
            onClick={() => setMode('periods')}
          >
            مقارنة فترتين
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'branches' ? 'active' : ''}`}
            onClick={() => setMode('branches')}
          >
            مقارنة الفرعين
          </button>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {mode === 'periods' ? (
          <>
            <div className="flex-between" style={{ gap: 10 }}>
              <div className="flex-row">
                <button type="button" className="btn btn-sm" onClick={() => applyQuickPreset(7)}>
                  آخر 7 أيام vs الـ 7 السابقة
                </button>
                <button type="button" className="btn btn-sm" onClick={() => applyQuickPreset(14)}>
                  آخر 14 يوم vs الـ 14 السابقة
                </button>
                <button type="button" className="btn btn-sm" onClick={applyMonthPreset}>
                  هذا الشهر vs نفس الفترة سابقًا
                </button>
              </div>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${branchFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setBranchFilter('all')}
                >
                  الفرعين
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

            <div className="grid-2">
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--branch1-soft)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--branch1)', marginBottom: 8 }}>
                  الفترة الأولى (أ) — الفترة الحالية
                </div>
                <div className="grid-2" style={{ gap: 8 }}>
                  <div className="field">
                    <label className="field-label">من</label>
                    <input type="date" className="input" value={aStart} onChange={(e) => setAStart(e.target.value)} />
                  </div>
                  <div className="field">
                    <label className="field-label">إلى</label>
                    <input type="date" className="input" value={aEnd} onChange={(e) => setAEnd(e.target.value)} />
                  </div>
                </div>
              </div>

              <div style={{ padding: 12, borderRadius: 12, background: 'var(--branch2-soft)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--branch2)', marginBottom: 8 }}>
                  الفترة المقارنة (ب) — خط الأساس
                </div>
                <div className="grid-2" style={{ gap: 8 }}>
                  <div className="field">
                    <label className="field-label">من</label>
                    <input type="date" className="input" value={bStart} onChange={(e) => setBStart(e.target.value)} />
                  </div>
                  <div className="field">
                    <label className="field-label">إلى</label>
                    <input type="date" className="input" value={bEnd} onChange={(e) => setBEnd(e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-between" style={{ gap: 12 }}>
            <div className="flex-row">
              <Scale size={18} style={{ color: 'var(--brand)' }} />
              <strong style={{ fontSize: '0.92rem' }}>اختر الفترة لمقارنة الفرع الأول مقابل الفرع الثاني:</strong>
            </div>
            <div className="filter-group">
              <div className="field">
                <label className="field-label">من</label>
                <input type="date" className="input" value={aStart} onChange={(e) => setAStart(e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">إلى</label>
                <input type="date" className="input" value={aEnd} onChange={(e) => setAEnd(e.target.value)} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Hero Comparison Cards */}
      <div className="compare-kpi-grid">
        <div className="kpi-card">
          <span className="kpi-stat-label">صافي المبيعات ({leftM.label})</span>
          <div>
            <span className="kpi-value num" style={{ fontSize: '1.5rem' }}>{formatMoney(leftM.totalSales)}</span>
            <span className="kpi-currency">{CURRENCY_LABEL}</span>
          </div>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>
            مقابل <span className="num">{formatMoney(rightM.totalSales)}</span> {CURRENCY_LABEL}
          </div>
          <div>{renderDeltaBadge(salesDelta, CURRENCY_LABEL, true)}</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-stat-label">متوسط اليوم ({leftM.label})</span>
          <div>
            <span className="kpi-value num" style={{ fontSize: '1.5rem' }}>{formatMoney(leftM.dailyAverage)}</span>
            <span className="kpi-currency">{CURRENCY_LABEL}</span>
          </div>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>
            مقابل <span className="num">{formatMoney(rightM.dailyAverage)}</span> {CURRENCY_LABEL}
          </div>
          <div>{renderDeltaBadge(dailyDelta, CURRENCY_LABEL, true)}</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-stat-label">عدد الطلبات ({leftM.label})</span>
          <div>
            <span className="kpi-value num" style={{ fontSize: '1.5rem' }}>{formatInt(leftM.ordersCount)}</span>
            <span className="kpi-currency">طلب</span>
          </div>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>
            مقابل <span className="num">{formatInt(rightM.ordersCount)}</span> طلب
          </div>
          <div>{renderDeltaBadge(ordersDelta, 'طلب', false)}</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-stat-label">متوسط الفاتورة ({leftM.label})</span>
          <div>
            <span className="kpi-value num" style={{ fontSize: '1.5rem' }}>{formatMoney(leftM.avgTicket)}</span>
            <span className="kpi-currency">{CURRENCY_LABEL}</span>
          </div>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>
            مقابل <span className="num">{formatMoney(rightM.avgTicket)}</span> {CURRENCY_LABEL}
          </div>
          <div>{renderDeltaBadge(ticketDelta, CURRENCY_LABEL, true)}</div>
        </div>
      </div>

      {/* Visual Overlay Chart */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {mode === 'periods' ? 'منحنى الأداء اليومي بين الفترتين' : 'مقارنة المبيعات اليومية بين الفرعين'}
            </h2>
            <p className="card-subtitle">
              {mode === 'periods'
                ? `${formatRangeAr(periodA.startDate, periodA.endDate)} مقابل ${formatRangeAr(periodB.startDate, periodB.endDate)}`
                : formatRangeAr(branch1M.startDate, branch1M.endDate)}
            </p>
          </div>
        </div>
        <ComparisonBarChart
          labels={mode === 'periods' ? periodOverlay.labels : branchOverlay.labels}
          labelA={leftM.label}
          valuesA={mode === 'periods' ? periodOverlay.valuesA : branchOverlay.valuesA}
          labelB={rightM.label}
          valuesB={mode === 'periods' ? periodOverlay.valuesB : branchOverlay.valuesB}
          theme={theme}
          asLine={mode === 'periods'}
        />
      </div>

      {/* Side-by-Side Table */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">جدول المقارنة التفصيلي</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>المؤشر</th>
                <th className="cell-num">{leftM.label}</th>
                <th className="cell-num">{rightM.label}</th>
                <th className="cell-num">الفرق</th>
                <th className="cell-num">النسبة</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>الفترة</td>
                <td className="cell-num">{formatRangeAr(leftM.startDate, leftM.endDate)}</td>
                <td className="cell-num">{formatRangeAr(rightM.startDate, rightM.endDate)}</td>
                <td className="cell-num">—</td>
                <td className="cell-num">—</td>
              </tr>
              <tr>
                <td>أيام العمل الكاملة</td>
                <td className="cell-num num">{formatInt(leftM.fullBusinessDays)}</td>
                <td className="cell-num num">{formatInt(rightM.fullBusinessDays)}</td>
                <td className="cell-num num">{formatInt(leftM.fullBusinessDays - rightM.fullBusinessDays)}</td>
                <td className="cell-num">—</td>
              </tr>
              <tr>
                <td><strong>صافي المبيعات ({CURRENCY_LABEL})</strong></td>
                <td className="cell-num"><strong className="num">{formatMoney(leftM.totalSales)}</strong></td>
                <td className="cell-num num">{formatMoney(rightM.totalSales)}</td>
                <td className={`cell-num num ${salesDelta.dir === 'up' ? 'text-positive' : salesDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  <strong>{formatSignedSAR(salesDelta.diff)}</strong>
                </td>
                <td className={`cell-num num ${salesDelta.dir === 'up' ? 'text-positive' : salesDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  <strong>{salesDelta.pct !== null ? formatSignedPct(salesDelta.pct) : '—'}</strong>
                </td>
              </tr>
              <tr>
                <td>عدد الطلبات</td>
                <td className="cell-num num">{formatInt(leftM.ordersCount)}</td>
                <td className="cell-num num">{formatInt(rightM.ordersCount)}</td>
                <td className={`cell-num num ${ordersDelta.dir === 'up' ? 'text-positive' : ordersDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  {ordersDelta.diff > 0 ? '+' : ''}{formatInt(ordersDelta.diff)}
                </td>
                <td className={`cell-num num ${ordersDelta.dir === 'up' ? 'text-positive' : ordersDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  {ordersDelta.pct !== null ? formatSignedPct(ordersDelta.pct) : '—'}
                </td>
              </tr>
              <tr>
                <td>متوسط الفاتورة ({CURRENCY_LABEL})</td>
                <td className="cell-num num">{formatMoney(leftM.avgTicket)}</td>
                <td className="cell-num num">{formatMoney(rightM.avgTicket)}</td>
                <td className={`cell-num num ${ticketDelta.dir === 'up' ? 'text-positive' : ticketDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  {formatSignedSAR(ticketDelta.diff)}
                </td>
                <td className={`cell-num num ${ticketDelta.dir === 'up' ? 'text-positive' : ticketDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  {ticketDelta.pct !== null ? formatSignedPct(ticketDelta.pct) : '—'}
                </td>
              </tr>
              <tr>
                <td>متوسط اليوم ({CURRENCY_LABEL})</td>
                <td className="cell-num num">{formatMoney(leftM.dailyAverage)}</td>
                <td className="cell-num num">{formatMoney(rightM.dailyAverage)}</td>
                <td className={`cell-num num ${dailyDelta.dir === 'up' ? 'text-positive' : dailyDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  {formatSignedSAR(dailyDelta.diff)}
                </td>
                <td className={`cell-num num ${dailyDelta.dir === 'up' ? 'text-positive' : dailyDelta.dir === 'down' ? 'text-negative' : ''}`}>
                  {dailyDelta.pct !== null ? formatSignedPct(dailyDelta.pct) : '—'}
                </td>
              </tr>
              <tr>
                <td>قيمة المرتجعات ({CURRENCY_LABEL})</td>
                <td className="cell-num num text-negative">{formatMoney(leftM.returnsTotal)}</td>
                <td className="cell-num num text-negative">{formatMoney(rightM.returnsTotal)}</td>
                <td className="cell-num">—</td>
                <td className="cell-num">—</td>
              </tr>
              {mode === 'branches' && (
                <tr>
                  <td>الحصة من إجمالي الفرعين</td>
                  <td className="cell-num num">{formatPct(branch1M.sharePercent)}</td>
                  <td className="cell-num num">{formatPct(branch2M.sharePercent)}</td>
                  <td className="cell-num">—</td>
                  <td className="cell-num">—</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
