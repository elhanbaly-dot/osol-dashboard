import { useMemo, useState } from 'react'
import { AlertCircle, Clock, Package, Search, Upload } from 'lucide-react'
import { computeInventoryAnalytics } from '../analytics'
import { CategoryDonutChart } from '../components/Charts'
import {
  BRANCH_META,
  CURRENCY_LABEL,
  formatDateAr,
  formatInt,
  formatMoney,
  formatPct,
  getCategoryMeta,
} from '../constants'
import { loadStagnantThreshold, saveStagnantThreshold } from '../db'
import type { BranchId, InventoryItem, SalesRecord, ThemeMode } from '../types'

export function InventoryScreen({
  inventory,
  sales,
  theme,
  onUploadInventory,
}: {
  inventory: InventoryItem[]
  sales: SalesRecord[]
  theme: ThemeMode
  onUploadInventory: () => void
}) {
  const [branchFilter, setBranchFilter] = useState<BranchId | 'all'>('all')
  const [baselineDays, setBaselineDays] = useState<number>(30)
  const [stagnantDays, setStagnantDays] = useState<number>(() => loadStagnantThreshold())
  const [alertTab, setAlertTab] = useState<'expiry' | 'stagnant'>('expiry')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [search, setSearch] = useState('')

  const analytics = useMemo(
    () => computeInventoryAnalytics(inventory, sales, baselineDays, stagnantDays),
    [inventory, sales, baselineDays, stagnantDays],
  )

  const handleStagnantChange = (val: number) => {
    setStagnantDays(val)
    saveStagnantThreshold(val)
  }

  const activeCategories =
    branchFilter === 'all' ? analytics.categoriesAll : analytics.categoriesByBranch[branchFilter]

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return inventory
      .filter((item) => {
        if (branchFilter !== 'all' && item.branchId !== branchFilter) return false
        if (categoryFilter !== 'all' && item.categoryKey !== categoryFilter) return false
        if (q) {
          const hay = `${item.itemName} ${item.sku ?? ''} ${item.categoryRaw}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => b.costValue - a.costValue)
  }, [inventory, branchFilter, categoryFilter, search])

  const filteredExpiry = useMemo(
    () =>
      analytics.expiryAlerts.filter(
        (e) => branchFilter === 'all' || e.item.branchId === branchFilter,
      ),
    [analytics.expiryAlerts, branchFilter],
  )

  const filteredStagnant = useMemo(
    () =>
      analytics.stagnantAlerts.filter(
        (e) => branchFilter === 'all' || e.item.branchId === branchFilter,
      ),
    [analytics.stagnantAlerts, branchFilter],
  )

  if (inventory.length === 0) {
    return (
      <div className="screen-enter">
        <div className="page-header">
          <div>
            <h1 className="page-title">المخزون وتغطية الأيام</h1>
            <p className="page-subtitle">تحليل قيمة المخزون بالتكلفة، الفئات، الصلاحية، والأصناف الراكدة</p>
          </div>
        </div>
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Package size={26} />
            </div>
            <h3>لا توجد بيانات مخزون بعد</h3>
            <p>ارفع ملف المخزون (Excel أو CSV) لعرض قيمة التكلفة، توزيع الفئات، أيام التغطية، والتنبيهات.</p>
            <button type="button" className="btn btn-primary" onClick={onUploadInventory}>
              <Upload size={16} />
              رفع ملف المخزون الآن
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
          <h1 className="page-title">المخزون وتغطية الأيام</h1>
          <p className="page-subtitle">
            قيمة المخزون بالتكلفة وعدد الوحدات لكل فرع ثم الإجمالي، ومقارنته بمتوسط المبيعات اليومية
          </p>
        </div>
        <button type="button" className="btn btn-soft" onClick={onUploadInventory}>
          <Upload size={15} />
          تحديث ملف المخزون
        </button>
      </div>

      {/* 1. Branch Cost & Coverage KPIs */}
      <section className="section-block">
        <div className="section-heading">
          <h2 className="section-title">قيمة المخزون بالتكلفة ومدة الكفاية</h2>
          <div className="flex-row">
            <span className="section-meta">متوسط المبيعات اليومية محسوب من آخر:</span>
            <div className="segmented">
              {[14, 30, 60].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`segmented-btn ${baselineDays === d ? 'active' : ''}`}
                  onClick={() => setBaselineDays(d)}
                >
                  {d} يوم
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid-3">
          {(['branch1', 'branch2'] as const).map((bid) => {
            const b = analytics.branches[bid]
            const share = analytics.totalCostValue > 0 ? (b.costValue / analytics.totalCostValue) * 100 : 0
            return (
              <article key={bid} className="kpi-card">
                <div className="kpi-top">
                  <div className="kpi-label">
                    <span className={`branch-dot ${bid === 'branch1' ? 'b1' : 'b2'}`} />
                    <span>{BRANCH_META[bid].name}</span>
                  </div>
                  <span className={`kpi-share-badge ${bid === 'branch1' ? 'b1' : 'b2'}`}>
                    <span className="num">{formatPct(share)}</span>
                  </span>
                </div>
                <div>
                  <span className="kpi-value num">{formatMoney(b.costValue)}</span>
                  <span className="kpi-currency">{CURRENCY_LABEL}</span>
                </div>
                <div className="kpi-stats">
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">عدد الوحدات</span>
                    <span className="kpi-stat-val num">{formatInt(b.units)}</span>
                  </div>
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">عدد الأصناف</span>
                    <span className="kpi-stat-val num">{formatInt(b.itemCount)}</span>
                  </div>
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">متوسط المبيعات اليومي</span>
                    <span className="kpi-stat-val">
                      <span className="num">{formatMoney(b.avgDailySales)}</span> {CURRENCY_LABEL}
                    </span>
                  </div>
                  <div className="kpi-stat">
                    <span className="kpi-stat-label">يكفي تقريبًا</span>
                    <span className="kpi-stat-val" style={{ color: 'var(--brand)' }}>
                      {b.daysCoverage !== null ? (
                        <>
                          <span className="num">{b.daysCoverage.toFixed(1)}</span> يوم
                        </>
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>
                </div>
              </article>
            )
          })}

          <article className="kpi-card is-total">
            <div className="kpi-top">
              <div className="kpi-label">
                <span className="branch-dot total" />
                <span>إجمالي الفرعين</span>
              </div>
              <span className="kpi-share-badge total">100.00%</span>
            </div>
            <div>
              <span className="kpi-value num">{formatMoney(analytics.totalCostValue)}</span>
              <span className="kpi-currency">{CURRENCY_LABEL}</span>
            </div>
            <div className="kpi-stats">
              <div className="kpi-stat">
                <span className="kpi-stat-label">إجمالي الوحدات</span>
                <span className="kpi-stat-val num">{formatInt(analytics.totalUnits)}</span>
              </div>
              <div className="kpi-stat">
                <span className="kpi-stat-label">إجمالي السطور</span>
                <span className="kpi-stat-val num">{formatInt(analytics.totalItemCount)}</span>
              </div>
              <div className="kpi-stat">
                <span className="kpi-stat-label">متوسط المبيعات اليومي</span>
                <span className="kpi-stat-val">
                  <span className="num">{formatMoney(analytics.totalAvgDailySales)}</span> {CURRENCY_LABEL}
                </span>
              </div>
              <div className="kpi-stat">
                <span className="kpi-stat-label">يكفي تقريبًا</span>
                <span className="kpi-stat-val" style={{ color: 'var(--brand)' }}>
                  {analytics.totalDaysCoverage !== null ? (
                    <>
                      <span className="num">{analytics.totalDaysCoverage.toFixed(1)}</span> يوم
                    </>
                  ) : (
                    '—'
                  )}
                </span>
              </div>
            </div>
          </article>
        </div>

        <div className="info-strip">
          <Clock size={16} style={{ flexShrink: 0 }} />
          <span>
            ملاحظة محاسبية: «كم يوم يكفي المخزون» محسوب بقسمة <strong>قيمة المخزون بالتكلفة ÷ متوسط المبيعات اليومية (شاملة الضريبة)</strong> كمؤشر تغطية سريع ومباشر من الملفات المتاحة.
          </span>
        </div>
      </section>

      {/* Branch Filter */}
      <div className="filter-bar">
        <div className="field">
          <span className="field-label">تصفية الشاشة حسب الفرع</span>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${branchFilter === 'all' ? 'active' : ''}`}
              onClick={() => setBranchFilter('all')}
            >
              الفرعين معًا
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
      </div>

      {/* 2. Category Breakdown */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">توزيع المخزون حسب الفئة</h2>
              <p className="card-subtitle">نسبة كل فئة من إجمالي قيمة التكلفة</p>
            </div>
          </div>
          <CategoryDonutChart categories={activeCategories} theme={theme} />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">تفاصيل الفئات</h2>
              <p className="card-subtitle">الاسم العربي مع الاسم الإنجليزي الأصلي</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table compact">
              <thead>
                <tr>
                  <th>الفئة</th>
                  <th className="cell-num">الوحدات</th>
                  <th className="cell-num">التكلفة ({CURRENCY_LABEL})</th>
                  <th className="cell-num">النسبة</th>
                </tr>
              </thead>
              <tbody>
                {activeCategories.map((c) => (
                  <tr key={c.categoryKey}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.arabicName}</div>
                      {c.originalName !== c.arabicName && (
                        <div className="text-muted" style={{ fontSize: '0.72rem', direction: 'ltr', textAlign: 'right' }}>
                          {c.originalName}
                        </div>
                      )}
                    </td>
                    <td className="cell-num num">{formatInt(c.units)}</td>
                    <td className="cell-num num">{formatMoney(c.costValue)}</td>
                    <td className="cell-num num">
                      <strong>{formatPct(c.sharePercent)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. Alerts: Expiry & Stagnant */}
      <div className="card">
        <div className="card-header">
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${alertTab === 'expiry' ? 'active' : ''}`}
              onClick={() => setAlertTab('expiry')}
            >
              قريب الانتهاء / منتهي ({formatInt(filteredExpiry.length)})
            </button>
            <button
              type="button"
              className={`segmented-btn ${alertTab === 'stagnant' ? 'active' : ''}`}
              onClick={() => setAlertTab('stagnant')}
            >
              الأصناف الراكدة ({formatInt(filteredStagnant.length)})
            </button>
          </div>

          {alertTab === 'stagnant' && (
            <div className="flex-row">
              <span className="text-muted" style={{ fontSize: '0.78rem' }}>بدون بيع منذ:</span>
              <select
                className="select"
                style={{ width: 'auto' }}
                value={stagnantDays}
                onChange={(e) => handleStagnantChange(Number(e.target.value))}
              >
                <option value={30}>30 يوم أو أكثر</option>
                <option value={60}>60 يوم أو أكثر</option>
                <option value={90}>90 يوم أو أكثر</option>
                <option value={120}>120 يوم أو أكثر</option>
              </select>
            </div>
          )}
        </div>

        {alertTab === 'expiry' ? (
          !analytics.hasExpiryData ? (
            <div className="empty-state" style={{ padding: '22px 12px' }}>
              <AlertCircle size={24} style={{ color: 'var(--text-muted)' }} />
              <p>لم يتضمن ملف المخزون عمود «تاريخ الانتهاء». عند إضافته ستظهر تنبيهات الصلاحية تلقائيًا هنا.</p>
            </div>
          ) : filteredExpiry.length === 0 ? (
            <div className="empty-state" style={{ padding: '22px 12px' }}>
              <p>ممتاز! لا توجد أصناف منتهية أو قريبة من الانتهاء (خلال 180 يومًا).</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>الصنف</th>
                    <th>الفرع</th>
                    <th className="cell-num">الكمية</th>
                    <th className="cell-num">التكلفة</th>
                    <th>تاريخ الانتهاء</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpiry.slice(0, 60).map((e) => (
                    <tr key={e.item.id}>
                      <td>
                        <strong>{e.item.itemName}</strong>
                      </td>
                      <td>
                        <span className={`badge ${e.item.branchId === 'branch1' ? 'badge-b1' : 'badge-b2'}`}>
                          {BRANCH_META[e.item.branchId].name}
                        </span>
                      </td>
                      <td className="cell-num num">{formatInt(e.item.qtyOnHand)}</td>
                      <td className="cell-num num">{formatMoney(e.item.costValue)}</td>
                      <td>{formatDateAr(e.item.expiryDate)}</td>
                      <td>
                        {e.status === 'expired' && (
                          <span className="badge badge-negative">منتهي منذ {Math.abs(e.daysToExpiry)} يوم</span>
                        )}
                        {e.status === 'critical30' && (
                          <span className="badge badge-negative">متبقٍ {e.daysToExpiry} يوم</span>
                        )}
                        {e.status === 'soon90' && (
                          <span className="badge badge-warning">متبقٍ {e.daysToExpiry} يوم</span>
                        )}
                        {e.status === 'watch180' && (
                          <span className="badge badge-neutral">متبقٍ {e.daysToExpiry} يوم</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !analytics.hasStagnantSource ? (
          <div className="empty-state" style={{ padding: '22px 12px' }}>
            <AlertCircle size={24} style={{ color: 'var(--text-muted)' }} />
            <p>
              لتفعيل تنبيه الأصناف الراكدة، أضف عمود «آخر تاريخ بيع» في ملف المخزون أو ارفع ملف مبيعات يحتوي على عمود «الصنف».
            </p>
          </div>
        ) : filteredStagnant.length === 0 ? (
          <div className="empty-state" style={{ padding: '22px 12px' }}>
            <p>لا توجد أصناف راكدة تجاوزت {stagnantDays} يومًا بدون بيع.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th>الفرع</th>
                  <th className="cell-num">الكمية</th>
                  <th className="cell-num">قيمة التكلفة ({CURRENCY_LABEL})</th>
                  <th>آخر بيع</th>
                  <th>المدة</th>
                </tr>
              </thead>
              <tbody>
                {filteredStagnant.slice(0, 60).map((e) => (
                  <tr key={e.item.id}>
                    <td>
                      <strong>{e.item.itemName}</strong>
                    </td>
                    <td>
                      <span className={`badge ${e.item.branchId === 'branch1' ? 'badge-b1' : 'badge-b2'}`}>
                        {BRANCH_META[e.item.branchId].name}
                      </span>
                    </td>
                    <td className="cell-num num">{formatInt(e.item.qtyOnHand)}</td>
                    <td className="cell-num num">{formatMoney(e.item.costValue)}</td>
                    <td>{e.item.lastSaleDate ? formatDateAr(e.item.lastSaleDate) : 'غير مسجل'}</td>
                    <td>
                      <span className="badge badge-warning">
                        {e.daysSinceLastSale !== null ? `${e.daysSinceLastSale} يوم` : `أكثر من ${stagnantDays} يوم`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Full Inventory Searchable Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">قائمة أصناف المخزون</h2>
            <p className="card-subtitle">عرض {Math.min(filteredItems.length, 100)} من أصل {formatInt(filteredItems.length)} سطر</p>
          </div>
          <div className="filter-group">
            <div style={{ position: 'relative', minWidth: 200 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                className="input"
                style={{ paddingRight: 32 }}
                placeholder="ابحث باسم الصنف أو الكود..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">جميع الفئات</option>
              {analytics.categoriesAll.map((c) => (
                <option key={c.categoryKey} value={c.categoryKey}>
                  {c.arabicName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>الصنف</th>
                <th>الفرع</th>
                <th>الفئة</th>
                <th className="cell-num">الكمية</th>
                <th className="cell-num">تكلفة الوحدة</th>
                <th className="cell-num">قيمة التكلفة</th>
                <th>الانتهاء</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.slice(0, 100).map((item) => {
                const cat = getCategoryMeta(item.categoryKey, item.categoryRaw)
                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.itemName}</div>
                      {item.sku && (
                        <div className="text-muted num" style={{ fontSize: '0.72rem' }}>
                          {item.sku}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${item.branchId === 'branch1' ? 'badge-b1' : 'badge-b2'}`}>
                        {BRANCH_META[item.branchId].shortName}
                      </span>
                    </td>
                    <td>
                      <div>{cat.arabic}</div>
                      {cat.original !== cat.arabic && (
                        <div className="text-muted" style={{ fontSize: '0.7rem', direction: 'ltr', textAlign: 'right' }}>
                          {cat.original}
                        </div>
                      )}
                    </td>
                    <td className="cell-num num">{formatInt(item.qtyOnHand)}</td>
                    <td className="cell-num num">{formatMoney(item.unitCost)}</td>
                    <td className="cell-num num">
                      <strong>{formatMoney(item.costValue)}</strong>
                    </td>
                    <td>{item.expiryDate ? formatDateAr(item.expiryDate) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
