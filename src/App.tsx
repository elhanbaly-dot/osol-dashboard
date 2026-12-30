import { useEffect, useState } from 'react'
import {
  FileText,
  Home,
  Moon,
  Package,
  Pill,
  Scale,
  Sun,
  Trash2,
  Upload,
  Users,
  TrendingUp,
} from 'lucide-react'
import { ConfirmModal } from './components/ConfirmModal'
import { DemoBanner } from './components/DemoBanner'
import { UploadModal } from './components/UploadModal'
import { APP_NAME, PHARMACY_LOCATION, formatInt } from './constants'
import {
  clearPersistedAll,
  loadPersistedData,
  loadTheme,
  savePersistedAll,
  savePersistedInventory,
  savePersistedSales,
  saveTheme,
} from './db'
import { generateDemoDataset } from './demoData'
import { mergeSalesRecords } from './parser'
import { ComparisonsScreen } from './screens/ComparisonsScreen'
import { HomeScreen } from './screens/HomeScreen'
import { InventoryScreen } from './screens/InventoryScreen'
import { PharmacistsScreen } from './screens/PharmacistsScreen'
import { ReportsScreen } from './screens/ReportsScreen'
import { ProfitabilityScreen } from './screens/ProfitabilityScreen'
import type {
  DatasetMeta,
  ImportSummary,
  InventoryItem,
  ProfitabilityData,
  SalesRecord,
  ScreenId,
  ThemeMode,
  UploadKind,
} from './types'

const DEMO_DISMISSED_KEY = 'osol_demo_dismissed_v1'

const NAV_ITEMS: { id: ScreenId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'pharmacists', label: 'الصيادلة', icon: Users },
  { id: 'comparisons', label: 'المقارنات', icon: Scale },
  { id: 'inventory', label: 'المخزون', icon: Package },
  { id: 'profitability', label: 'الربحية', icon: TrendingUp },
  { id: 'reports', label: 'التقارير', icon: FileText },
]

const EMPTY_META: DatasetMeta = {
  isDemo: false,
  salesSourceFiles: [],
  inventorySourceFiles: [],
  salesUpdatedAt: null,
  inventoryUpdatedAt: null,
  hasExpiryDates: false,
  hasInventoryLastSaleDate: false,
  hasSalesItemNames: false,
  salesRowCount: 0,
  inventoryRowCount: 0,
}

