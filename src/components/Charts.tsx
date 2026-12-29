import { useEffect, useRef } from 'react'
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js'
import { BRANCH_META, formatMoney, formatShortDateAr } from '../constants'
import type { CategoryBreakdown, DailyBranchPoint, PharmacistStats, ThemeMode } from '../types'

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
)

function getThemeColors(theme: ThemeMode) {
  const isDark = theme === 'dark'
  return {
    b1: isDark ? BRANCH_META.branch1.colorDark : BRANCH_META.branch1.colorLight,
    b2: isDark ? BRANCH_META.branch2.colorDark : BRANCH_META.branch2.colorLight,
    b1Fill: isDark ? 'rgba(43, 181, 154, 0.14)' : 'rgba(13, 122, 102, 0.10)',
    b2Fill: isDark ? 'rgba(98, 160, 232, 0.14)' : 'rgba(37, 99, 168, 0.09)',
    totalLine: isDark ? '#E7F0ED' : '#10201C',
    grid: isDark ? 'rgba(231, 240, 237, 0.08)' : 'rgba(16, 32, 28, 0.07)',
    text: isDark ? '#9CB2AC' : '#485E58',
    tooltipBg: isDark ? '#1B2D2A' : '#10201C',
    tooltipText: '#FFFFFF',
    positive: isDark ? '#3CC885' : '#137A4B',
    negative: isDark ? '#EF7066' : '#B83A30',
    font: "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif",
  }
}

function useChartInstance(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  buildConfig: () => ChartConfiguration,
  deps: unknown[],
) {
  const chartRef = useRef<Chart | null>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (chartRef.current) {
      chartRef.current.destroy()
      chartRef.current = null
    }
    const config = buildConfig()
    chartRef.current = new Chart(canvas, config)
    return () => {
      chartRef.current?.destroy()
      chartRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

// ============================================================
// 30-Day Daily Sales Chart (Line / Bar / Stacked)
// ============================================================

export function DailySalesChart({
  series,
  mode,
  theme,
  highlightBranch = 'total',
  highDate,
  lowDate,
}: {
  series: DailyBranchPoint[]
  mode: 'line' | 'bar' | 'stacked'
  theme: ThemeMode
  highlightBranch?: 'total' | 'branch1' | 'branch2'
  highDate?: string | null
  lowDate?: string | null
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useChartInstance(
    canvasRef,
    () => {
      const c = getThemeColors(theme)
      const labels = series.map((d) => formatShortDateAr(d.businessDate))

      const pointRadiusFor = (field: 'branch1' | 'branch2') =>
        series.map((d) => {
          const isExt =
            (highlightBranch === field || highlightBranch === 'total') &&
            (d.businessDate === highDate || d.businessDate === lowDate)
          return isExt ? 6 : 2.5
        })

      const pointBgFor = (baseColor: string, field: 'branch1' | 'branch2') =>
        series.map((d) => {
          if (highlightBranch === field) {
            if (d.businessDate === highDate) return c.positive
            if (d.businessDate === lowDate) return c.negative
          }
          return baseColor
        })

      const datasets =
        mode === 'line'
          ? [
              {
                label: 'الفرع الأول',
                data: series.map((d) => d.branch1Sales),
                borderColor: c.b1,
                backgroundColor: c.b1Fill,
                borderWidth: 2.4,
                tension: 0.32,
                fill: true,
                pointRadius: pointRadiusFor('branch1'),
                pointHoverRadius: 6,
                pointBackgroundColor: pointBgFor(c.b1, 'branch1'),
              },
              {
                label: 'الفرع الثاني',
                data: series.map((d) => d.branch2Sales),
                borderColor: c.b2,
                backgroundColor: c.b2Fill,
                borderWidth: 2.4,
                tension: 0.32,
                fill: true,
                pointRadius: pointRadiusFor('branch2'),
                pointHoverRadius: 6,
                pointBackgroundColor: pointBgFor(c.b2, 'branch2'),
              },
            ]
          : [
              {
                label: 'الفرع الأول',
                data: series.map((d) => d.branch1Sales),
                backgroundColor: series.map((d) =>
                  mode === 'stacked' && d.businessDate === highDate
                    ? c.positive
                    : mode === 'stacked' && d.businessDate === lowDate
                      ? c.negative
                      : c.b1,
                ),
                borderRadius: mode === 'stacked' ? 4 : 5,
                maxBarThickness: 22,
              },
              {
                label: 'الفرع الثاني',
                data: series.map((d) => d.branch2Sales),
                backgroundColor: c.b2,
                borderRadius: mode === 'stacked' ? 4 : 5,
                maxBarThickness: 22,
              },
            ]

      return {
        type: mode === 'line' ? 'line' : 'bar',
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'top',
              align: 'start',
              rtl: true,
              labels: {
                color: c.text,
                font: { family: c.font, size: 12, weight: 600 },
                boxWidth: 11,
                boxHeight: 11,
                usePointStyle: true,
                pointStyle: 'circle',
                padding: 14,
              },
            },
            tooltip: {
              rtl: true,
              backgroundColor: c.tooltipBg,
              titleColor: c.tooltipText,
              bodyColor: c.tooltipText,
              titleFont: { family: c.font, size: 12, weight: 700 },
              bodyFont: { family: c.font, size: 12 },
              padding: 11,
              cornerRadius: 10,
              callbacks: {
                title: (items) => {
                  const idx = items[0]?.dataIndex ?? 0
                  const d = series[idx]
                  if (!d) return ''
                  const tags: string[] = []
                  if (d.businessDate === highDate) tags.push('أعلى يوم')
                  if (d.businessDate === lowDate) tags.push('أقل يوم')
                  if (d.isPartial) tags.push('يوم غير مكتمل')
                  return `${d.businessDate}${tags.length ? ` — ${tags.join('، ')}` : ''}`
                },
                label: (ctx) => {
                  const val = Number(ctx.parsed.y ?? 0)
                  return `${ctx.dataset.label}: ${formatMoney(val)} ر.س`
                },
                afterBody: (items) => {
                  const idx = items[0]?.dataIndex ?? 0
                  const d = series[idx]
                  if (!d) return []
                  return [
                    `إجمالي الفرعين: ${formatMoney(d.totalSales)} ر.س`,
                    `عدد الطلبات: ${d.totalOrders} (${d.branch1Orders} + ${d.branch2Orders})`,
                  ]
                },
              },
            },
          },
          scales: {
            x: {
              stacked: mode === 'stacked',
              grid: { display: false },
              ticks: {
                color: c.text,
                font: { family: c.font, size: 11 },
                maxRotation: 0,
                autoSkip: true,
                maxTicksLimit: 10,
              },
            },
            y: {
              stacked: mode === 'stacked',
              beginAtZero: true,
              grid: { color: c.grid },
              ticks: {
                color: c.text,
                font: { family: c.font, size: 11 },
                callback: (val) => `${Number(val).toLocaleString('en-US')}`,
              },
            },
          },
        },
      }
    },
    [series, mode, theme, highlightBranch, highDate, lowDate],
  )

  return (
    <div className="chart-container">
      <canvas ref={canvasRef} />
    </div>
  )
}

