'use client'

import { useMemo, useState, useEffect } from 'react'
import {
  Zap,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Activity,
  Minus,
  Download,
  BarChartHorizontal,
  Waves,
  Gauge,
  LayoutDashboard,
  Boxes,
  BarChart3,
  Factory,
  BellRing,
  FileBarChart,
  Settings2,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { formatDistanceToNow } from 'date-fns'
import { cn } from '@/lib/utils'
import { useIIoTStore } from '@/store/iiot'
import { PageHeader } from '@/shared/components/page-header'
import {
  ChartTooltip,
  AXIS_TICK_SM,
  AXIS_LINE,
  GRID_STROKE,
  LEGEND_STYLE,
  C_GREEN,
  C_CYAN,
  C_ORANGE,
  C_RED,
  C_YELLOW,
} from '@/shared/components/chart-utils'
import { exportCSV } from '@/shared/utils/export-csv'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'

// ─── PoEMS (Power & Energy Monitoring System) Tabs ──────────────────────────
import { useOverview } from '@/components/pems/use-pems-data'
import OverviewTab from '@/components/pems/overview-tab'
import AssetsTab from '@/components/pems/assets-tab'
import MetersTab from '@/components/pems/meters-tab'
import EnergyTab from '@/components/pems/energy-tab'
import ProductionTab from '@/components/pems/production-tab'
import AlarmsTab from '@/components/pems/alarms-tab'
import ReportsTab from '@/components/pems/reports-tab'

const POEMS_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'meters', label: 'Meters & SLD', icon: Gauge },
  { id: 'energy', label: 'Boundary Energy & Recon', icon: BarChart3 },
  { id: 'assets', label: 'Electrical Assets (71)', icon: Boxes },
  { id: 'production', label: 'Production & SEC', icon: Factory },
  { id: 'alarms', label: 'Meter Alarms', icon: BellRing },
  { id: 'reports', label: 'Energy Reports', icon: FileBarChart },
  { id: 'cost-pf', label: 'Cost & PF Analytics', icon: DollarSign },
] as const

export type PoemsTabId = (typeof POEMS_TABS)[number]['id']

// ─── PLN Indonesia Electricity Tariff Rules (Permen ESDM) ──────────────────
type PlnTariffCode = 'I-3/TM' | 'I-4/TT' | 'I-2/TR' | 'B-3/TM' | 'B-2/TR' | 'CUSTOM'

interface PlnTariffPreset {
  code: PlnTariffCode
  label: string
  category: string
  lwbpRate: number // Rp/kWh (22:00 - 17:00)
  hasWbp: boolean
  kFactor: number // WBP multiplier (17:00 - 22:00)
  kvarhRate: number // Rp/kVARh if PF < 0.85
  defaultKva: number
}

const PLN_TARIFF_PRESETS: Record<PlnTariffCode, PlnTariffPreset> = {
  'I-3/TM': {
    code: 'I-3/TM',
    label: 'I-3 / TM (> 200 kVA — Industri Menengah)',
    category: 'Industri TM',
    lwbpRate: 1035.78,
    hasWbp: true,
    kFactor: 1.5,
    kvarhRate: 1114.74,
    defaultKva: 1110,
  },
  'I-4/TT': {
    code: 'I-4/TT',
    label: 'I-4 / TT (>= 30.000 kVA — Industri Besar)',
    category: 'Industri TT',
    lwbpRate: 996.74,
    hasWbp: false,
    kFactor: 1.0,
    kvarhRate: 996.74,
    defaultKva: 30000,
  },
  'I-2/TR': {
    code: 'I-2/TR',
    label: 'I-2 / TR (14 kVA – 200 kVA — Industri Kecil)',
    category: 'Industri TR',
    lwbpRate: 1035.78,
    hasWbp: true,
    kFactor: 1.5,
    kvarhRate: 1114.74,
    defaultKva: 197,
  },
  'B-3/TM': {
    code: 'B-3/TM',
    label: 'B-3 / TM (> 200 kVA — Bisnis Besar)',
    category: 'Bisnis TM',
    lwbpRate: 1035.78,
    hasWbp: true,
    kFactor: 1.5,
    kvarhRate: 1114.74,
    defaultKva: 555,
  },
  'B-2/TR': {
    code: 'B-2/TR',
    label: 'B-2 / TR (6,6 kVA – 200 kVA — Bisnis)',
    category: 'Bisnis TR',
    lwbpRate: 1444.7,
    hasWbp: false,
    kFactor: 1.0,
    kvarhRate: 0,
    defaultKva: 105,
  },
  CUSTOM: {
    code: 'CUSTOM',
    label: 'Custom (Input Manual Tarif)',
    category: 'Custom',
    lwbpRate: 1100,
    hasWbp: true,
    kFactor: 1.5,
    kvarhRate: 1114.74,
    defaultKva: 1000,
  },
}

