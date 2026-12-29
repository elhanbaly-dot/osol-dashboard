import {
  CURRENCY_LABEL,
  formatInt,
  formatMoney,
  formatPct,
  formatRangeAr,
} from '../constants'
import type { PeriodMetrics } from '../types'

export function KpiCard({
  title,
  variant,
  metrics,
  missingMessage,
  showShare = true,
  compactDays = false,
}: {
  title: string
  variant: 'branch1' | 'branch2' | 'total'
  metrics: PeriodMetrics
  missingMessage?: string
  showShare?: boolean
  compactDays?: boolean
}) {
  const dotClass = variant === 'branch1' ? 'b1' : variant === 'branch2' ? 'b2' : 'total'
  const badgeClass = variant === 'branch1' ? 'b1' : variant === 'branch2' ? 'b2' : 'total'
  const periodText = missingMessage
    ? missingMessage
    : formatRangeAr(metrics.startDate, metrics.endDate)

  return (
    <article className={`kpi-card ${variant === 'total' ? 'is-total' : ''}`}>
      <div className="kpi-top">
        <div>
          <div className="kpi-label">
            <span className={`branch-dot ${dotClass}`} />
            <span>{title}</span>
          </div>
          <div className="kpi-period-tag">
            {periodText}
            {!missingMessage && !compactDays && (
              <> · {formatInt(metrics.fullBusinessDays)} يوم عمل كامل</>
            )}
            {metrics.hasPartialDay && <> (يتضمن يومًا غير مكتمل)</>}
          </div>
        </div>
        {showShare && !missingMessage && (
          <span className={`kpi-share-badge ${badgeClass}`}>
            <span className="num">{formatPct(metrics.sharePercent)}</span>
          </span>
        )}
      </div>

      {missingMessage ? (
        <div className="text-muted" style={{ fontSize: '0.88rem', padding: '12px 0' }}>
          لا توجد عمليات مسجلة لهذا اليوم في الملف الحالي.
        </div>
      ) : (
        <>
          <div className="kpi-value-row">
            <div>
              <span className="kpi-value num">{formatMoney(metrics.totalSales)}</span>
              <span className="kpi-currency">{CURRENCY_LABEL}</span>
            </div>
            <span className="badge badge-neutral">
              <span className="num">{formatInt(metrics.ordersCount)}</span> طلب
            </span>
          </div>

          <div className="kpi-stats">
            <div className="kpi-stat">
              <span className="kpi-stat-label">متوسط الفاتورة</span>
              <span className="kpi-stat-val">
                <span className="num">{formatMoney(metrics.avgTicket)}</span> {CURRENCY_LABEL}
              </span>
            </div>
            <div className="kpi-stat">
              <span className="kpi-stat-label">متوسط اليوم</span>
              <span className="kpi-stat-val">
                <span className="num">{formatMoney(metrics.dailyAverage)}</span> {CURRENCY_LABEL}
              </span>
            </div>
            <div className="kpi-stat">
              <span className="kpi-stat-label">أيام العمل الكاملة</span>
              <span className="kpi-stat-val">
                <span className="num">{formatInt(metrics.fullBusinessDays)}</span> يوم
              </span>
            </div>
            <div className="kpi-stat">
              <span className="kpi-stat-label">الطلبات</span>
              <span className="kpi-stat-val">
                <span className="num">{formatInt(metrics.ordersCount)}</span> طلب
              </span>
            </div>
          </div>

          {metrics.returnsCount > 0 && (
            <div className="kpi-returns-note">
              <span>مرتجعات مخصومة ({formatInt(metrics.returnsCount)})</span>
              <span className="ret-val">
                <span className="num">{formatMoney(metrics.returnsTotal)}</span> {CURRENCY_LABEL}
              </span>
            </div>
          )}
        </>
      )}
    </article>
  )
}
