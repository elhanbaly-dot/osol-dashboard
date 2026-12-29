import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Clock, Upload } from 'lucide-react'
import {
  computeBranchTriplet,
  computeDailySeries,
  findSeriesExtrema,
  getDataBounds,
} from '../analytics'
import { DailySalesChart } from '../components/Charts'
import { KpiCard } from '../components/KpiCard'
import {
  CURRENCY_LABEL,
  formatDateAr,
  formatInt,
  formatMoney,
  formatPct,
} from '../constants'
import type { SalesRecord, ThemeMode } from '../types'

export function HomeScreen({
  sales,
  theme,
  onUploadSales,
}: {
  sales: SalesRecord[]
  theme: ThemeMode
  onUploadSales: () => void
}) {
  const [chartMode, setChartMode] = useState<'line' | 'bar' | 'stacked'>('line')
  const [extremaScope, setExtremaScope] = useState<'total' | 'branch1' | 'branch2'>('total')

  const bounds = useMemo(() => getDataBounds(sales), [sales])

  const yesterdayHasData = useMemo(
    () => bounds.allDates.includes(bounds.yesterdayBusinessDate),
    [bounds],
  )

  const yesterdayTriplet = useMemo(
    () =>
      computeBranchTriplet(
        sales,
        'أمس',
        bounds.yesterdayBusinessDate,
        bounds.yesterdayBusinessDate,
      ),
    [sales, bounds.yesterdayBusinessDate],
  )

  const lastFullTriplet = useMemo(
    () =>
      computeBranchTriplet(
        sales,
        'آخر يوم عمل كامل',
        bounds.lastFullBusinessDate,
        bounds.lastFullBusinessDate,
      ),
    [sales, bounds.lastFullBusinessDate],
  )

  const mtdAnchor = bounds.lastFullBusinessDate ?? bounds.maxDate
  const mtdStart = mtdAnchor ? `${mtdAnchor.slice(0, 7)}-01` : null

  const mtdTriplet = useMemo(
    () => computeBranchTriplet(sales, 'الشهر حتى اليوم', mtdStart, mtdAnchor),
    [sales, mtdStart, mtdAnchor],
  )

  const series30 = useMemo(() => computeDailySeries(sales, null, bounds.maxDate, 30), [sales, bounds.maxDate])

  const extrema = useMemo(() => {
    const field: 'totalSales' | 'branch1Sales' | 'branch2Sales' =
      extremaScope === 'branch1'
        ? 'branch1Sales'
        : extremaScope === 'branch2'
          ? 'branch2Sales'
          : 'totalSales'
    return { ...findSeriesExtrema(series30, field), field }
  }, [series30, extremaScope])

  if (sales.length === 0) {
    return (
      <div className="screen-enter">
        <div className="page-header">
          <div>
            <h1 className="page-title">الرئيسية</h1>
            <p className="page-subtitle">ملخص مبيعات صيدلية أصول الدواء — المجمعة</p>
          </div>
        </div>
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Upload size={26} />
            </div>
            <h3>لا توجد بيانات مبيعات بعد</h3>
            <p>
              تم مسح البيانات بنجاح. ارفع ملف مبيعات نقاط البيع (Excel أو CSV) من نظام دوا تك لتبدأ المتابعة فورًا.
            </p>
            <button type="button" className="btn btn-primary" onClick={onUploadSales}>
              <Upload size={16} />
              رفع ملف المبيعات الآن
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="screen-enter">
      <div className="page-header">
        <div>
          <h1 className="page-title">نظرة عامة على المبيعات</h1>
          <p className="page-subtitle">
            كل المبالغ بالريال السعودي وشاملة الضريبة · تُحسب بيوم العمل (00:00 – 02:59 فجرًا يتبع اليوم السابق)
          </p>
        </div>
        <div className="badge badge-neutral" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>
          <Clock size={14} />
          آخر يوم عمل كامل: {formatDateAr(bounds.lastFullBusinessDate)}
        </div>
      </div>

      {/* 1. Yesterday */}
      <section className="section-block">
        <div className="section-heading">
          <h2 className="section-title">مبيعات أمس</h2>
          <span className="section-meta">{formatDateAr(bounds.yesterdayBusinessDate, true)}</span>
        </div>
        <div className="grid-3">
          <KpiCard
            title="الفرع الأول"
            variant="branch1"
            metrics={yesterdayTriplet.branch1}
            missingMessage={!yesterdayHasData ? `أمس (${formatDateAr(bounds.yesterdayBusinessDate)})` : undefined}
            compactDays
          />
          <KpiCard
            title="الفرع الثاني"
            variant="branch2"
            metrics={yesterdayTriplet.branch2}
            missingMessage={!yesterdayHasData ? `أمس (${formatDateAr(bounds.yesterdayBusinessDate)})` : undefined}
            compactDays
          />
          <KpiCard
            title="إجمالي الفرعين"
            variant="total"
            metrics={yesterdayTriplet.total}
            missingMessage={!yesterdayHasData ? `أمس (${formatDateAr(bounds.yesterdayBusinessDate)})` : undefined}
            compactDays
          />
        </div>
      </section>

      {/* 2. Last Full Business Day */}
      <section className="section-block">
        <div className="section-heading">
          <h2 className="section-title">آخر يوم عمل كامل</h2>
          <span className="section-meta">
            {formatDateAr(bounds.lastFullBusinessDate, true)} · 1 يوم عمل كامل
          </span>
        </div>
        <div className="grid-3">
          <KpiCard title="الفرع الأول" variant="branch1" metrics={lastFullTriplet.branch1} compactDays />
          <KpiCard title="الفرع الثاني" variant="branch2" metrics={lastFullTriplet.branch2} compactDays />
          <KpiCard title="إجمالي الفرعين" variant="total" metrics={lastFullTriplet.total} compactDays />
        </div>
      </section>

      {/* 3. Month-to-Date (MTD) */}
      <section className="section-block">
        <div className="section-heading">
          <h2 className="section-title">الشهر حتى اليوم (MTD)</h2>
          <span className="section-meta">
            {formatInt(mtdTriplet.total.fullBusinessDays)} يوم عمل كامل · {formatInt(mtdTriplet.total.ordersCount)} طلب
          </span>
        </div>
        <div className="grid-3">
          <KpiCard title="الفرع الأول" variant="branch1" metrics={mtdTriplet.branch1} />
          <KpiCard title="الفرع الثاني" variant="branch2" metrics={mtdTriplet.branch2} />
          <KpiCard title="إجمالي الفرعين" variant="total" metrics={mtdTriplet.total} />
        </div>

        {/* Branch Share Visual Bar */}
        {mtdTriplet.total.totalSales > 0 && (
          <div className="card" style={{ padding: '14px 18px' }}>
            <div className="flex-between" style={{ marginBottom: 8, fontSize: '0.84rem' }}>
              <span className="flex-row">
                <span className="branch-dot b1" />
                <strong>الفرع الأول:</strong>
                <span className="num">{formatPct(mtdTriplet.branch1.sharePercent)}</span>
              </span>
              <span className="flex-row">
                <span className="branch-dot b2" />
                <strong>الفرع الثاني:</strong>
                <span className="num">{formatPct(mtdTriplet.branch2.sharePercent)}</span>
              </span>
            </div>
            <div className="share-bar" aria-label="حصة كل فرع من إجمالي الشهر">
              <div
                className="share-bar-seg"
                style={{
                  width: `${Math.max(0, Math.min(100, mtdTriplet.branch1.sharePercent))}%`,
                  background: 'var(--branch1)',
                }}
              />
              <div
                className="share-bar-seg"
                style={{
                  width: `${Math.max(0, Math.min(100, mtdTriplet.branch2.sharePercent))}%`,
                  background: 'var(--branch2)',
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* 4. Last 30 Business Days Chart */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">مبيعات آخر 30 يوم عمل لكل فرع</h2>
            <p className="card-subtitle">
              مع تمييز أعلى يوم وأقل يوم عمل مكتمل · {series30.length} يوم عمل معروض
            </p>
          </div>
          <div className="flex-row">
            <div className="segmented" aria-label="نوع الرسم البياني">
              <button
                type="button"
                className={`segmented-btn ${chartMode === 'line' ? 'active' : ''}`}
                onClick={() => setChartMode('line')}
              >
                خطي
              </button>
              <button
                type="button"
                className={`segmented-btn ${chartMode === 'bar' ? 'active' : ''}`}
                onClick={() => setChartMode('bar')}
              >
                أعمدة
              </button>
              <button
                type="button"
                className={`segmented-btn ${chartMode === 'stacked' ? 'active' : ''}`}
                onClick={() => setChartMode('stacked')}
              >
                مجمّع
              </button>
            </div>
          </div>
        </div>

        <DailySalesChart
          series={series30}
          mode={chartMode}
          theme={theme}
          highlightBranch={extremaScope}
          highDate={extrema.highest?.businessDate ?? null}
          lowDate={extrema.lowest?.businessDate ?? null}
        />

        {/* High / Low Highlight Strip */}
        <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            تمييز أعلى وأقل يوم حسب:
          </span>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${extremaScope === 'total' ? 'active' : ''}`}
              onClick={() => setExtremaScope('total')}
            >
              إجمالي الفرعين
            </button>
            <button
              type="button"
              className={`segmented-btn ${extremaScope === 'branch1' ? 'active' : ''}`}
              onClick={() => setExtremaScope('branch1')}
            >
              الفرع الأول
            </button>
            <button
              type="button"
              className={`segmented-btn ${extremaScope === 'branch2' ? 'active' : ''}`}
              onClick={() => setExtremaScope('branch2')}
            >
              الفرع الثاني
            </button>
          </div>
        </div>

        {extrema.highest && extrema.lowest && (
          <div className="extrema-grid">
            <div className="extrema-card high">
              <div>
                <div className="extrema-label flex-row" style={{ gap: 4 }}>
                  <ArrowUpRight size={15} />
                  أعلى يوم عمل
                </div>
                <div className="extrema-date">{formatDateAr(extrema.highest.businessDate, true)}</div>
              </div>
              <div className="extrema-val">
                <div className="num">
                  {formatMoney(extrema.highest[extrema.field])} {CURRENCY_LABEL}
                </div>
                <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 500 }}>
                  {extremaScope === 'branch1'
                    ? `${extrema.highest.branch1Orders} طلب`
                    : extremaScope === 'branch2'
                      ? `${extrema.highest.branch2Orders} طلب`
                      : `${extrema.highest.totalOrders} طلب`}
                </div>
              </div>
            </div>

            <div className="extrema-card low">
              <div>
                <div className="extrema-label flex-row" style={{ gap: 4 }}>
                  <ArrowDownRight size={15} />
                  أقل يوم عمل
                </div>
                <div className="extrema-date">{formatDateAr(extrema.lowest.businessDate, true)}</div>
              </div>
              <div className="extrema-val">
                <div className="num">
                  {formatMoney(extrema.lowest[extrema.field])} {CURRENCY_LABEL}
                </div>
                <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 500 }}>
                  {extremaScope === 'branch1'
                    ? `${extrema.lowest.branch1Orders} طلب`
                    : extremaScope === 'branch2'
                      ? `${extrema.lowest.branch2Orders} طلب`
                      : `${extrema.lowest.totalOrders} طلب`}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