// ============================================================
// Pharmacists Horizontal Bar Chart
// ============================================================

export function PharmacistsChart({
  data,
  theme,
}: {
  data: PharmacistStats[]
  theme: ThemeMode
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useChartInstance(
    canvasRef,
    () => {
      const c = getThemeColors(theme)
      return {
        type: 'bar',
        data: {
          labels: data.map((p) => p.pharmacist),
          datasets: [
            {
              label: 'صافي المبيعات (ر.س)',
              data: data.map((p) => p.totalSales),
              backgroundColor: data.map((p) =>
                p.primaryBranch === 'branch1' ? c.b1 : c.b2,
              ),
              borderRadius: 8,
              maxBarThickness: 34,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              rtl: true,
              backgroundColor: c.tooltipBg,
              titleFont: { family: c.font, size: 12, weight: 700 },
              bodyFont: { family: c.font, size: 12 },
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                label: (ctx) => {
                  const p = data[ctx.dataIndex]
                  return [
                    `المبيعات: ${formatMoney(p.totalSales)} ر.س`,
                    `الطلبات: ${p.ordersCount} طلب`,
                    `متوسط اليوم: ${formatMoney(p.dailyAverage)} ر.س`,
                  ]
                },
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: c.grid },
              ticks: {
                color: c.text,
                font: { family: c.font, size: 11 },
                callback: (v) => Number(v).toLocaleString('en-US'),
              },
            },
            y: {
              grid: { display: false },
              ticks: {
                color: c.text,
                font: { family: c.font, size: 12, weight: 600 },
              },
            },
          },
        },
      }
    },
    [data, theme],
  )

  return (
    <div className="chart-container chart-container-sm">
      <canvas ref={canvasRef} />
    </div>
  )
}

// ============================================================
// Comparison Overlay Chart (Period A vs Period B or Branch 1 vs 2)
// ============================================================