interface PlnCostConfig {
  tariffCode: PlnTariffCode
  contractKva: number
  lwbpRate: number
  hasWbp: boolean
  kFactor: number
  wbpSharePct: number // % of daily kWh consumed during WBP (17:00-22:00)
  ppjPct: number // Pajak Penerangan Jalan (%)
  kvarhRate: number // Rp/kVARh penalty when PF < 0.85
}

const DEFAULT_PLN_CONFIG: PlnCostConfig = {
  tariffCode: 'I-3/TM',
  contractKva: 1110,
  lwbpRate: 1035.78,
  hasWbp: true,
  kFactor: 1.5,
  wbpSharePct: 21,
  ppjPct: 3,
  kvarhRate: 1114.74,
}

const PLN_CONFIG_STORAGE_KEY = 'iiot-pln-cost-config-v1'

function formatIDR(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`
}

// ─── Mock energy breakdown (for Cost & PF Analytics tab) ───────────────────
const ENERGY_BREAKDOWN = [
  { name: 'CNC Mill', kwh: 1240 },
  { name: 'Lathe', kwh: 890 },
  { name: 'Conveyor', kwh: 620 },
  { name: 'Press', kwh: 1050 },
  { name: 'Robot Arm', kwh: 340 },
  { name: 'Welder', kwh: 780 },
  { name: 'Grinder', kwh: 450 },
  { name: 'HVAC', kwh: 920 },
  { name: 'Lighting', kwh: 210 },
  { name: 'Compressor', kwh: 680 },
]

function ChartCard({
  title,
  description,
  icon: Icon,
  iconColor = 'text-emerald-400',
  children,
  className,
}: {
  title: string
  description?: string
  icon: React.ElementType
  iconColor?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={`hover:border-border/60 transition-colors duration-300 ${className || ''}`}>
      <CardHeader className="pb-2 pt-5 px-5">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Icon className={`size-4 ${iconColor}`} />
              {title}
            </CardTitle>
            {description && (
              <CardDescription className="mt-0.5 text-xs">{description}</CardDescription>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-5 pb-5">{children}</CardContent>
    </Card>
  )
}

function EnergyKPICard({
  icon: Icon,
  label,
  value,
  unit,
  trend,
  trendValue,
  color = C_GREEN,
  index = 0,
}: {
  icon: React.ElementType
  label: string
  value: string
  unit: string
  trend: 'up' | 'down' | 'neutral'
  trendValue: string
  color?: string
  index?: number
}) {
  return (
    <Card
      className={`relative overflow-hidden transition-all duration-300 hover:border-primary/20 hover:shadow-lg hover:shadow-primary/5 group animate-slide-up stagger-${Math.min(index + 1, 6)}`}
    >
      <div
        className="absolute top-0 left-0 right-0 h-[2px] opacity-60 group-hover:opacity-100 transition-opacity"
        style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
      />
      <CardContent className="flex items-start justify-between p-5 pt-5 pb-5">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 transition-all duration-300 group-hover:scale-105"
            style={{
              backgroundColor: `${color}18`,
              ['--tw-ring-color' as string]: `${color}25`,
            }}
          >
            <Icon className="size-5" style={{ color }} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
              {label}
            </p>
            <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-foreground metric-value animate-count-up">
              {value}
              <span className="text-xs font-normal text-muted-foreground/60 ml-1.5">{unit}</span>
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs">
              {trend === 'up' && (
                <span className="flex items-center gap-0.5 text-emerald-400">
                  <TrendingUp className="size-3" />
                </span>
              )}
              {trend === 'down' && (
                <span className="flex items-center gap-0.5 text-red-400">
                  <TrendingDown className="size-3" />
                </span>
              )}
              {trend === 'neutral' && (
                <span className="flex items-center gap-0.5 text-muted-foreground/60">
                  <Minus className="size-3" />
                </span>
              )}
              <span
                className={
                  trend === 'up'
                    ? 'text-emerald-400/80'
                    : trend === 'down'
                      ? 'text-red-400/80'
                      : 'text-muted-foreground/60'
                }
              >
                {trendValue}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function EnergyMonitoringPage() {
  const [activeTab, setActiveTab] = useState<PoemsTabId>('overview')
  const { energyHistory, lastUpdate } = useIIoTStore()
  const { data: pemsOverview } = useOverview(10000)
  const [lastUpdatedText, setLastUpdatedText] = useState('—')
  const [plnConfig, setPlnConfig] = useState<PlnCostConfig>(DEFAULT_PLN_CONFIG)
  const [costDialogOpen, setCostDialogOpen] = useState(false)
  const [draftPlnConfig, setDraftPlnConfig] = useState<PlnCostConfig>(DEFAULT_PLN_CONFIG)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PLN_CONFIG_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PlnCostConfig>
        setPlnConfig({ ...DEFAULT_PLN_CONFIG, ...parsed })
      }
    } catch {
      // ignore invalid storage
    }
  }, [])

  const simulatorRunning = pemsOverview?.simulator?.running ?? true
  const meterCount = pemsOverview?.simulator?.meterCount ?? 66
  const alarmCount = pemsOverview?.kpis?.activeAlarms ?? 0

  useEffect(() => {
    const handler = (e: Event) => {
      const id = (e as CustomEvent<PoemsTabId>).detail
      if (POEMS_TABS.some((t) => t.id === id)) setActiveTab(id)
    }
    window.addEventListener('pems:navigate', handler)
    return () => window.removeEventListener('pems:navigate', handler)
  }, [])

  useEffect(() => {
    function update() {
      if (lastUpdate) {
        setLastUpdatedText(formatDistanceToNow(new Date(lastUpdate), { addSuffix: true }))
      }
    }
    update()
    const interval = setInterval(update, 10000)
    return () => clearInterval(interval)
  }, [lastUpdate])

  const chartData = useMemo(() => {
    if (energyHistory.length > 0) {
      return energyHistory.map((e, i) => ({
        time: `${i}`,
        kWh: e.kwh,
        Voltage: e.voltage,
        Current: e.current,
        PF: e.powerFactor,
      }))
    }
    const data: Array<{
      time: string
      kWh: number
      Voltage: number
      Current: number
      PF: number
    }> = []
    const now = Date.now()
    for (let i = 59; i >= 0; i--) {
      const t = (60 - i) / 60
      data.push({
        time: new Date(now - i * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        kWh: 85 + 30 * Math.sin(t * Math.PI * 4) + (Math.random() - 0.5) * 15,
        Voltage: 380 + 5 * Math.sin(t * Math.PI * 8) + (Math.random() - 0.5) * 3,
        Current: 140 + 40 * Math.sin(t * Math.PI * 4 + 0.5) + (Math.random() - 0.5) * 10,
        PF: 0.92 + 0.04 * Math.sin(t * Math.PI * 6) + (Math.random() - 0.5) * 0.02,
      })
    }
    return data
  }, [energyHistory])

  const kpis = useMemo(() => {
    const latest = chartData[chartData.length - 1]
    const prev = chartData[chartData.length - 2] || latest
    const currentPower = latest?.kWh ?? 87.5
    const prevPower = prev?.kWh ?? 85.2
    const totalKwh = chartData.reduce((sum, d) => sum + d.kWh, 0)
    const peakDemand = Math.max(...chartData.map((d) => d.kWh))
    const avgPF = chartData.reduce((sum, d) => sum + d.PF, 0) / chartData.length
    return {
      currentPower: currentPower.toFixed(1),
      totalKwh: Math.round(totalKwh),
      peakDemand: peakDemand.toFixed(1),
      powerFactor: avgPF.toFixed(3),
      powerTrend: currentPower > prevPower ? ('up' as const) : currentPower < prevPower ? ('down' as const) : ('neutral' as const),
      powerTrendVal: currentPower > prevPower ? '+3.2%' : currentPower < prevPower ? '-1.8%' : '0%',
    }
  }, [chartData])

  const costEstimate = useMemo(() => {
    const wbpRatio = plnConfig.hasWbp ? Math.min(100, Math.max(0, plnConfig.wbpSharePct)) / 100 : 0
    const lwbpRate = plnConfig.lwbpRate
    const wbpRate = plnConfig.hasWbp ? lwbpRate * plnConfig.kFactor : lwbpRate
    const effectiveRate = lwbpRate * (1 - wbpRatio) + wbpRate * wbpRatio

    const dailyKwh = kpis.totalKwh * (1440 / 60)
    const monthlyKwh = dailyKwh * 30

    const ppjMultiplier = 1 + Math.max(0, plnConfig.ppjPct) / 100
    const dailyEnergyCost = dailyKwh * effectiveRate
    const dailyCostWithPpj = dailyEnergyCost * ppjMultiplier

    // Rekening Minimum PLN (RM1): 40 jam nyala x Daya Terpasang (kVA) x Tarif LWBP
    const minMonthlyUsageCost = 40 * plnConfig.contractKva * lwbpRate
    const rawMonthlyEnergyCost = monthlyKwh * effectiveRate
    const isMinChargeApplied = rawMonthlyEnergyCost < minMonthlyUsageCost
    const baseMonthlyCost = Math.max(rawMonthlyEnergyCost, minMonthlyUsageCost)

    // Denda kVARh PLN jika rata-rata Power Factor < 0.85
    const avgPf = parseFloat(kpis.powerFactor) || 0.92
    const isPfPenalty = avgPf < 0.85 && plnConfig.kvarhRate > 0
    let monthlyKvarhPenalty = 0
    if (isPfPenalty && avgPf > 0) {
      const actualKvarh = monthlyKwh * Math.tan(Math.acos(avgPf))
      const allowedKvarh = monthlyKwh * Math.tan(Math.acos(0.85))
      const excessKvarh = Math.max(0, actualKvarh - allowedKvarh)
      monthlyKvarhPenalty = excessKvarh * plnConfig.kvarhRate
    }

    const monthlyCostWithPpj = (baseMonthlyCost + monthlyKvarhPenalty) * ppjMultiplier

    return {
      tariffCode: plnConfig.tariffCode,
      category: PLN_TARIFF_PRESETS[plnConfig.tariffCode]?.category ?? 'Industri',
      lwbpRate,
      wbpRate,
      effectiveRate,
      dailyKwh: Math.round(dailyKwh),
      dailyCost: dailyCostWithPpj,
      monthlyCost: monthlyCostWithPpj,
      isMinChargeApplied,
      minMonthlyUsageCost,
      isPfPenalty,
      monthlyKvarhPenalty,
      avgPf,
    }
  }, [kpis.totalKwh, kpis.powerFactor, plnConfig])

  const openCostSettings = () => {
    setDraftPlnConfig({ ...plnConfig })
    setCostDialogOpen(true)
  }

  const handleTariffPresetChange = (code: PlnTariffCode) => {
    const preset = PLN_TARIFF_PRESETS[code]
    setDraftPlnConfig((prev) => ({
      ...prev,
      tariffCode: code,
      contractKva: preset.defaultKva,
      lwbpRate: preset.lwbpRate,
      hasWbp: preset.hasWbp,
      kFactor: preset.kFactor,
      kvarhRate: preset.kvarhRate,
    }))
  }

  const handleSaveCostSettings = () => {
    setPlnConfig(draftPlnConfig)
    try {
      localStorage.setItem(PLN_CONFIG_STORAGE_KEY, JSON.stringify(draftPlnConfig))
    } catch {
      // ignore storage errors
    }
    setCostDialogOpen(false)
    toast.success(`Pengaturan tarif PLN ${draftPlnConfig.tariffCode} disimpan`)
  }

  const pfTrend = useMemo(() => {
    const recent = chartData.slice(-10)
    const first = recent[0]?.PF ?? 0.92
    const last = recent[recent.length - 1]?.PF ?? 0.93
    return last >= first ? 'improving' : 'declining'
  }, [chartData])

  const handleExport = () => {
    exportCSV({
      data: chartData,
      filename: 'energy-monitoring',
      columns: [
        { key: 'time', label: 'Time' },
        { key: 'kWh', label: 'Power (kW)' },
        { key: 'Voltage', label: 'Voltage (V)' },
        { key: 'Current', label: 'Current (A)' },
        { key: 'PF', label: 'Power Factor' },
      ],
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Zap}
        title="Energy Meter & PoEMS"
        description="Power & Energy Monitoring System · 71-Asset Register · Single-Line Diagram · kWh Δ + kW ∫ Reconciliation · SEC"
        lastUpdated={lastUpdatedText}
        actions={
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium',
                simulatorRunning
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-stone-400/25 bg-stone-400/10 text-stone-300'
              )}
            >
              <span className="relative flex h-2 w-2">
                {simulatorRunning && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={cn(
                    'relative inline-flex h-2 w-2 rounded-full',
                    simulatorRunning ? 'bg-emerald-400' : 'bg-stone-400'
                  )}
                />
              </span>
              {simulatorRunning ? `Live · ${meterCount} meters` : 'Gateway idle'}
            </div>
            <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={handleExport}>
              <Download className="size-3.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      {/* PoEMS Sub-Navigation Bar */}
      <div className="rounded-xl border border-border/60 bg-card/70 p-1.5 backdrop-blur-md overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {POEMS_TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = tab.id === activeTab
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                  isActive
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md shadow-blue-600/25 ring-1 ring-sky-300/30'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
                {tab.id === 'alarms' && alarmCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-red-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {alarmCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Render Selected PoEMS Module */}
      {activeTab === 'overview' && <OverviewTab />}
      {activeTab === 'meters' && <MetersTab />}
      {activeTab === 'energy' && <EnergyTab />}
      {activeTab === 'assets' && <AssetsTab />}
      {activeTab === 'production' && <ProductionTab />}
      {activeTab === 'alarms' && <AlarmsTab />}
      {activeTab === 'reports' && <ReportsTab />}

      {/* Cost & Power Factor Analytics Tab (Original IIoT Energy View) */}
      {activeTab === 'cost-pf' && (
        <div className="space-y-6 animate-slide-up">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <EnergyKPICard
              icon={Zap}
              label="Current Power"
              value={kpis.currentPower}
              unit="kW"
              trend={kpis.powerTrend}
              trendValue={kpis.powerTrendVal}
              color={C_ORANGE}
              index={0}
            />
            <EnergyKPICard
              icon={Activity}
              label="Today's Consumption"
              value={kpis.totalKwh.toLocaleString()}
              unit="kWh"
              trend="up"
              trendValue="+4.7%"
              color={C_GREEN}
              index={1}
            />
            <EnergyKPICard
              icon={TrendingUp}
              label="Peak Demand"
              value={kpis.peakDemand}
              unit="kW"
              trend="down"
              trendValue="-2.1%"
              color={C_RED}
              index={2}
            />
            <EnergyKPICard
              icon={Gauge}
              label="Power Factor"
              value={kpis.powerFactor}
              unit=""
              trend={pfTrend === 'improving' ? 'up' : 'down'}
              trendValue={pfTrend === 'improving' ? '+0.003' : '-0.002'}
              color={C_CYAN}
              index={3}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <ChartCard
              title="Real-time Power Consumption"
              description="Power draw over the last hour"
              icon={Zap}
              iconColor="text-emerald-400"
              className="chart-container-glass lg:col-span-2"
            >
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <defs>
                      <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C_GREEN} stopOpacity={0.25} />
                        <stop offset="100%" stopColor={C_GREEN} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="time" tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} interval={9} />
                    <YAxis tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} width={45} />
                    <Tooltip content={<ChartTooltip />} />
                    <Line
                      type="monotone"
                      dataKey="kWh"
                      stroke={C_GREEN}
                      strokeWidth={2}
                      dot={false}
                      fill="url(#powerGrad)"
                      name="Power (kW)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <Card className="relative overflow-hidden hover:border-border/60 transition-colors duration-300 flex flex-col">
              <div
                className="absolute top-0 left-0 right-0 h-[2px] opacity-60"
                style={{ background: 'linear-gradient(90deg, transparent, #f59e0b, transparent)' }}
              />
              <CardHeader className="pb-2 pt-5 px-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg ring-1 bg-amber-500/10" style={{ ['--tw-ring-color' as string]: 'rgba(245,158,11,0.2)' }}>
                      <DollarSign className="h-4 w-4 text-amber-400" />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-semibold">Cost Estimation</CardTitle>
                      <p className="text-[10px] text-muted-foreground">Aturan Tarif PLN Indonesia</p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openCostSettings}
                    className="h-7 px-2.5 text-[11px] gap-1 border-amber-500/30 hover:bg-amber-500/10"
                  >
                    <Settings2 className="size-3.5 text-amber-400" />
                    Setting PLN
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between px-5 pb-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                        Tarif Efektif (+PPJ {plnConfig.ppjPct}%)
                      </p>
                      <p className="mt-1 text-lg font-bold">
                        {formatIDR(costEstimate.effectiveRate)}
                        <span className="text-xs font-normal text-muted-foreground/60 ml-1">/kWh</span>
                      </p>
                      {plnConfig.hasWbp && (
                        <p className="text-[10px] text-muted-foreground/70 mt-0.5 font-mono">
                          LWBP {formatIDR(costEstimate.lwbpRate)} · WBP {formatIDR(costEstimate.wbpRate)} (K={plnConfig.kFactor})
                        </p>
                      )}
                    </div>
                    <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20 text-[10px] font-mono">
                      {costEstimate.tariffCode}
                    </Badge>
                  </div>
                  <div className="rounded-lg border border-border/30 p-3.5 bg-muted/10">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">Estimated Daily</p>
                    <p className="mt-1 text-2xl font-extrabold text-amber-400 metric-value">{formatIDR(costEstimate.dailyCost)}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground/60">{costEstimate.dailyKwh.toLocaleString('id-ID')} kWh/hari · WBP {plnConfig.hasWbp ? `${plnConfig.wbpSharePct}%` : 'Flat'}</p>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">Estimated Monthly</p>
                      {costEstimate.isMinChargeApplied && (
                        <Badge variant="outline" className="text-[9px] border-amber-500/30 text-amber-400">
                          RM 40 Jam Nyala
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-2xl font-extrabold text-amber-400 metric-value">{formatIDR(costEstimate.monthlyCost)}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground/60">
                      Daya Terpasang: {plnConfig.contractKva.toLocaleString('id-ID')} kVA
                    </p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-border/30">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Status PF PLN (min 0,85)</span>
                    {costEstimate.isPfPenalty ? (
                      <Badge className="bg-red-500/15 text-red-400 border-0 text-[10px] gap-1">
                        <AlertTriangle className="size-3" />
                        Denda kVARh (+{formatIDR(costEstimate.monthlyKvarhPenalty)})
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-500/15 text-emerald-400 border-0 text-[10px] gap-1">
                        <CheckCircle2 className="size-3" />
                        Bebas Denda kVARh
                      </Badge>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard
              title="Energy Breakdown by Area"
              description="Consumption distribution across machines and systems"
              icon={BarChartHorizontal}
              iconColor="text-orange-400"
            >
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ENERGY_BREAKDOWN} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis type="number" tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} />
                    <YAxis type="category" dataKey="name" tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} width={80} />
                    <Tooltip content={<ChartTooltip valueSuffix=" kWh" />} />
                    <Bar dataKey="kwh" name="Consumption (kWh)" radius={[0, 3, 3, 0]} barSize={14}>
                      {ENERGY_BREAKDOWN.map((_, idx) => (
                        <Cell key={idx} fill={idx < 3 ? C_ORANGE : idx < 6 ? C_GREEN : C_CYAN} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Voltage & Current"
              description="Dual-axis electrical parameter monitoring"
              icon={Waves}
              iconColor="text-cyan-400"
            >
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="time" tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} interval={9} />
                    <YAxis yAxisId="left" tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} width={45} domain={[370, 390]} />
                    <YAxis yAxisId="right" orientation="right" tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} width={45} domain={[100, 200]} />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend wrapperStyle={LEGEND_STYLE} />
                    <Line yAxisId="left" type="monotone" dataKey="Voltage" stroke="#22d3ee" strokeWidth={2.5} dot={false} animationDuration={0} name="Voltage (V)" />
                    <Line yAxisId="right" type="monotone" dataKey="Current" stroke={C_ORANGE} strokeWidth={2} dot={false} name="Current (A)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <ChartCard
            title="Power Factor Trend"
            description="Real-time power factor — target ≥ 0.90"
            icon={Gauge}
            iconColor="text-cyan-400"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <div className="flex items-center gap-4">
                <div className="relative flex items-center justify-center">
                  <svg width="100" height="100" viewBox="0 0 100 100">
                    <defs>
                      <linearGradient id="pfGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={Number(kpis.powerFactor) >= 0.90 ? C_GREEN : C_YELLOW} stopOpacity="0.5" />
                        <stop offset="100%" stopColor={Number(kpis.powerFactor) >= 0.90 ? C_GREEN : C_YELLOW} stopOpacity="1" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="50" cy="50" r="40"
                      fill="none"
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="8"
                      strokeDasharray={`${251.3 * 0.75} ${251.3 * 0.25}`}
                      strokeDashoffset="0"
                      strokeLinecap="round"
                      transform="rotate(135 50 50)"
                    />
                    <circle
                      cx="50" cy="50" r="40"
                      fill="none"
                      stroke="url(#pfGrad)"
                      strokeWidth="8"
                      strokeDasharray={`${251.3 * 0.75 * Number(kpis.powerFactor)} ${251.3 * 0.75 * (1 - Number(kpis.powerFactor))}`}
                      strokeDashoffset="0"
                      strokeLinecap="round"
                      transform="rotate(135 50 50)"
                      style={{ filter: `drop-shadow(0 0 6px ${Number(kpis.powerFactor) >= 0.90 ? 'rgba(16,185,129,0.3)' : 'rgba(234,179,8,0.3)'})` }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-bold metric-value">{kpis.powerFactor}</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">Average Power Factor</p>
                  <div className="flex items-center gap-1.5">
                    {pfTrend === 'improving' ? (
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-red-400" />
                    )}
                    <span className={`text-xs font-medium ${pfTrend === 'improving' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {pfTrend === 'improving' ? 'Improving' : 'Declining'}
                    </span>
                  </div>
                  <Badge
                    variant={Number(kpis.powerFactor) >= 0.90 ? 'secondary' : 'outline'}
                    className={`text-[10px] ${Number(kpis.powerFactor) >= 0.90 ? 'bg-emerald-500/15 text-emerald-400 border-0' : 'bg-amber-500/15 text-amber-400 border-0'}`}
                  >
                    {Number(kpis.powerFactor) >= 0.90 ? 'On Target' : 'Below Target'}
                  </Badge>
                </div>
              </div>
              <div className="flex-1 h-[80px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <XAxis dataKey="time" hide />
                    <YAxis tick={AXIS_TICK_SM} tickLine={false} axisLine={AXIS_LINE} domain={[0.85, 1.0]} width={35} />
                    <Tooltip content={<ChartTooltip />} />
                    <Line
                      type="monotone"
                      dataKey="PF"
                      stroke={C_CYAN}
                      strokeWidth={1.5}
                      dot={false}
                      name="Power Factor"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartCard>
        </div>
      )}

      {/* PoEMS Footer Info */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 rounded-lg border border-border/40 bg-card/40 px-4 py-2.5 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Activity className="size-3.5 text-sky-400" />
          <span className="font-medium text-foreground/80">PoEMS Dual-Broker Baseline:</span>
          Mosquitto (OT MQTT) · Bridge · RabbitMQ (IT AMQP) · Energy Engine v1.0
        </span>
        <span>
          71-Asset Register · Single-Line Diagram · kWh Δ + kW ∫ Reconciliation · tz Asia/Jakarta
        </span>
      </div>

      {/* Form Setting Cost Tarif Listrik PLN Indonesia */}
      <Dialog open={costDialogOpen} onOpenChange={setCostDialogOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="size-4 text-amber-400" />
              Setting Cost Tarif Listrik PLN Indonesia
            </DialogTitle>
            <DialogDescription>
              Konfigurasi golongan tarif, LWBP/WBP, daya terpasang, PPJ, dan denda kVARh sesuai ketentuan PLN (Permen ESDM).
            </DialogDescription>
          </DialogHeader>
          <Separator />
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Golongan Tarif PLN</Label>
                <Select
                  value={draftPlnConfig.tariffCode}
                  onValueChange={(v) => handleTariffPresetChange(v as PlnTariffCode)}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(PLN_TARIFF_PRESETS).map((preset) => (
                      <SelectItem key={preset.code} value={preset.code}>
                        {preset.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Daya Terpasang (kVA)</Label>
                <Input
                  type="number"
                  min={1}
                  className="h-9 text-xs font-mono"
                  value={draftPlnConfig.contractKva}
                  onChange={(e) =>
                    setDraftPlnConfig((prev) => ({
                      ...prev,
                      contractKva: Number(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-[10px] text-muted-foreground">
                  Rekening Minimum (RM): 40 jam nyala × kVA
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">PPJ Daerah (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={15}
                  step={0.5}
                  className="h-9 text-xs font-mono"
                  value={draftPlnConfig.ppjPct}
                  onChange={(e) =>
                    setDraftPlnConfig((prev) => ({
                      ...prev,
                      ppjPct: Number(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-[10px] text-muted-foreground">
                  Pajak Penerangan Jalan (umumnya 3% – 10%)
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Tarif Dasar / LWBP (Rp/kWh)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  className="h-9 text-xs font-mono"
                  value={draftPlnConfig.lwbpRate}
                  onChange={(e) =>
                    setDraftPlnConfig((prev) => ({
                      ...prev,
                      lwbpRate: Number(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-[10px] text-muted-foreground">
                  Luar Waktu Beban Puncak (22:00 – 17:00)
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Faktor Pengali K (WBP)</Label>
                <Input
                  type="number"
                  min={1}
                  max={3}
                  step={0.1}
                  disabled={!draftPlnConfig.hasWbp}
                  className="h-9 text-xs font-mono"
                  value={draftPlnConfig.kFactor}
                  onChange={(e) =>
                    setDraftPlnConfig((prev) => ({
                      ...prev,
                      kFactor: Number(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-[10px] text-muted-foreground">
                  WBP (17:00 – 22:00): {formatIDR(draftPlnConfig.lwbpRate * (draftPlnConfig.hasWbp ? draftPlnConfig.kFactor : 1))}/kWh
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Porsi Konsumsi WBP (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!draftPlnConfig.hasWbp}
                  className="h-9 text-xs font-mono"
                  value={draftPlnConfig.wbpSharePct}
                  onChange={(e) =>
                    setDraftPlnConfig((prev) => ({
                      ...prev,
                      wbpSharePct: Number(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-[10px] text-muted-foreground">
                  Proporsi beban pada jam puncak (default 21%)
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Tarif Denda kVARh (Rp/kVARh)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  className="h-9 text-xs font-mono"
                  value={draftPlnConfig.kvarhRate}
                  onChange={(e) =>
                    setDraftPlnConfig((prev) => ({
                      ...prev,
                      kvarhRate: Number(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-[10px] text-muted-foreground">
                  Dikenakan bila Power Factor rata-rata &lt; 0,85
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-1">
              <p className="font-semibold text-amber-400">Ringkasan Rumus Tagihan PLN:</p>
              <p className="text-muted-foreground">
                Total = max(Pemakaian LWBP+WBP, 40 jam × {draftPlnConfig.contractKva.toLocaleString('id-ID')} kVA) + Denda kVARh (jika PF &lt; 0,85) + PPJ {draftPlnConfig.ppjPct}%
              </p>
            </div>
          </div>
          <Separator />
          <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => setDraftPlnConfig(DEFAULT_PLN_CONFIG)}
            >
              <RotateCcw className="size-3.5" />
              Reset Default (I-3/TM)
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setCostDialogOpen(false)}>
                Batal
              </Button>
              <Button size="sm" onClick={handleSaveCostSettings}>
                Simpan Tarif PLN
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
