import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react'
import { formatInt, formatRangeAr } from '../constants'
import { saveCustomBranchAliases, saveMappingPreset } from '../db'
import {
  autoDetectInventoryMapping,
  autoDetectSalesMapping,
  collectUnrecognizedBranches,
  extractSheetData,
  isMappingComplete,
  normalizeInventoryRows,
  normalizeSalesRows,
  readSpreadsheetFile,
  type ParsedWorkbook,
  type SheetData,
} from '../parser'
import { downloadSampleInventoryExcel, downloadSampleSalesExcel } from '../sampleFiles'
import type {
  BranchId,
  ImportSummary,
  InventoryColumnMapping,
  InventoryItem,
  SalesColumnMapping,
  SalesRecord,
  UploadKind,
} from '../types'

interface UploadModalProps {
  open: boolean
  initialKind: UploadKind
  isDemoActive: boolean
  onClose: () => void
  onImportSales: (
    records: SalesRecord[],
    mode: 'merge' | 'replace',
    fileName: string,
    summary: ImportSummary,
  ) => void
  onImportInventory: (
    items: InventoryItem[],
    mode: 'merge' | 'replace',
    fileName: string,
    summary: ImportSummary,
  ) => void
}

function getSampleValues(rows: Record<string, unknown>[], col: string): string {
  if (!col) return ''
  const vals = rows
    .slice(0, 3)
    .map((r) => String(r[col] ?? '').trim())
    .filter(Boolean)
  return vals.length ? vals.join(' · ') : '—'
}