export function ComparisonBarChart({
  labels,
  labelA,
  valuesA,
  colorA,
  labelB,
  valuesB,
  colorB,
  theme,
  asLine = false,
}: {
  labels: string[]
  labelA: string
  valuesA: number[]
  colorA?: string
  labelB: string
  valuesB: number[]
  colorB?: string
  theme: ThemeMode
  asLine?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useChartInstance(
    canvasRef,
    () => {
      const c = getThemeColors(theme)
      const colA = colorA ?? c.b1
      const colB = colorB ?? c.b2

      return {
        type: asLine ? 'line' : 'bar',
        data: {
          labels,
          datasets: [
            {
              label: labelA,
              data: valuesA,
              borderColor: colA,
              backgroundColor: asLine ? 'transparent' : colA,
              borderWidth: asLine ? 2.5 : 0,
              borderRadius: asLine ? 0 : 6,
              tension: 0.3,
              pointRadius: asLine ? 2.5 : 0,
              maxBarThickness: 28,
            },
            {
              label: labelB,
              data: valuesB,
              borderColor: colB,
              backgroundColor: asLine ? 'transparent' : colB,
              borderWidth: asLine ? 2.5 : 0,
              borderDash: asLine ? [5, 4] : undefined,
              borderRadius: asLine ? 0 : 6,
              tension: 0.3,
              pointRadius: asLine ? 2.5 : 0,
              maxBarThickness: 28,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'top',
              align: 'start',
              rtl: true,
              labels: {
                color: c.text,
                font: { family: c.font, size: 12, weight: 600 },
                usePointStyle: true,
                pointStyle: 'circle',
                padding: 14,
              },
            },
            tooltip: {
              rtl: true,
              backgroundColor: c.tooltipBg,
              titleFont: { family: c.font, size: 12, weight: 700 },
              bodyFont: { family: c.font, size: 12 },
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatMoney(Number(ctx.parsed.y ?? 0))} ر.س`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                color: c.text,
                font: { family: c.font, size: 11 },
                autoSkip: true,
                maxTicksLimit: 10,
              },
            },
            y: {
              beginAtZero: true,
              grid: { color: c.grid },
              ticks: {
                color: c.text,
                font: { family: c.font, size: 11 },
                callback: (v) => Number(v).toLocaleString('en-US'),
              },
            },
          },
        },
      }
    },
    [labels, labelA, valuesA, colorA, labelB, valuesB, colorB, theme, asLine],
  )

  return (
    <div className="chart-container chart-container-sm">
      <canvas ref={canvasRef} />
    </div>
  )
}

// ============================================================
// Inventory Category Donut Chart
// ============================================================

const DONUT_PALETTE = [
  '#0D7A66',
  '#2563A8',
  '#C26A3D',
  '#2F8F83',
  '#7B6D8D',
  '#4E7A9B',
  '#B48B3A',
  '#6C8480',
]

export function CategoryDonutChart({
  categories,
  theme,
}: {
  categories: CategoryBreakdown[]
  theme: ThemeMode
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useChartInstance(
    canvasRef,
    () => {
      const c = getThemeColors(theme)
      return {
        type: 'doughnut',
        data: {
          labels: categories.map((cat) => cat.arabicName),
          datasets: [
            {
              data: categories.map((cat) => cat.costValue),
              backgroundColor: categories.map((_, idx) => DONUT_PALETTE[idx % DONUT_PALETTE.length]),
              borderWidth: 2,
              borderColor: theme === 'dark' ? '#131F1D' : '#FFFFFF',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'bottom',
              rtl: true,
              labels: {
                color: c.text,
                font: { family: c.font, size: 11.5, weight: 600 },
                boxWidth: 10,
                boxHeight: 10,
                usePointStyle: true,
                padding: 12,
              },
            },
            tooltip: {
              rtl: true,
              backgroundColor: c.tooltipBg,
              titleFont: { family: c.font, size: 12, weight: 700 },
              bodyFont: { family: c.font, size: 12 },
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                label: (ctx) => {
                  const cat = categories[ctx.dataIndex]
                  return [
                    `${cat.arabicName} (${cat.originalName})`,
                    `القيمة: ${formatMoney(cat.costValue)} ر.س (${cat.sharePercent.toFixed(2)}%)`,
                    `الوحدات: ${cat.units.toLocaleString('en-US')}`,
                  ]
                },
              },
            },
          },
        },
      }
    },
    [categories, theme],
  )

  return (
    <div className="chart-container chart-container-donut">
      <canvas ref={canvasRef} />
    </div>
  )
}
