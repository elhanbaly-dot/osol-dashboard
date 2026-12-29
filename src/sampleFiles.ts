import * as XLSX from 'xlsx'
import { addDaysToKey, getCurrentBusinessDate } from './constants'

export function downloadSampleSalesExcel(): void {
  const biz = getCurrentBusinessDate()
  const yest = addDaysToKey(biz, -1)
  const twoDaysAgo = addDaysToKey(biz, -2)

  const rows = [
    {
      'التاريخ والوقت': `${twoDaysAgo} 09:15:20`,
      'نقطة البيع': 'OSOL 1 POS',
      الصيدلي: 'ضياء',
      'رقم الطلب': 'POS1-90001',
      'الإجمالي شامل الضريبة': 142.5,
      الصنف: 'بنادول إكسترا 24 قرص',
      'فئة المنتج': 'MEDICINE',
      الكمية: 2,
    },
    {
      'التاريخ والوقت': `${twoDaysAgo} 19:40:05`,
      'نقطة البيع': 'OSOL 1 POS',
      الصيدلي: 'عبدالله الجوهري',
      'رقم الطلب': 'POS1-90002',
      'الإجمالي شامل الضريبة': 285.75,
      الصنف: 'لاروش بوزيه أنثيليوس واقي شمس',
      'فئة المنتج': 'MEDICAL COSMOTICS',
      الكمية: 1,
    },
    {
      'التاريخ والوقت': `${yest} 01:22:10`,
      'نقطة البيع': 'OSOL 1 POS',
      الصيدلي: 'عبدالله الجوهري',
      'رقم الطلب': 'POS1-90003',
      'الإجمالي شامل الضريبة': 96.0,
      الصنف: 'حليب نان أوبتي برو 1 - 800 جم',
      'فئة المنتج': 'BABYFOOD',
      الكمية: 1,
    },
    {
      'التاريخ والوقت': `${yest} 02:10:45`,
      'نقطة البيع': 'OSOL 1 POS',
      الصيدلي: 'عبدالله الجوهري',
      'رقم الطلب': 'POS1-90004',
      'الإجمالي شامل الضريبة': -45.0,
      الصنف: 'مرتجع دواء',
      'فئة المنتج': 'MEDICINE',
      الكمية: -1,
    },
    {
      'التاريخ والوقت': `${yest} 10:05:30`,
      'نقطة البيع': 'OSOL 2 POS',
      الصيدلي: 'حسام',
      'رقم الطلب': 'POS2-80001',
      'الإجمالي شامل الضريبة': 198.25,
      الصنف: 'حفاضات بامبرز مقاس 4',
      'فئة المنتج': 'DIAPERS',
      الكمية: 2,
    },
    {
      'التاريخ والوقت': `${yest} 23:48:11`,
      'نقطة البيع': 'OSOL 2 POS',
      الصيدلي: 'حسام',
      'رقم الطلب': 'POS2-80002',
      'الإجمالي شامل الضريبة': 215.0,
      الصنف: 'جهاز قياس ضغط الدم أومرون M2',
      'فئة المنتج': 'MEDICAL SUPPLIES AND TOOLS',
      الكمية: 1,
    },
  ]

  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = [
    { wch: 22 },
    { wch: 15 },
    { wch: 18 },
    { wch: 15 },
    { wch: 20 },
    { wch: 30 },
    { wch: 26 },
    { wch: 10 },
  ]
  const wb = XLSX.utils.book_new()
  wb.Workbook = { Views: [{ RTL: true }] }
  XLSX.utils.book_append_sheet(wb, ws, 'مبيعات نقاط البيع')
  XLSX.writeFile(wb, 'نموذج_مبيعات_اصول_الدواء.xlsx')
}

export function downloadSampleInventoryExcel(): void {
  const biz = getCurrentBusinessDate()
  const rows = [
    {
      الفرع: 'OSOL 1 POS',
      الصنف: 'بنادول إكسترا 24 قرص',
      الكود: 'MED-1001',
      'فئة المنتج': 'MEDICINE',
      'الكمية في اليد': 45,
      'قيمة التكلفة': 369.0,
      'تاريخ الانتهاء': addDaysToKey(biz, 22),
      'آخر تاريخ بيع': addDaysToKey(biz, -2),
    },
    {
      الفرع: 'OSOL 1 POS',
      الصنف: 'سيرافي غسول مرطب 236 مل',
      الكود: 'MCO-2001',
      'فئة المنتج': 'MEDICAL COSMOTICS',
      'الكمية في اليد': 18,
      'قيمة التكلفة': 963.0,
      'تاريخ الانتهاء': addDaysToKey(biz, 240),
      'آخر تاريخ بيع': addDaysToKey(biz, -5),
    },
    {
      الفرع: 'OSOL 1 POS',
      الصنف: 'غارنييه ميسيلار 400 مل',
      الكود: 'COS-3001',
      'فئة المنتج': 'COSMETICS',
      'الكمية في اليد': 20,
      'قيمة التكلفة': 460.0,
      'تاريخ الانتهاء': addDaysToKey(biz, 320),
      'آخر تاريخ بيع': addDaysToKey(biz, -95),
    },
    {
      الفرع: 'OSOL 2 POS',
      الصنف: 'حليب نان أوبتي برو 1 - 800 جم',
      الكود: 'BBY-4001',
      'فئة المنتج': 'BABYFOOD',
      'الكمية في اليد': 24,
      'قيمة التكلفة': 1896.0,
      'تاريخ الانتهاء': addDaysToKey(biz, 180),
      'آخر تاريخ بيع': addDaysToKey(biz, -1),
    },
    {
      الفرع: 'OSOL 2 POS',
      الصنف: 'حفاضات بامبرز عناية مميزة مقاس 3',
      الكود: 'DIA-5001',
      'فئة المنتج': 'DIAPERS',
      'الكمية في اليد': 16,
      'قيمة التكلفة': 1072.0,
      'تاريخ الانتهاء': addDaysToKey(biz, 410),
      'آخر تاريخ بيع': addDaysToKey(biz, -3),
    },
    {
      الفرع: 'OSOL 2 POS',
      الصنف: 'جهاز قياس ضغط الدم أومرون M2',
      الكود: 'SUP-6001',
      'فئة المنتج': 'MEDICAL SUPPLIES AND TOOLS',
      'الكمية في اليد': 7,
      'قيمة التكلفة': 1106.0,
      'تاريخ الانتهاء': '',
      'آخر تاريخ بيع': addDaysToKey(biz, -12),
    },
  ]

  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = [
    { wch: 15 },
    { wch: 30 },
    { wch: 12 },
    { wch: 26 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
  ]
  const wb = XLSX.utils.book_new()
  wb.Workbook = { Views: [{ RTL: true }] }
  XLSX.utils.book_append_sheet(wb, ws, 'المخزون')
  XLSX.writeFile(wb, 'نموذج_مخزون_اصول_الدواء.xlsx')
}