export function UploadModal({
  open,
  initialKind,
  isDemoActive,
  onClose,
  onImportSales,
  onImportInventory,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [kind, setKind] = useState<UploadKind>(initialKind)
  const [step, setStep] = useState<'pick' | 'map' | 'done'>('pick')
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const [workbookData, setWorkbookData] = useState<ParsedWorkbook | null>(null)
  const [selectedSheet, setSelectedSheet] = useState('')
  const [sheetData, setSheetData] = useState<SheetData | null>(null)

  const [salesMapping, setSalesMapping] = useState<SalesColumnMapping>({
    datetime: '',
    dateOnly: '',
    timeOnly: '',
    branch: '',
    pharmacist: '',
    orderId: '',
    totalInclVat: '',
    itemName: '',
    category: '',
    qty: '',
    statusOrType: '',
  })

  const [invMapping, setInvMapping] = useState<InventoryColumnMapping>({
    branch: '',
    itemName: '',
    sku: '',
    category: '',
    qtyOnHand: '',
    costValue: '',
    costMode: 'total',
    expiryDate: '',
    lastSaleDate: '',
  })

  const [usedPreset, setUsedPreset] = useState(false)
  const [savePreset, setSavePreset] = useState(true)
  const [mode, setMode] = useState<'merge' | 'replace'>('replace')
  const [branchOverrides, setBranchOverrides] = useState<Record<string, BranchId>>({})
  const [accountingAck, setAccountingAck] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  useEffect(() => {
    if (open) {
      setKind(initialKind)
      setStep('pick')
      setError(null)
      setWorkbookData(null)
      setSheetData(null)
      setSelectedSheet('')
      setUsedPreset(false)
      setBranchOverrides({})
      setAccountingAck(false)
      setSummary(null)
      setMode(isDemoActive || initialKind === 'inventory' ? 'replace' : 'merge')
    }
  }, [open, initialKind, isDemoActive])

  const loadSheet = (wb: ParsedWorkbook, sheetName: string, targetKind: UploadKind) => {
    const extracted = extractSheetData(wb, sheetName)
    setSelectedSheet(sheetName)
    setSheetData(extracted)
    setAccountingAck(false)
    setBranchOverrides({})

    if (extracted.rows.length === 0) {
      setError('هذه الورقة فارغة ولا تحتوي على صفوف بيانات.')
      return
    }
    setError(null)

    if (targetKind === 'sales') {
      const detected = autoDetectSalesMapping(extracted.headers, extracted.signature)
      setSalesMapping(detected.mapping)
      setUsedPreset(detected.fromPreset)
      if (Object.keys(detected.branchAliases).length) {
        setBranchOverrides(detected.branchAliases)
      }
    } else {
      const detected = autoDetectInventoryMapping(extracted.headers, extracted.signature)
      setInvMapping(detected.mapping)
      setUsedPreset(detected.fromPreset)
      if (Object.keys(detected.branchAliases).length) {
        setBranchOverrides(detected.branchAliases)
      }
    }
    setStep('map')
  }

  const handleFile = async (file: File) => {
    setError(null)
    setLoading(true)
    try {
      const parsed = await readSpreadsheetFile(file)
      if (parsed.sheetNames.length === 0) {
        setError('الملف لا يحتوي على أي أوراق عمل قابلة للقراءة.')
        return
      }
      setWorkbookData(parsed)
      loadSheet(parsed, parsed.sheetNames[0], kind)
    } catch {
      setError('تعذّر قراءة الملف. تأكد من أنه ملف Excel (.xlsx / .xls) أو CSV صالح.')
    } finally {
      setLoading(false)
    }
  }

  const unrecognizedBranches = useMemo(() => {
    if (!sheetData) return []
    const col = kind === 'sales' ? salesMapping.branch : invMapping.branch
    return collectUnrecognizedBranches(sheetData.rows, col, branchOverrides)
  }, [sheetData, kind, salesMapping.branch, invMapping.branch, branchOverrides])

  const mappingReady = isMappingComplete(kind, kind === 'sales' ? salesMapping : invMapping)
  const blockedByAccounting = Boolean(kind === 'sales' && sheetData?.accountingWarning && !accountingAck)

  const handleConfirmImport = () => {
    if (!sheetData || !workbookData) return
    setError(null)

    if (Object.keys(branchOverrides).length > 0) {
      const lowerMap: Record<string, BranchId> = {}
      Object.entries(branchOverrides).forEach(([k, v]) => {
        lowerMap[k.toLowerCase().trim()] = v
      })
      saveCustomBranchAliases(lowerMap)
    }

    if (savePreset && sheetData.signature) {
      saveMappingPreset({
        kind,
        signature: sheetData.signature,
        headers: sheetData.headers,
        mapping: kind === 'sales' ? salesMapping : invMapping,
        branchAliases: branchOverrides,
        savedAt: new Date().toISOString(),
      })
    }

    if (kind === 'sales') {
      const { records, skippedRows, duplicatesRemoved } = normalizeSalesRows(
        sheetData.rows,
        salesMapping,
        workbookData.fileName,
        branchOverrides,
      )
      if (records.length === 0) {
        setError(
          'لم يُعثر على أي عملية مبيعات صالحة بعد الربط. راجع أعمدة التاريخ، الفرع، والإجمالي شامل الضريبة.',
        )
        return
      }
      const dates = records.map((r) => r.businessDate).sort()
      const returnsCount = records.filter((r) => r.isReturn).length
      const impSummary: ImportSummary = {
        kind: 'sales',
        fileName: workbookData.fileName,
        importedCount: records.length,
        duplicatesRemoved,
        skippedRows,
        returnsCount,
        dateRange: formatRangeAr(dates[0], dates[dates.length - 1]),
        mode: isDemoActive ? 'replace' : mode,
      }
      setSummary(impSummary)
      onImportSales(records, impSummary.mode, workbookData.fileName, impSummary)
      setStep('done')
    } else {
      const { items, skippedRows, duplicatesRemoved } = normalizeInventoryRows(
        sheetData.rows,
        invMapping,
        workbookData.fileName,
        branchOverrides,
      )
      if (items.length === 0) {
        setError(
          'لم يُعثر على أي صنف مخزون صالح بعد الربط. راجع أعمدة الفرع، الصنف، الكمية، وقيمة التكلفة.',
        )
        return
      }
      const impSummary: ImportSummary = {
        kind: 'inventory',
        fileName: workbookData.fileName,
        importedCount: items.length,
        duplicatesRemoved,
        skippedRows,
        returnsCount: 0,
        dateRange: null,
        mode,
      }
      setSummary(impSummary)
      onImportInventory(items, mode, workbookData.fileName, impSummary)
      setStep('done')
    }
  }

  if (!open) return null

  const headers = sheetData?.headers ?? []

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="upload-modal-title" className="modal-title">
              {kind === 'sales' ? 'رفع ملف مبيعات نقاط البيع (دوا تك)' : 'رفع ملف المخزون'}
            </h2>
            <p className="card-subtitle">
              تُحفظ البيانات محليًا في متصفحك فقط ولا تُرسل إلى أي جهة خارجية.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Kind Switcher */}
          {step === 'pick' && (
            <>
              <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                <button
                  type="button"
                  className={`segmented-btn ${kind === 'sales' ? 'active' : ''}`}
                  onClick={() => {
                    setKind('sales')
                    setMode(isDemoActive ? 'replace' : 'merge')
                  }}
                >
                  ملف مبيعات (POS)
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${kind === 'inventory' ? 'active' : ''}`}
                  onClick={() => {
                    setKind('inventory')
                    setMode('replace')
                  }}
                >
                  ملف مخزون
                </button>
              </div>

              {kind === 'sales' && (
                <div className="info-strip">
                  <ShieldAlert size={17} style={{ flexShrink: 0 }} />
                  <span>
                    ارفع ملف <strong>مبيعات نقاط البيع (POS)</strong> فقط، ولا تدمجه أبدًا مع فواتير المحاسبة.
                  </span>
                </div>
              )}

              <div
                className={`dropzone ${dragging ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  const file = e.dataTransfer.files?.[0]
                  if (file) handleFile(file)
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleFile(file)
                    e.target.value = ''
                  }}
                />
                <div className="empty-state-icon" style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}>
                  <Upload size={24} />
                </div>
                <strong style={{ fontSize: '0.96rem' }}>
                  {loading ? 'جارٍ قراءة الملف...' : 'اضغط لاختيار الملف أو اسحبه هنا'}
                </strong>
                <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                  يدعم Excel (.xlsx / .xls) و CSV (بترميز UTF-8 أو Windows-1256 العربي)
                </span>
              </div>

              <div className="flex-between" style={{ gap: 10 }}>
                <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                  تريد تجربة ملف جاهز مطابق للصيغة المتوقعة؟
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    kind === 'sales' ? downloadSampleSalesExcel() : downloadSampleInventoryExcel()
                  }
                >
                  <Download size={14} />
                  تحميل نموذج {kind === 'sales' ? 'مبيعات' : 'مخزون'} تجريبي
                </button>
              </div>
            </>
          )}

          {/* Step 2: Sheet + Column Mapping */}
          {step === 'map' && sheetData && workbookData && (
            <>
              <div className="flex-between" style={{ gap: 10 }}>
                <div className="flex-row">
                  <FileSpreadsheet size={18} style={{ color: 'var(--brand)' }} />
                  <strong style={{ fontSize: '0.9rem' }}>{workbookData.fileName}</strong>
                  <span className="badge badge-neutral">
                    {formatInt(sheetData.rows.length)} صف
                  </span>
                  {usedPreset && (
                    <span className="badge badge-positive">تم استخدام ربطك المحفوظ</span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setStep('pick')}
                >
                  تغيير الملف
                </button>
              </div>

              {/* Multi-sheet selector */}
              {workbookData.sheetNames.length > 1 && (
                <div className="field">
                  <label className="field-label">اختر ورقة العمل (Sheet)</label>
                  <select
                    className="select"
                    value={selectedSheet}
                    onChange={(e) => loadSheet(workbookData, e.target.value, kind)}
                  >
                    {workbookData.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Accounting Invoice Guard */}
              {kind === 'sales' && sheetData.accountingWarning && (
                <div className="danger-strip" style={{ flexDirection: 'column', gap: 10 }}>
                  <div className="flex-row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                    <ShieldAlert size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{sheetData.accountingWarning}</span>
                  </div>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: '0.82rem',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={accountingAck}
                      onChange={(e) => setAccountingAck(e.target.checked)}
                    />
                    أؤكد أن هذا الملف هو مبيعات نقاط البيع (POS) وليس فواتير محاسبية مكررة
                  </label>
                </div>
              )}

              {/* Mapping Fields */}
              {kind === 'sales' ? (
                <div className="mapping-grid">
                  <MapSelect
                    label="التاريخ أو التاريخ والوقت *"
                    value={salesMapping.datetime || salesMapping.dateOnly}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) =>
                      setSalesMapping((m) => ({ ...m, datetime: val, dateOnly: val }))
                    }
                  />
                  <MapSelect
                    label="الوقت (إذا كان في عمود منفصل)"
                    value={salesMapping.timeOnly}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, timeOnly: val }))}
                  />
                  <MapSelect
                    label="الفرع أو نقطة البيع *"
                    value={salesMapping.branch}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, branch: val }))}
                  />
                  <MapSelect
                    label="الصيدلي"
                    value={salesMapping.pharmacist}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, pharmacist: val }))}
                  />
                  <MapSelect
                    label="رقم الطلب / الإيصال"
                    value={salesMapping.orderId}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, orderId: val }))}
                  />
                  <MapSelect
                    label="الإجمالي شامل الضريبة (ر.س) *"
                    value={salesMapping.totalInclVat}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, totalInclVat: val }))}
                  />
                  <MapSelect
                    label="الصنف (اختياري — يفيد في الراكد)"
                    value={salesMapping.itemName}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, itemName: val }))}
                  />
                  <MapSelect
                    label="فئة المنتج (اختياري)"
                    value={salesMapping.category}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, category: val }))}
                  />
                  <MapSelect
                    label="الكمية (اختياري)"
                    value={salesMapping.qty}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, qty: val }))}
                  />
                  <MapSelect
                    label="نوع العملية / الحالة (اختياري للمرتجعات)"
                    value={salesMapping.statusOrType}
                    headers={headers}
                    rows={sheetData.rows}
                    onChange={(val) => setSalesMapping((m) => ({ ...m, statusOrType: val }))}
                  />
                </div>
              ) : (
                <>
                  <div className="mapping-grid">
                    <MapSelect
                      label="الفرع أو نقطة البيع *"
                      value={invMapping.branch}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, branch: val }))}
                    />
                    <MapSelect
                      label="الصنف *"
                      value={invMapping.itemName}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, itemName: val }))}
                    />
                    <MapSelect
                      label="الكود / الباركود (اختياري)"
                      value={invMapping.sku}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, sku: val }))}
                    />
                    <MapSelect
                      label="فئة المنتج"
                      value={invMapping.category}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, category: val }))}
                    />
                    <MapSelect
                      label="الكمية في اليد *"
                      value={invMapping.qtyOnHand}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, qtyOnHand: val }))}
                    />
                    <MapSelect
                      label="قيمة التكلفة *"
                      value={invMapping.costValue}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, costValue: val }))}
                    />
                    <div className="field">
                      <label className="field-label">طبيعة عمود التكلفة</label>
                      <select
                        className="select"
                        value={invMapping.costMode}
                        onChange={(e) =>
                          setInvMapping((m) => ({
                            ...m,
                            costMode: e.target.value as 'total' | 'unit',
                          }))
                        }
                      >
                        <option value="total">إجمالي قيمة التكلفة للرصيد</option>
                        <option value="unit">تكلفة الوحدة الواحدة (تُضرب في الكمية)</option>
                      </select>
                    </div>
                    <MapSelect
                      label="تاريخ الانتهاء (اختياري)"
                      value={invMapping.expiryDate}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, expiryDate: val }))}
                    />
                    <MapSelect
                      label="آخر تاريخ بيع (اختياري للراكد)"
                      value={invMapping.lastSaleDate}
                      headers={headers}
                      rows={sheetData.rows}
                      onChange={(val) => setInvMapping((m) => ({ ...m, lastSaleDate: val }))}
                    />
                  </div>
                </>
              )}

              {/* Unrecognized Branch Alias Mapping */}
              {unrecognizedBranches.length > 0 && (
                <div className="warning-strip" style={{ flexDirection: 'column', gap: 10 }}>
                  <div className="flex-row">
                    <AlertTriangle size={17} style={{ color: 'var(--warning)' }} />
                    <strong>أسماء فروع جديدة تحتاج ربطًا:</strong>
                  </div>
                  <div className="mapping-grid" style={{ width: '100%' }}>
                    {unrecognizedBranches.map((rawName) => (
                      <div key={rawName} className="field">
                        <label className="field-label">{rawName}</label>
                        <select
                          className="select"
                          value={branchOverrides[rawName] ?? ''}
                          onChange={(e) => {
                            const val = e.target.value as BranchId | ''
                            setBranchOverrides((prev) => {
                              const next = { ...prev }
                              if (val) next[rawName] = val
                              else delete next[rawName]
                              return next
                            })
                          }}
                        >
                          <option value="">اختر الفرع المناسب...</option>
                          <option value="branch1">الفرع الأول (OSOL 1 POS)</option>
                          <option value="branch2">الفرع الثاني (OSOL 2 POS)</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Import Options */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-alt)',
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={savePreset}
                    onChange={(e) => setSavePreset(e.target.checked)}
                  />
                  حفظ ربط الأعمدة تلقائيًا للمرات القادمة
                </label>

                {!isDemoActive && (
                  <div className="flex-row" style={{ gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="import-mode"
                        checked={mode === 'merge'}
                        onChange={() => setMode('merge')}
                      />
                      دمج مع البيانات الحالية (مع إزالة التكرار)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="import-mode"
                        checked={mode === 'replace'}
                        onChange={() => setMode('replace')}
                      />
                      استبدال البيانات بالكامل
                    </label>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Step 3: Done Summary */}
          {step === 'done' && summary && (
            <div className="empty-state" style={{ padding: '24px 12px' }}>
              <div
                className="empty-state-icon"
                style={{ background: 'var(--positive-soft)', color: 'var(--positive)' }}
              >
                <CheckCircle2 size={28} />
              </div>
              <h3>تم استيراد البيانات بنجاح وحفظها في المتصفح</h3>
              <p>
                الملف: <strong>{summary.fileName}</strong>
              </p>
              <div
                className="mapping-grid"
                style={{ width: '100%', maxWidth: 480, marginTop: 10, textAlign: 'right' }}
              >
                <div className="kpi-stat" style={{ padding: 12, borderRadius: 12, background: 'var(--bg-surface-alt)' }}>
                  <span className="kpi-stat-label">
                    {summary.kind === 'sales' ? 'العمليات المستوردة' : 'الأصناف المستوردة'}
                  </span>
                  <span className="kpi-stat-val num">{formatInt(summary.importedCount)}</span>
                </div>
                <div className="kpi-stat" style={{ padding: 12, borderRadius: 12, background: 'var(--bg-surface-alt)' }}>
                  <span className="kpi-stat-label">تكرار أُزيل تلقائيًا</span>
                  <span className="kpi-stat-val num">{formatInt(summary.duplicatesRemoved)}</span>
                </div>
                {summary.kind === 'sales' && (
                  <>
                    <div className="kpi-stat" style={{ padding: 12, borderRadius: 12, background: 'var(--bg-surface-alt)' }}>
                      <span className="kpi-stat-label">المرتجعات المكتشفة</span>
                      <span className="kpi-stat-val num">{formatInt(summary.returnsCount)}</span>
                    </div>
                    <div className="kpi-stat" style={{ padding: 12, borderRadius: 12, background: 'var(--bg-surface-alt)' }}>
                      <span className="kpi-stat-label">صفوف غير مكتملة تم تخطيها</span>
                      <span className="kpi-stat-val num">{formatInt(summary.skippedRows)}</span>
                    </div>
                  </>
                )}
              </div>
              {summary.dateRange && (
                <div className="badge badge-positive" style={{ marginTop: 6 }}>
                  {summary.dateRange}
                </div>
              )}
            </div>
          )}

          {error && <div className="danger-strip">{error}</div>}
        </div>

        <div className="modal-footer">
          {step === 'map' && (
            <>
              <button type="button" className="btn" onClick={onClose}>
                إلغاء
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!mappingReady || blockedByAccounting}
                onClick={handleConfirmImport}
              >
                استيراد وحفظ البيانات
              </button>
            </>
          )}
          {step === 'pick' && (
            <button type="button" className="btn" onClick={onClose}>
              إغلاق
            </button>
          )}
          {step === 'done' && (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              عرض لوحة المتابعة
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function MapSelect({
  label,
  value,
  headers,
  rows,
  onChange,
}: {
  label: string
  value: string
  headers: string[]
  rows: Record<string, unknown>[]
  onChange: (val: string) => void
}) {
  return (
    <div className="field">
      <label className="field-label">{label}</label>
      <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— غير محدد —</option>
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      {value && <span className="sample-preview">مثال: {getSampleValues(rows, value)}</span>}
    </div>
  )
}
