import {
  addDaysToKey,
  computeBusinessDate,
  getCurrentBusinessDate,
  normalizeCategory,
} from './constants'
import type { DatasetMeta, InventoryItem, SalesRecord } from './types'

/** Deterministic PRNG so demo numbers stay stable during a session */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface DemoCatalogItem {
  name: string
  sku: string
  category: string
  avgPrice: number
  unitCost: number
}

const CATALOG: DemoCatalogItem[] = [
  // MEDICINE
  { name: 'بنادول إكسترا 24 قرص', sku: 'MED-1001', category: 'MEDICINE', avgPrice: 11.5, unitCost: 8.2 },
  { name: 'أموكسيل 500 ملجم كبسولات', sku: 'MED-1002', category: 'MEDICINE', avgPrice: 28.0, unitCost: 20.5 },
  { name: 'أوميبرازول 20 ملجم', sku: 'MED-1003', category: 'MEDICINE', avgPrice: 44.5, unitCost: 32.0 },
  { name: 'فنتولين بخاخ 100 مكج', sku: 'MED-1004', category: 'MEDICINE', avgPrice: 21.75, unitCost: 16.4 },
  { name: 'جلوكوفاج 1000 ملجم', sku: 'MED-1005', category: 'MEDICINE', avgPrice: 36.25, unitCost: 27.1 },
  { name: 'كونكور 5 ملجم 30 قرص', sku: 'MED-1006', category: 'MEDICINE', avgPrice: 52.0, unitCost: 39.0 },
  { name: 'أدفيل كولد آند ساينس', sku: 'MED-1007', category: 'MEDICINE', avgPrice: 19.5, unitCost: 14.0 },
  { name: 'زيرتك 10 ملجم 20 قرص', sku: 'MED-1008', category: 'MEDICINE', avgPrice: 24.0, unitCost: 17.5 },
  { name: 'أوتريفين بخاخ أنف للبالغين', sku: 'MED-1009', category: 'MEDICINE', avgPrice: 17.25, unitCost: 12.6 },
  { name: 'نيكسيوم 40 ملجم 28 قرص', sku: 'MED-1010', category: 'MEDICINE', avgPrice: 98.5, unitCost: 76.0 },
  { name: 'أوجمنتين 1 جم 14 قرص', sku: 'MED-1011', category: 'MEDICINE', avgPrice: 74.0, unitCost: 56.5 },
  { name: 'ليبيتور 20 ملجم 30 قرص', sku: 'MED-1012', category: 'MEDICINE', avgPrice: 112.0, unitCost: 87.5 },
  { name: 'فولتارين جل 50 جم', sku: 'MED-1013', category: 'MEDICINE', avgPrice: 29.75, unitCost: 21.5 },
  { name: 'بيبانثين كريم 30 جم', sku: 'MED-1014', category: 'MEDICINE', avgPrice: 27.5, unitCost: 19.8 },
  { name: 'فيتامين د3 50000 وحدة', sku: 'MED-1015', category: 'MEDICINE', avgPrice: 48.0, unitCost: 33.0 },

  // MEDICAL COSMOTICS
  { name: 'سيرافي غسول مرطب 236 مل', sku: 'MCO-2001', category: 'MEDICAL COSMOTICS', avgPrice: 79.0, unitCost: 53.5 },
  { name: 'لاروش بوزيه أنثيليوس واقي شمس', sku: 'MCO-2002', category: 'MEDICAL COSMOTICS', avgPrice: 118.0, unitCost: 81.0 },
  { name: 'بيوديرما سينسيبيو H2O 500 مل', sku: 'MCO-2003', category: 'MEDICAL COSMOTICS', avgPrice: 94.0, unitCost: 64.0 },
  { name: 'فيشي ديركوس شامبو ضد القشرة', sku: 'MCO-2004', category: 'MEDICAL COSMOTICS', avgPrice: 86.5, unitCost: 58.0 },
  { name: 'يوسيرين يوريا كريم 100 مل', sku: 'MCO-2005', category: 'MEDICAL COSMOTICS', avgPrice: 92.0, unitCost: 62.5 },
  { name: 'أفين سيكالفات كريم مرمم', sku: 'MCO-2006', category: 'MEDICAL COSMOTICS', avgPrice: 76.0, unitCost: 51.0 },
  { name: 'كيو في كريم مرطب 500 جم', sku: 'MCO-2007', category: 'MEDICAL COSMOTICS', avgPrice: 109.0, unitCost: 75.5 },

  // COSMETICS
  { name: 'غارنييه ميسيلار 400 مل', sku: 'COS-3001', category: 'COSMETICS', avgPrice: 36.0, unitCost: 23.0 },
  { name: 'نيفيا سوفت كريم 200 مل', sku: 'COS-3002', category: 'COSMETICS', avgPrice: 22.5, unitCost: 14.5 },
  { name: 'لوريال سيروم هيالورونيك', sku: 'COS-3003', category: 'COSMETICS', avgPrice: 89.0, unitCost: 59.0 },
  { name: 'فازلين جلي أصلي 250 مل', sku: 'COS-3004', category: 'COSMETICS', avgPrice: 18.0, unitCost: 11.2 },
  { name: 'شامبو هيد آند شولدرز 400 مل', sku: 'COS-3005', category: 'COSMETICS', avgPrice: 24.5, unitCost: 16.0 },
  { name: 'لوشن جونسون للجسم 400 مل', sku: 'COS-3006', category: 'COSMETICS', avgPrice: 26.0, unitCost: 17.5 },

  // BABYFOOD
  { name: 'حليب نان أوبتي برو 1 - 800 جم', sku: 'BBY-4001', category: 'BABYFOOD', avgPrice: 96.0, unitCost: 79.0 },
  { name: 'حليب سيميلاك جولد 2 - 800 جم', sku: 'BBY-4002', category: 'BABYFOOD', avgPrice: 102.5, unitCost: 84.5 },
  { name: 'حليب أبتاميل 3 - 900 جم', sku: 'BBY-4003', category: 'BABYFOOD', avgPrice: 108.0, unitCost: 89.0 },
  { name: 'حليب بليميل بلس 1 - 800 جم', sku: 'BBY-4004', category: 'BABYFOOD', avgPrice: 93.0, unitCost: 75.5 },
  { name: 'سيريلاك قمح وحليب 400 جم', sku: 'BBY-4005', category: 'BABYFOOD', avgPrice: 25.5, unitCost: 19.5 },

  // DIAPERS
  { name: 'حفاضات بامبرز عناية مميزة مقاس 3', sku: 'DIA-5001', category: 'DIAPERS', avgPrice: 84.0, unitCost: 67.0 },
  { name: 'حفاضات بامبرز مقاس 4 عبوة اقتصادية', sku: 'DIA-5002', category: 'DIAPERS', avgPrice: 98.0, unitCost: 79.0 },
  { name: 'حفاضات بيبي جوي مقاس 2', sku: 'DIA-5003', category: 'DIAPERS', avgPrice: 68.5, unitCost: 53.5 },
  { name: 'حفاضات فاين بيبي مقاس 5', sku: 'DIA-5004', category: 'DIAPERS', avgPrice: 74.0, unitCost: 58.0 },
  { name: 'مناديل مبللة للأطفال 3 عبوات', sku: 'DIA-5005', category: 'DIAPERS', avgPrice: 29.0, unitCost: 19.0 },

  // MEDICAL SUPPLIES AND TOOLS
  { name: 'جهاز قياس ضغط الدم أومرون M2', sku: 'SUP-6001', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 215.0, unitCost: 158.0 },
  { name: 'جهاز قياس السكر أكيوتشيك أكتيف', sku: 'SUP-6002', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 145.0, unitCost: 108.0 },
  { name: 'شرائط قياس السكر 50 شريط', sku: 'SUP-6003', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 112.0, unitCost: 85.0 },
  { name: 'ميزان حرارة رقمي طبي', sku: 'SUP-6004', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 38.0, unitCost: 24.0 },
  { name: 'جهاز استنشاق بخار للأطفال', sku: 'SUP-6005', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 185.0, unitCost: 132.0 },
  { name: 'كمامات طبية علبة 50 حبة', sku: 'SUP-6006', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 19.0, unitCost: 11.5 },
  { name: 'لاصق جروح طبي مقاوم للماء', sku: 'SUP-6007', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 16.5, unitCost: 9.8 },
  { name: 'رباط ضاغط طبي 10 سم', sku: 'SUP-6008', category: 'MEDICAL SUPPLIES AND TOOLS', avgPrice: 14.0, unitCost: 8.2 },
]

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function generateDemoDataset(): {
  sales: SalesRecord[]
  inventory: InventoryItem[]
  meta: DatasetMeta
} {
  const rand = mulberry32(20261229)
  const currentBizDate = getCurrentBusinessDate()
  // Generate 42 completed business days ending yesterday (real clock)
  // so both MTD, Yesterday, Last Full Day, and 30-day charts are rich and accurate
  const lastFullDay = addDaysToKey(currentBizDate, -1)
  const totalDays = 42

  const sales: SalesRecord[] = []
  let orderCounter1 = 10420
  let orderCounter2 = 20810

  for (let i = totalDays - 1; i >= 0; i--) {
    const bizDate = addDaysToKey(lastFullDay, -i)
    const [y, m, d] = bizDate.split('-').map(Number)
    const dow = new Date(y, m - 1, d, 12, 0, 0).getDay()
    // Saudi weekend boost (Thu/Fri/Sat evening slightly stronger)
    const weekendFactor = dow === 4 || dow === 5 ? 1.18 : dow === 6 ? 1.09 : dow === 2 ? 0.91 : 1.0

    // Slight natural variance and realistic dip/peak days
    const specialWave = i === 6 ? 1.28 : i === 18 ? 0.78 : i === 25 ? 1.21 : 1.0

    // Simulate realistic shift swap on two specific days
    const swapDay1 = i === 5 // عبدالله took morning, ضياء took evening
    const swapDay2 = i === 14 // حسام covered a short evening in branch 1

    // -----------------------------------------
    // Branch 1 (OSOL 1 POS)
    // -----------------------------------------
    // Morning shift (06:00 - 15:59)
    const b1MorningOrders = Math.round((24 + rand() * 14) * weekendFactor * specialWave)
    const b1MorningPharma = swapDay1 ? 'عبدالله الجوهري' : 'ضياء'

    for (let o = 0; o < b1MorningOrders; o++) {
      orderCounter1++
      const hour = 6 + Math.floor(rand() * 10) // 6..15
      const minute = Math.floor(rand() * 60)
      const second = Math.floor(rand() * 60)
      const ts = `${bizDate}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
      const computedBiz = computeBusinessDate(y, m, d, hour)
      const item = CATALOG[Math.floor(rand() * CATALOG.length)]
      const basketMult = 1 + rand() * 2.1
      const rawTotal = round2(item.avgPrice * basketMult + rand() * 32)
      const isReturn = rand() < 0.028
      const total = isReturn ? -round2(Math.min(rawTotal, 95 + rand() * 60)) : rawTotal
      const catMeta = normalizeCategory(item.category)

      sales.push({
        id: `demo-b1-${orderCounter1}`,
        branchId: 'branch1',
        branchRaw: 'OSOL 1 POS',
        orderId: `POS1-${orderCounter1}`,
        timestamp: ts,
        businessDate: computedBiz,
        pharmacist: b1MorningPharma,
        totalInclVat: total,
        isReturn,
        itemName: item.name,
        categoryRaw: item.category,
        categoryKey: catMeta.key,
        qty: isReturn ? -1 : Math.max(1, Math.round(rand() * 2)),
        sourceFile: 'بيانات تجريبية',
      })
    }

    // Evening shift (16:00 - 02:59 next calendar day!)
    const b1EveningOrders = Math.round((36 + rand() * 18) * weekendFactor * specialWave)
    const b1EveningPharma = swapDay1 ? 'ضياء' : 'عبدالله الجوهري'

    for (let o = 0; o < b1EveningOrders; o++) {
      orderCounter1++
      // ~22% of evening orders happen after midnight (00:00 - 02:45) and belong to bizDate!
      const isPostMidnight = rand() < 0.22
      const calDate = isPostMidnight ? addDaysToKey(bizDate, 1) : bizDate
      const [cy, cm, cd] = calDate.split('-').map(Number)
      const hour = isPostMidnight ? Math.floor(rand() * 3) : 16 + Math.floor(rand() * 8) // 0..2 or 16..23
      const minute = isPostMidnight && hour === 2 ? Math.floor(rand() * 50) : Math.floor(rand() * 60)
      const second = Math.floor(rand() * 60)
      const ts = `${calDate}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
      const computedBiz = computeBusinessDate(cy, cm, cd, hour)
      const item = CATALOG[Math.floor(rand() * CATALOG.length)]
      const basketMult = 1.05 + rand() * 2.25
      const rawTotal = round2(item.avgPrice * basketMult + rand() * 44)
      const isReturn = rand() < 0.024
      const total = isReturn ? -round2(Math.min(rawTotal, 115 + rand() * 75)) : rawTotal
      const catMeta = normalizeCategory(item.category)
      const pharma = swapDay2 && o < 8 ? 'حسام' : b1EveningPharma

      sales.push({
        id: `demo-b1-${orderCounter1}`,
        branchId: 'branch1',
        branchRaw: 'OSOL 1 POS',
        orderId: `POS1-${orderCounter1}`,
        timestamp: ts,
        businessDate: computedBiz,
        pharmacist: pharma,
        totalInclVat: total,
        isReturn,
        itemName: item.name,
        categoryRaw: item.category,
        categoryKey: catMeta.key,
        qty: isReturn ? -1 : Math.max(1, Math.round(rand() * 3)),
        sourceFile: 'بيانات تجريبية',
      })
    }

    // -----------------------------------------
    // Branch 2 (OSOL 2 POS) — Hossam alone
    // -----------------------------------------
    // Opens ~8:30 AM, noon break (12:30 - 15:30), closes around midnight (~00:40)
    const b2Orders = Math.round((34 + rand() * 16) * weekendFactor * (i === 11 ? 1.24 : i === 22 ? 0.76 : 1.0))

    for (let o = 0; o < b2Orders; o++) {
      orderCounter2++
      const slot = rand()
      let isPostMidnight = false
      let hour = 9
      let minute = 0

      if (slot < 0.28) {
        // Morning 08:30 - 12:30
        hour = 8 + Math.floor(rand() * 4)
        minute = hour === 8 ? 30 + Math.floor(rand() * 30) : Math.floor(rand() * 60)
      } else if (slot < 0.92) {
        // Afternoon/Evening 16:00 - 23:59
        hour = 16 + Math.floor(rand() * 8)
        minute = Math.floor(rand() * 60)
      } else {
        // Just after midnight 00:00 - 00:55
        isPostMidnight = true
        hour = 0
        minute = Math.floor(rand() * 55)
      }

      const calDate = isPostMidnight ? addDaysToKey(bizDate, 1) : bizDate
      const [cy, cm, cd] = calDate.split('-').map(Number)
      const second = Math.floor(rand() * 60)
      const ts = `${calDate}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
      const computedBiz = computeBusinessDate(cy, cm, cd, hour)
      const item = CATALOG[Math.floor(rand() * CATALOG.length)]
      const basketMult = 1 + rand() * 2.0
      const rawTotal = round2(item.avgPrice * basketMult + rand() * 36)
      const isReturn = rand() < 0.025
      const total = isReturn ? -round2(Math.min(rawTotal, 90 + rand() * 55)) : rawTotal
      const catMeta = normalizeCategory(item.category)

      sales.push({
        id: `demo-b2-${orderCounter2}`,
        branchId: 'branch2',
        branchRaw: 'OSOL 2 POS',
        orderId: `POS2-${orderCounter2}`,
        timestamp: ts,
        businessDate: computedBiz,
        pharmacist: 'حسام',
        totalInclVat: total,
        isReturn,
        itemName: item.name,
        categoryRaw: item.category,
        categoryKey: catMeta.key,
        qty: isReturn ? -1 : Math.max(1, Math.round(rand() * 2)),
        sourceFile: 'بيانات تجريبية',
      })
    }
  }

  // Generate Inventory for both branches
  const inventory: InventoryItem[] = []
  CATALOG.forEach((item, idx) => {
    const catMeta = normalizeCategory(item.category)
    ;(['branch1', 'branch2'] as const).forEach((branchId) => {
      const baseQty =
        item.category === 'MEDICINE'
          ? 24 + Math.floor(rand() * 55)
          : item.category === 'DIAPERS'
            ? 14 + Math.floor(rand() * 28)
            : item.category === 'BABYFOOD'
              ? 18 + Math.floor(rand() * 30)
              : item.category === 'MEDICAL SUPPLIES AND TOOLS'
                ? 6 + Math.floor(rand() * 14)
                : 12 + Math.floor(rand() * 26)

      const qty = Math.round(baseQty * (branchId === 'branch1' ? 1.18 : 0.85))
      const unitCost = round2(item.unitCost * (0.97 + rand() * 0.06))
      const costValue = round2(qty * unitCost)

      // Realistic expiry spread including a few expired & near-expiry items
      let expiryOffset = 150 + Math.floor(rand() * 480)
      if (idx === 3 && branchId === 'branch1') expiryOffset = -8
      else if (idx === 7 && branchId === 'branch2') expiryOffset = 14
      else if (idx === 14 && branchId === 'branch1') expiryOffset = 22
      else if (idx === 29 && branchId === 'branch1') expiryOffset = 27
      else if (idx === 19 && branchId === 'branch2') expiryOffset = 48
      else if (idx === 24 && branchId === 'branch1') expiryOffset = 65
      else if (idx === 31 && branchId === 'branch2') expiryOffset = 82
      else if (idx === 40 && branchId === 'branch1') expiryOffset = 120
      else if (idx === 10 && branchId === 'branch2') expiryOffset = 145

      const expiryDate =
        item.category === 'MEDICAL SUPPLIES AND TOOLS' && idx >= 42
          ? undefined
          : addDaysToKey(currentBizDate, expiryOffset)

      // Realistic stagnant items (no sale for 65-140 days)
      let lastSaleOffset = -Math.floor(rand() * 14)
      if (idx === 21 && branchId === 'branch1') lastSaleOffset = -94
      else if (idx === 26 && branchId === 'branch2') lastSaleOffset = -112
      else if (idx === 38 && branchId === 'branch1') lastSaleOffset = -78
      else if (idx === 41 && branchId === 'branch2') lastSaleOffset = -126
      else if (idx === 12 && branchId === 'branch2') lastSaleOffset = -68
      else if (idx === 27 && branchId === 'branch1') lastSaleOffset = -73

      const lastSaleDate = addDaysToKey(currentBizDate, lastSaleOffset)

      inventory.push({
        id: `demo-inv-${branchId}-${item.sku}`,
        branchId,
        branchRaw: branchId === 'branch1' ? 'OSOL 1 POS' : 'OSOL 2 POS',
        itemName: item.name,
        sku: item.sku,
        categoryRaw: item.category,
        categoryKey: catMeta.key,
        qtyOnHand: qty,
        unitCost,
        costValue,
        expiryDate,
        lastSaleDate,
        sourceFile: 'بيانات تجريبية',
      })
    })
  })

  const meta: DatasetMeta = {
    isDemo: true,
    salesSourceFiles: ['بيانات تجريبية للعرض (42 يوم عمل)'],
    inventorySourceFiles: ['مخزون تجريبي للعرض (الفرعين)'],
    salesUpdatedAt: new Date().toISOString(),
    inventoryUpdatedAt: new Date().toISOString(),
    hasExpiryDates: true,
    hasInventoryLastSaleDate: true,
    hasSalesItemNames: true,
    salesRowCount: sales.length,
    inventoryRowCount: inventory.length,
  }

  return { sales, inventory, meta }
}