export function App() {
  const [screen, setScreen] = useState<ScreenId>('home')
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme())
  const [hydrated, setHydrated] = useState(false)

  const [sales, setSales] = useState<SalesRecord[]>([])
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [meta, setMeta] = useState<DatasetMeta>(EMPTY_META)
  const [profitability, setProfitability] = useState<ProfitabilityData | null>(null)

  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadKind, setUploadKind] = useState<UploadKind>('sales')
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null)

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    saveTheme(theme)
  }, [theme])

  // Hydrate from live data.json (updated daily from Dawatech), else IndexedDB, else demo
  useEffect(() => {
    let active = true
    fetch('./data.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((live) => {
        if (!active) return
        if (live && Array.isArray(live.sales) && live.sales.length > 0) {
          setSales(live.sales)
          setInventory(Array.isArray(live.inventory) ? live.inventory : [])
          setMeta(live.meta)
          setProfitability(live.profitability || null)
          savePersistedAll(live.sales, live.inventory || [], live.meta).catch(() => {})
          setHydrated(true)
          return
        }
        return loadPersistedData().then((stored) => {
      if (!active) return
      if (stored.meta && (stored.sales.length > 0 || stored.inventory.length > 0)) {
        setSales(stored.sales)
        setInventory(stored.inventory)
        setMeta(stored.meta)
      } else {
        let dismissed = false
        try {
          dismissed = localStorage.getItem(DEMO_DISMISSED_KEY) === '1'
        } catch {
          dismissed = false
        }
        if (!dismissed) {
          const demo = generateDemoDataset()
          setSales(demo.sales)
          setInventory(demo.inventory)
          setMeta(demo.meta)
        }
      }
          setHydrated(true)
        })
      })
    return () => {
      active = false
    }
  }, [])

  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ msg, type })
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr))
    }, 3400)
  }

  const openUpload = (kind: UploadKind) => {
    setUploadKind(kind)
    setUploadOpen(true)
  }

  const handleImportSales = (
    incoming: SalesRecord[],
    mode: 'merge' | 'replace',
    fileName: string,
    summary: ImportSummary,
  ) => {
    const shouldReplace = mode === 'replace' || meta.isDemo
    const nextSales = shouldReplace
      ? incoming
      : mergeSalesRecords(sales, incoming).merged

    const nextInventory = meta.isDemo ? [] : inventory
    const nextMeta: DatasetMeta = {
      ...meta,
      isDemo: false,
      salesSourceFiles: shouldReplace
        ? [fileName]
        : Array.from(new Set([...meta.salesSourceFiles.filter((f) => !f.includes('تجريب')), fileName])),
      inventorySourceFiles: meta.isDemo ? [] : meta.inventorySourceFiles,
      salesUpdatedAt: new Date().toISOString(),
      hasSalesItemNames: nextSales.some((r) => Boolean(r.itemName)),
      salesRowCount: nextSales.length,
      inventoryRowCount: nextInventory.length,
    }

    try {
      localStorage.removeItem(DEMO_DISMISSED_KEY)
    } catch {
      // ignore
    }

    setSales(nextSales)
    setInventory(nextInventory)
    setMeta(nextMeta)
    if (meta.isDemo) {
      savePersistedAll(nextSales, nextInventory, nextMeta).catch(() => {})
    } else {
      savePersistedSales(nextSales, nextMeta).catch(() => {})
    }
    notify(`تم استيراد ${formatInt(summary.importedCount)} عملية مبيعات بنجاح`, 'success')
  }

  const handleImportInventory = (
    incoming: InventoryItem[],
    mode: 'merge' | 'replace',
    fileName: string,
    summary: ImportSummary,
  ) => {
    const shouldReplace = mode === 'replace' || meta.isDemo
    const nextInventory = shouldReplace ? incoming : [...inventory, ...incoming]
    const nextSales = meta.isDemo ? [] : sales
    const nextMeta: DatasetMeta = {
      ...meta,
      isDemo: false,
      salesSourceFiles: meta.isDemo ? [] : meta.salesSourceFiles,
      inventorySourceFiles: shouldReplace
        ? [fileName]
        : Array.from(new Set([...meta.inventorySourceFiles.filter((f) => !f.includes('تجريب')), fileName])),
      inventoryUpdatedAt: new Date().toISOString(),
      hasExpiryDates: nextInventory.some((i) => Boolean(i.expiryDate)),
      hasInventoryLastSaleDate: nextInventory.some((i) => Boolean(i.lastSaleDate)),
      salesRowCount: nextSales.length,
      inventoryRowCount: nextInventory.length,
    }

    try {
      localStorage.removeItem(DEMO_DISMISSED_KEY)
    } catch {
      // ignore
    }

    setSales(nextSales)
    setInventory(nextInventory)
    setMeta(nextMeta)
    if (meta.isDemo) {
      savePersistedAll(nextSales, nextInventory, nextMeta).catch(() => {})
    } else {
      savePersistedInventory(nextInventory, nextMeta).catch(() => {})
    }
    notify(`تم استيراد ${formatInt(summary.importedCount)} صنف مخزون بنجاح`, 'success')
  }

  const handleClearAll = async () => {
    setConfirmClearOpen(false)
    const wasDemo = meta.isDemo
    setSales([])
    setInventory([])
    setMeta(EMPTY_META)
    try {
      localStorage.setItem(DEMO_DISMISSED_KEY, '1')
    } catch {
      // ignore
    }
    await clearPersistedAll().catch(() => {})
    notify(wasDemo ? 'تم حذف البيانات التجريبية — يمكنك الآن رفع ملفاتك الحقيقية' : 'تم مسح جميع البيانات المحفوظة محليًا', 'info')
  }

  const handleRestoreDemo = () => {
    const demo = generateDemoDataset()
    setSales(demo.sales)
    setInventory(demo.inventory)
    setMeta(demo.meta)
    try {
      localStorage.removeItem(DEMO_DISMISSED_KEY)
    } catch {
      // ignore
    }
    notify('تم تحميل البيانات التجريبية للعرض', 'info')
  }

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))

  const hasAnyData = sales.length > 0 || inventory.length > 0

  return (
    <div className="app-shell">
      {/* Toast Notifications */}
      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`} role="status">
            {toast.msg}
          </div>
        </div>
      )}

      {/* Mobile Header */}
      <header className="mobile-header no-print">
        <div className="brand-mark">
          <div className="brand-icon" aria-hidden="true">
            <Pill size={19} />
          </div>
          <div className="brand-text">
            <span className="brand-title">أصول الدواء</span>
            <span className="brand-sub">لوحة المتابعة · المجمعة</span>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openUpload('sales')}
          >
            <Upload size={14} />
            رفع
          </button>
        </div>
      </header>

      {/* Desktop Right-Side RTL Sidebar */}
      <aside className="desktop-sidebar no-print">
        <div className="sidebar-top">
          <div className="brand-mark sidebar-brand">
            <div className="brand-icon" aria-hidden="true">
              <Pill size={21} />
            </div>
            <div className="brand-text">
              <span className="brand-title">{APP_NAME}</span>
              <span className="brand-sub">{PHARMACY_LOCATION}</span>
            </div>
          </div>

          <nav className="sidebar-nav" aria-label="التنقل الرئيسي">
            <div className="sidebar-section-label">الشاشات</div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-nav-btn ${screen === item.id ? 'active' : ''}`}
                  onClick={() => setScreen(item.id)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          <div>
            <div className="sidebar-section-label">رفع الملفات (دوا تك)</div>
            <div className="sidebar-uploads">
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => openUpload('sales')}
              >
                <Upload size={16} />
                رفع ملف المبيعات
              </button>
              <button
                type="button"
                className="btn btn-soft btn-block"
                onClick={() => openUpload('inventory')}
              >
                <Package size={16} />
                رفع ملف المخزون
              </button>
            </div>
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-data-status">
            <strong>{meta.isDemo ? 'وضع البيانات التجريبية' : hasAnyData ? 'بيانات محفوظة محليًا' : 'لا توجد بيانات'}</strong>
            <div>المبيعات: <span className="num">{formatInt(sales.length)}</span> عملية</div>
            <div>المخزون: <span className="num">{formatInt(inventory.length)}</span> سطر</div>
          </div>

          <button type="button" className="btn btn-block" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            {theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
          </button>

          {hasAnyData ? (
            <button
              type="button"
              className="btn btn-danger btn-sm btn-block"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 size={14} />
              {meta.isDemo ? 'حذف البيانات التجريبية' : 'مسح البيانات المحفوظة'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-block"
              onClick={handleRestoreDemo}
            >
              تحميل بيانات تجريبية
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-area">
        {/* Mobile Quick Upload Bar */}
        <div className="quick-upload-bar no-print">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openUpload('sales')}>
            <Upload size={14} />
            رفع مبيعات POS
          </button>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => openUpload('inventory')}>
            <Package size={14} />
            رفع المخزون
          </button>
        </div>

        {/* Demo Banner */}
        {meta.isDemo && (
          <DemoBanner
            onDeleteDemo={() => setConfirmClearOpen(true)}
            onUploadSales={() => openUpload('sales')}
          />
        )}

        {!hydrated ? (
          <div className="card">
            <div className="empty-state">
              <p>جارٍ تحميل البيانات المحفوظة...</p>
            </div>
          </div>
        ) : !hasAnyData && screen !== 'inventory' ? (
          <div className="card">
            <div className="empty-state">
              <div className="empty-state-icon" style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}>
                <Upload size={26} />
              </div>
              <h3>ابدأ برفع ملفات دوا تك</h3>
              <p>
                لا توجد بيانات حاليًا. ارفع ملف مبيعات نقاط البيع (Excel أو CSV) أو ملف المخزون، أو حمّل البيانات التجريبية لاستكشاف اللوحة.
              </p>
              <div className="flex-row" style={{ justifyContent: 'center', marginTop: 6 }}>
                <button type="button" className="btn btn-primary" onClick={() => openUpload('sales')}>
                  <Upload size={15} />
                  رفع ملف المبيعات
                </button>
                <button type="button" className="btn btn-soft" onClick={() => openUpload('inventory')}>
                  <Package size={15} />
                  رفع ملف المخزون
                </button>
                <button type="button" className="btn" onClick={handleRestoreDemo}>
                  تجربة بيانات العرض
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {screen === 'home' && (
              <HomeScreen sales={sales} theme={theme} onUploadSales={() => openUpload('sales')} />
            )}
            {screen === 'pharmacists' && (
              <PharmacistsScreen sales={sales} theme={theme} />
            )}
            {screen === 'comparisons' && (
              <ComparisonsScreen sales={sales} theme={theme} />
            )}
            {screen === 'inventory' && (
              <InventoryScreen
                inventory={inventory}
                sales={sales}
                theme={theme}
                onUploadInventory={() => openUpload('inventory')}
              />
            )}
            {screen === 'profitability' && (<ProfitabilityScreen sales={sales} inventory={inventory} profitability={profitability} />)}
            {screen === 'reports' && (
              <ReportsScreen
                sales={sales}
                inventory={inventory}
                isDemo={meta.isDemo}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav no-print" aria-label="التنقل السفلي">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${screen === item.id ? 'active' : ''}`}
              onClick={() => setScreen(item.id)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Upload & Column Mapping Modal */}
      <UploadModal
        open={uploadOpen}
        initialKind={uploadKind}
        isDemoActive={meta.isDemo}
        onClose={() => setUploadOpen(false)}
        onImportSales={handleImportSales}
        onImportInventory={handleImportInventory}
      />

      {/* Confirm Delete / Clear Modal */}
      <ConfirmModal
        open={confirmClearOpen}
        title={meta.isDemo ? 'حذف البيانات التجريبية؟' : 'مسح جميع البيانات المحفوظة؟'}
        message={
          meta.isDemo
            ? 'سيتم إزالة جميع بيانات العرض التجريبية لتبدأ ببياناتك الحقيقية من ملفات دوا تك. يمكنك إعادة تحميلها لاحقًا إن رغبت.'
            : 'سيتم حذف جميع ملفات المبيعات والمخزون المحفوظة محليًا في هذا المتصفح نهائيًا. لا يمكن التراجع عن هذه الخطوة.'
        }
        confirmLabel={meta.isDemo ? 'نعم، احذف التجريبية' : 'نعم، امسح الكل'}
        onConfirm={handleClearAll}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  )
}

export default App
