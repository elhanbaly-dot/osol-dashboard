import { AlertTriangle, Trash2, Upload } from 'lucide-react'

export function DemoBanner({
  onDeleteDemo,
  onUploadSales,
}: {
  onDeleteDemo: () => void
  onUploadSales: () => void
}) {
  return (
    <div className="demo-banner no-print" role="status" aria-live="polite">
      <div className="demo-banner-info">
        <AlertTriangle size={19} className="demo-banner-icon" />
        <div>
          <div className="demo-banner-title">بيانات تجريبية للعرض فقط</div>
          <div>
            الأرقام المعروضة حاليًا هي بيانات تجريبية واقعية للتجربة، وليست مبيعات الصيدلية الفعلية. ارفع ملفات دوا تك أو احذف البيانات التجريبية للبدء.
          </div>
        </div>
      </div>
      <div className="demo-banner-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onUploadSales}>
          <Upload size={14} />
          رفع ملف حقيقي
        </button>
        <button type="button" className="btn btn-danger btn-sm" onClick={onDeleteDemo}>
          <Trash2 size={14} />
          حذف البيانات التجريبية
        </button>
      </div>
    </div>
  )
}
