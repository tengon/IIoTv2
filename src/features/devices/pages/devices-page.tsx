'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  MonitorSmartphone,
  Plus,
  Search,
  Eye,
  Trash2,
  Inbox,
  Wifi,
  WifiOff,
  AlertTriangle,
  Radio,
  Send,
  Layers,
  Terminal,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { toast } from 'sonner'
import { useIIoTStore } from '@/store/iiot'
import { PageHeader } from '@/shared/components/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import type { DeviceStatus } from '@/store/iiot'
import type { RabbitMQBrokerStatus } from '@/lib/rabbitmq'

const fallbackDevices: DeviceStatus[] = [
  { id: 'DEV-001', name: 'Temp Sensor A1', type: 'Temperature', status: 'online', lastSeen: '2024-01-15T10:30:00Z', metrics: { temperature: 72.3, humidity: 45.1 } },
  { id: 'DEV-002', name: 'Vibration Sensor B1', type: 'Vibration', status: 'online', lastSeen: '2024-01-15T10:29:00Z', metrics: { vibration: 0.42, frequency: 120.5 } },
  { id: 'DEV-003', name: 'Pressure Sensor C1', type: 'Pressure', status: 'warning', lastSeen: '2024-01-15T10:25:00Z', metrics: { pressure: 89.2, flow: 12.7 } },
  { id: 'DEV-004', name: 'Flow Meter D1', type: 'Flow', status: 'online', lastSeen: '2024-01-15T10:30:00Z', metrics: { flow: 15.3, pressure: 42.1 } },
  { id: 'DEV-005', name: 'Current Sensor E1', type: 'Current', status: 'offline', lastSeen: '2024-01-15T08:15:00Z', metrics: {} },
  { id: 'DEV-006', name: 'Proximity Sensor F1', type: 'Proximity', status: 'online', lastSeen: '2024-01-15T10:30:00Z', metrics: { distance: 12.5, signal: 98.1 } },
  { id: 'DEV-007', name: 'Load Cell G1', type: 'Weight', status: 'online', lastSeen: '2024-01-15T10:28:00Z', metrics: { weight: 245.7, tare: 2.1 } },
  { id: 'DEV-008', name: 'RFID Reader H1', type: 'RFID', status: 'error', lastSeen: '2024-01-15T07:45:00Z', metrics: {} },
  { id: 'DEV-009', name: 'pH Sensor I1', type: 'Chemical', status: 'online', lastSeen: '2024-01-15T10:29:00Z', metrics: { ph: 7.2, temp: 22.1 } },
  { id: 'DEV-010', name: 'Humidity Sensor J1', type: 'Humidity', status: 'online', lastSeen: '2024-01-15T10:30:00Z', metrics: { humidity: 52.3, temperature: 24.8 } },
]

const statusConfig: Record<string, { dotColor: string; color: string; bg: string; border: string; ring: string; label: string }> = {
  online: { dotColor: '#10b981', color: 'text-emerald-400', bg: 'bg-emerald-400/10', border: 'border-emerald-400/30', ring: 'ring-emerald-400/20', label: 'Online' },
  offline: { dotColor: '#ef4444', color: 'text-red-400', bg: 'bg-red-400/10', border: 'border-red-400/30', ring: 'ring-red-400/20', label: 'Offline' },
  warning: { dotColor: '#f59e0b', color: 'text-amber-400', bg: 'bg-amber-400/10', border: 'border-amber-400/30', ring: 'ring-amber-400/20', label: 'Warning' },
  error: { dotColor: '#ef4444', color: 'text-red-400', bg: 'bg-red-400/10', border: 'border-red-400/30', ring: 'ring-red-400/20', label: 'Error' },
}

const tabActiveClass: Record<string, string> = {
  all: '',
  online: 'bg-emerald-500/15 text-emerald-400',
  offline: 'bg-red-500/15 text-red-400',
  warning: 'bg-amber-500/15 text-amber-400',
  error: 'bg-red-500/15 text-red-400',
}

const deviceTypes = ['Temperature', 'Vibration', 'Pressure', 'Flow', 'Current', 'Proximity', 'Weight', 'RFID', 'Chemical', 'Humidity']
const gatewaysList = ['GW-A1-F01', 'GW-B1-F01', 'GW-WH-F01', 'GW-UT-F01']

interface SiteOption {
  id: string
  code: string
  name: string
}

const defaultSitesList: SiteOption[] = [
  { id: 'SITE-001', code: 'JKT-01', name: 'Main Plant - Jakarta' },
  { id: 'SITE-002', code: 'KRW-01', name: 'Manufacturing Plant - Karawang' },
  { id: 'SITE-003', code: 'SBY-01', name: 'Assembly & Logistics - Surabaya' },
  { id: 'SITE-004', code: 'SMG-01', name: 'Regional Plant - Semarang' },
  { id: 'SITE-BTG', code: 'BTG-01', name: 'POEMS Plant - Batang' },
]

export function DevicesPage() {
  const storeDevices = useIIoTStore((s) => s.devices)
  const setStoreDevices = useIIoTStore((s) => s.setDevices)
  const { lastUpdate } = useIIoTStore()
  const [localDevices, setLocalDevices] = useState<DeviceStatus[]>([])
  const [hasLoadedFromDb, setHasLoadedFromDb] = useState(false)
  const devices: DeviceStatus[] = useMemo(() => {
    const raw = hasLoadedFromDb
      ? localDevices
      : (localDevices.length > 0 ? localDevices : (storeDevices.length > 0 ? storeDevices : fallbackDevices))
    const seen = new Set<string>()
    return raw.filter((d) => {
      if (seen.has(d.id)) return false
      seen.add(d.id)
      return true
    })
  }, [hasLoadedFromDb, localDevices, storeDevices])

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [gatewayDialogOpen, setGatewayDialogOpen] = useState(false)
  const [availableGateways, setAvailableGateways] = useState<string[]>(gatewaysList)
  const [availableSites, setAvailableSites] = useState<SiteOption[]>(defaultSitesList)
  const [newDevice, setNewDevice] = useState({
    name: '',
    type: 'Temperature',
    gatewayId: 'GW-A1-F01',
    siteId: 'SITE-JKT-01',
    status: 'online',
  })
  const [newGw, setNewGw] = useState({
    name: '',
    gatewayId: '',
    siteId: 'SITE-JKT-01',
    protocol: 'MQTT',
    ip: '192.168.1.110',
    port: '1883',
  })
  const [lastUpdatedText, setLastUpdatedText] = useState('—')

  // RabbitMQ Broker & MQTT Command state
  const [brokerStatus, setBrokerStatus] = useState<RabbitMQBrokerStatus | null>(null)
  const [showBrokerQueues, setShowBrokerQueues] = useState(false)
  const [selectedDevice, setSelectedDevice] = useState<DeviceStatus | null>(null)
  const [deviceToDelete, setDeviceToDelete] = useState<DeviceStatus | null>(null)
  const [isDeletingDevice, setIsDeletingDevice] = useState(false)
  const [mqttModalOpen, setMqttModalOpen] = useState(false)
  const [mqttCommand, setMqttCommand] = useState('reboot')
  const [mqttQos, setMqttQos] = useState<'0' | '1' | '2'>('1')
  const [mqttCustomPayload, setMqttCustomPayload] = useState('{"intervalMs": 2000}')
  const [isPublishing, setIsPublishing] = useState(false)

  const fetchBrokerStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/mqtt')
      if (res.ok) {
        const json = await res.json()
        setBrokerStatus(json.data)
      }
    } catch {
      // ignore
    }
  }, [])

  const fetchDevicesFromDb = useCallback(async () => {
    try {
      const [devRes, gwRes, siteRes] = await Promise.all([
        fetch('/api/devices', { cache: 'no-store' }),
        fetch('/api/gateways', { cache: 'no-store' }),
        fetch('/api/sites', { cache: 'no-store' }),
      ])
      if (devRes.ok) {
        const json = await devRes.json()
        if (Array.isArray(json.data)) {
          setLocalDevices(json.data)
          setStoreDevices(json.data)
          setHasLoadedFromDb(true)
        }
      }
      if (gwRes.ok) {
        const json = await gwRes.json()
        if (Array.isArray(json.data)) {
          const gws = json.data.map((g: { gatewayId: string }) => g.gatewayId)
          setAvailableGateways(gws)
          if (gws.length > 0) {
            setNewDevice((prev) => (gws.includes(prev.gatewayId) ? prev : { ...prev, gatewayId: gws[0] }))
          }
        }
      }
      if (siteRes.ok) {
        const json = await siteRes.json()
        if (Array.isArray(json.data) && json.data.length > 0) {
          const sites: SiteOption[] = json.data.map((s: { id: string; code: string; name: string }) => ({
            id: s.id,
            code: s.code,
            name: s.name,
          }))
          setAvailableSites(sites)
          const validValues = sites.map((s) => `SITE-${s.code}`)
          const firstVal = validValues[0]
          setNewDevice((prev) => (validValues.includes(prev.siteId) ? prev : { ...prev, siteId: firstVal }))
          setNewGw((prev) => (validValues.includes(prev.siteId) ? prev : { ...prev, siteId: firstVal }))
        }
      }
    } catch {
      // ignore
    }
  }, [setStoreDevices])

  useEffect(() => {
    fetchDevicesFromDb()
    fetchBrokerStatus()
    const timer = setInterval(fetchBrokerStatus, 6000)
    return () => clearInterval(timer)
  }, [fetchBrokerStatus, fetchDevicesFromDb])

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

  const stats = useMemo(() => {
    const total = devices.length
    const online = devices.filter((d) => d.status === 'online').length
    const offline = devices.filter((d) => d.status === 'offline').length
    const warning = devices.filter((d) => d.status === 'warning' || d.status === 'error').length
    return { total, online, offline, warning }
  }, [devices])

  const filtered = useMemo(() => {
    return devices.filter((d) => {
      const ext = d as DeviceStatus & { siteId?: string; gatewayId?: string }
      const q = search.toLowerCase()
      const matchSearch =
        !search ||
        d.name.toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        (ext.siteId?.toLowerCase().includes(q) ?? false) ||
        (ext.gatewayId?.toLowerCase().includes(q) ?? false)
      const matchStatus = statusFilter === 'all' || d.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [devices, search, statusFilter])

  const handleAddDevice = async () => {
    if (!newDevice.name.trim()) {
      toast.error('Nama device wajib diisi')
      return
    }
    try {
      const res = await fetch('/api/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newDevice),
      })
      if (res.ok) {
        const { data } = await res.json()
        const maxExisting = devices.reduce((max, d) => {
          const n = parseInt(d.id.replace(/\D/g, ''), 10)
          return Number.isFinite(n) && n > max ? n : max
        }, 10)
        const safeId = devices.some((d) => d.id === data.id)
          ? `DEV-${String(maxExisting + 1).padStart(3, '0')}`
          : data.id
        const created: DeviceStatus = {
          id: safeId,
          name: data.name,
          type: data.type,
          status: data.status,
          lastSeen: data.lastSeen,
          metrics: data.metrics || { signal: 99, battery: 100 },
        }
        const updated = [created, ...devices.filter((d) => d.id !== safeId)]
        setLocalDevices(updated)
        setStoreDevices(updated)
        setDialogOpen(false)
        setNewDevice({ name: '', type: 'Temperature', gatewayId: 'GW-A1-F01', siteId: 'SITE-JKT-01', status: 'online' })
        toast.success(`Device ${created.id} (${created.name}) berhasil didaftarkan ke RabbitMQ MQTT Broker`)
        fetchBrokerStatus()
      }
    } catch {
      toast.error('Gagal menambahkan perangkat')
    }
  }

  const handleAddGateway = async () => {
    if (!newGw.name.trim()) {
      toast.error('Nama Gateway wajib diisi')
      return
    }
    try {
      const res = await fetch('/api/gateways', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newGw,
          port: Number(newGw.port) || 1883,
        }),
      })
      if (res.ok) {
        const json = await res.json()
        const createdGwId: string = json.data.gatewayId
        setAvailableGateways((prev) => (prev.includes(createdGwId) ? prev : [createdGwId, ...prev]))
        setNewDevice((prev) => ({ ...prev, gatewayId: createdGwId }))
        setGatewayDialogOpen(false)
        setNewGw({
          name: '',
          gatewayId: '',
          siteId: 'SITE-JKT-01',
          protocol: 'MQTT',
          ip: '192.168.1.110',
          port: '1883',
        })
        toast.success(`Gateway ${createdGwId} berhasil didaftarkan ke RabbitMQ MQTT Broker`)
        fetchBrokerStatus()
      }
    } catch {
      toast.error('Gagal menambahkan gateway')
    }
  }

  const handleDeleteDevice = (device: DeviceStatus) => {
    setDeviceToDelete(device)
  }

  const confirmDeleteDevice = async () => {
    if (!deviceToDelete) return
    setIsDeletingDevice(true)
    try {
      await fetch(`/api/devices?id=${encodeURIComponent(deviceToDelete.id)}`, { method: 'DELETE' })
      const updated = devices.filter((d) => d.id !== deviceToDelete.id)
      setLocalDevices(updated)
      setStoreDevices(updated)
      toast.success(`Device ${deviceToDelete.id} beserta data telemetry dihapus & topik MQTT dinonaktifkan`)
      setDeviceToDelete(null)
      fetchBrokerStatus()
    } catch {
      toast.error('Gagal menghapus perangkat')
    } finally {
      setIsDeletingDevice(false)
    }
  }

  const handlePublishCommand = async () => {
    if (!selectedDevice) return
    setIsPublishing(true)
    try {
      let parsedPayload: Record<string, unknown> = {}
      try {
        parsedPayload = JSON.parse(mqttCustomPayload || '{}')
      } catch {
        parsedPayload = { raw: mqttCustomPayload }
      }

      const res = await fetch('/api/mqtt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: selectedDevice.id,
          action: mqttCommand === 'ota-update' ? 'ota' : 'command',
          command: mqttCommand,
          qos: Number(mqttQos),
          payload: parsedPayload,
        }),
      })

      if (res.ok) {
        const json = await res.json()
        toast.success(`Perintah MQTT '${mqttCommand}' dikirim ke ${json.data.topic} (QoS ${mqttQos})`)
        fetchBrokerStatus()
        setMqttModalOpen(false)
      }
    } catch {
      toast.error('Gagal mengirim perintah MQTT ke RabbitMQ')
    } finally {
      setIsPublishing(false)
    }
  }

  const formatTime = (ts: string) => {
    const d = new Date(ts)
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  const formatMetrics = (metrics: Record<string, number>) => {
    if (!metrics || Object.keys(metrics).length === 0) return <span className="text-muted-foreground text-xs">No data</span>
    return (
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono">
        {Object.entries(metrics).map(([k, v]) => (
          <span key={k} className="text-muted-foreground">
            <span className="text-foreground/80">{k}</span>: <span className="metric-value">{typeof v === 'number' ? v.toFixed(1) : v}</span>
          </span>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-slide-up">
      <PageHeader
        icon={MonitorSmartphone}
        title="Devices & RabbitMQ MQTT"
        description="Manajemen perangkat IoT, provisioning topik MQTT, dan antrean data RabbitMQ AMQP"
        lastUpdated={lastUpdatedText}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setShowBrokerQueues((v) => !v)}
            >
              <Layers className="size-4 text-cyan-400" />
              {showBrokerQueues ? 'Hide RabbitMQ Queues' : 'RabbitMQ Queues & Log'}
            </Button>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-2">
                  <Plus className="size-4" />
                  Add Device (MQTT)
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Register & Provision MQTT Device</DialogTitle>
                  <DialogDescription>
                    Daftarkan sensor/perangkat baru dan buat binding topik otomatis pada RabbitMQ Exchange (`amq.topic`).
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Device Name</Label>
                      <Input
                        placeholder="e.g. Temp Sensor A2"
                        value={newDevice.name}
                        onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Device Type</Label>
                        <Select value={newDevice.type} onValueChange={(v) => setNewDevice({ ...newDevice, type: v })}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {deviceTypes.map((t) => (
                              <SelectItem key={t} value={t}>{t}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Target Gateway</Label>
                        <Select value={newDevice.gatewayId} onValueChange={(v) => setNewDevice({ ...newDevice, gatewayId: v })}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {gatewaysList.map((g) => (
                              <SelectItem key={g} value={g}>{g}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Factory Site</Label>
                      <Select value={newDevice.siteId} onValueChange={(v) => setNewDevice({ ...newDevice, siteId: v })}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {availableSites.map((s) => (
                            <SelectItem key={s.id} value={`SITE-${s.code}`}>
                              {s.code} — {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-md bg-muted/40 border border-border/50 p-3 text-xs space-y-1 font-mono">
                      <div className="text-muted-foreground font-sans font-medium">Auto-Provisioned MQTT Topic Pattern:</div>
                      <div className="text-emerald-400">
                        iiot/{newDevice.siteId.toLowerCase()}/{newDevice.gatewayId.toLowerCase()}/dev-xxx/telemetry
                      </div>
                      <div className="text-cyan-400">
                        iiot/{newDevice.siteId.toLowerCase()}/{newDevice.gatewayId.toLowerCase()}/dev-xxx/command
                      </div>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleAddDevice}>Provision & Add Device</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />
{/* RabbitMQ MQTT Broker Status Bar 
      <Card className="border-cyan-500/25 bg-card/70">
        <CardContent className="py-3.5 px-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
              <Radio className="size-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">RabbitMQ MQTT & AMQP Broker</span>
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px]">
                  <span className="size-1.5 rounded-full bg-emerald-400 mr-1.5" />
                  ONLINE ({brokerStatus?.version || '3.13.7'})
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground font-mono">
                mqtt://{brokerStatus?.brokerHost || 'rabbitmq'}:{brokerStatus?.mqttPort || 1883} | amqp://:{brokerStatus?.amqpPort || 5672} | Exchange: {brokerStatus?.exchange || 'amq.topic'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div>
              <span className="text-muted-foreground block">Publish Rate</span>
              <span className="font-mono font-bold text-emerald-400">{brokerStatus?.publishRatePerSec ?? 24.5} msg/s</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Deliver Rate</span>
              <span className="font-mono font-bold text-cyan-400">{brokerStatus?.deliverRatePerSec ?? 24.3} msg/s</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Active Queues</span>
              <span className="font-mono font-bold">{brokerStatus?.totalQueues ?? 5} queues</span>
            </div>
            <div>
              <span className="text-muted-foreground block">MQTT Clients</span>
              <span className="font-mono font-bold">{brokerStatus?.activeMqttConnections ?? 14} sessions</span>
            </div>
          </div>
        </CardContent>
      </Card>
      */}

      {/* Expandable RabbitMQ Queues & Recent MQTT Messages 
      {showBrokerQueues && brokerStatus && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-slide-up">
          <Card className="border-border/50">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center justify-between">
                <span>AMQP / MQTT Bound Queues (`amq.topic`)</span>
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={fetchBrokerStatus}>
                  <RefreshCw className="size-3.5" />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-4 space-y-2.5">
              {brokerStatus.queues.map((q) => (
                <div key={q.name} className="rounded-lg border border-border/40 bg-muted/20 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-cyan-400">{q.name}</span>
                    <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                      {q.publishRate} msg/s • {q.consumers} consumer
                    </Badge>
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    Topic: <span className="text-foreground/80">{q.mqttTopicPattern}</span> → Key: <span className="text-amber-400">{q.routingKey}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground/80">{q.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border/50">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Terminal className="size-4 text-emerald-400" />
                <span>Live RabbitMQ MQTT Message Stream</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-4 space-y-2 max-h-[360px] overflow-y-auto">
              {brokerStatus.recentMessages.map((m) => (
                <div key={m.id} className="rounded-lg border border-border/40 bg-muted/20 p-2.5 text-xs font-mono space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      {m.direction === 'uplink' ? (
                        <ArrowUpRight className="size-3.5 text-emerald-400" />
                      ) : (
                        <ArrowDownLeft className="size-3.5 text-amber-400" />
                      )}
                      <span className={m.direction === 'uplink' ? 'text-emerald-400' : 'text-amber-400'}>
                        {m.direction.toUpperCase()}
                      </span>
                      <span className="text-muted-foreground">• {m.deviceId} • QoS {m.qos}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">{formatTime(m.timestamp)}</span>
                  </div>
                  <div className="text-[11px] text-cyan-400 truncate">{m.topic}</div>
                  <div className="text-[11px] text-muted-foreground bg-background/60 rounded px-2 py-1 truncate">
                    {JSON.stringify(m.payload)}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}*/}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-slide-up stagger-1">
        <Card className="size h-[60] border-border/50 hover:border-border/60 transition-colors justify-center duration-300">
          <CardContent className="flex items-center gap-5">
            <div className="flex shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <MonitorSmartphone className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Devices</p>
              <p className="text-2xl font-bold metric-value">{stats.total}</p>
            </div>            
          </CardContent>
        </Card>
        <Card className="size h-[60] justify-center border-emerald-500/20 hover:border-border/60 transition-colors duration-300">
          <CardContent className="pt-5 px-5 pb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
              <Wifi className="size-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Online</p>
              <p className="text-2xl font-bold text-emerald-400 metric-value">{stats.online}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="h-[60] justify-center border-red-500/20 hover:border-border/60 transition-colors duration-300">
          <CardContent className="pt-5 px-5 pb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-500/10">
              <WifiOff className="size-5 text-red-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Offline</p>
              <p className="text-2xl font-bold text-red-400 metric-value">{stats.offline}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="h-[60] justify-center border-amber-500/20 hover:border-border/60 transition-colors duration-300">
          <CardContent className="pt-5 px-5 pb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
              <AlertTriangle className="size-5 text-amber-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Warning / Error</p>
              <p className="text-2xl font-bold text-amber-400 metric-value">{stats.warning}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/50 hover:border-border/60 transition-colors duration-300 animate-slide-up stagger-2">
        <CardContent className="pt-5 px-5 pb-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input placeholder="Search devices..." className="pl-9 h-8 text-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            {/* Action Buttons Immediately Next to Search */}
            <div className="flex flex-wrap items-center gap-2">
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="h-8 text-xs gap-1.5">
                    <Plus className="size-3.5" />
                    Add Device
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Register & Provision MQTT Device</DialogTitle>
                    <DialogDescription>
                      Daftarkan sensor/perangkat baru dan buat binding topik otomatis pada RabbitMQ Exchange (`amq.topic`).
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-2">
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Device Name</Label>
                        <Input
                          placeholder="e.g. Temp Sensor A2"
                          value={newDevice.name}
                          onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Device Type</Label>
                          <Select value={newDevice.type} onValueChange={(v) => setNewDevice({ ...newDevice, type: v })}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {deviceTypes.map((t) => (
                                <SelectItem key={t} value={t}>{t}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Target Gateway</Label>
                          <Select value={newDevice.gatewayId} onValueChange={(v) => setNewDevice({ ...newDevice, gatewayId: v })}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {availableGateways.map((g) => (
                                <SelectItem key={g} value={g}>{g}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Factory Site</Label>
                        <Select value={newDevice.siteId} onValueChange={(v) => setNewDevice({ ...newDevice, siteId: v })}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableSites.map((s) => (
                              <SelectItem key={s.id} value={`SITE-${s.code}`}>
                                {s.code} — {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="rounded-md bg-muted/40 border border-border/50 p-3 text-xs space-y-1 font-mono">
                        <div className="text-muted-foreground font-sans font-medium">Auto-Provisioned MQTT Topic Pattern:</div>
                        <div className="text-emerald-400">
                          iiot/{newDevice.siteId.toLowerCase()}/{newDevice.gatewayId.toLowerCase()}/dev-xxx/telemetry
                        </div>
                        <div className="text-cyan-400">
                          iiot/{newDevice.siteId.toLowerCase()}/{newDevice.gatewayId.toLowerCase()}/dev-xxx/command
                        </div>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleAddDevice}>Provision & Add Device</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/*<Dialog open={gatewayDialogOpen} onOpenChange={setGatewayDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10">
                    <Radio className="size-3.5" />
                    Add Gateway
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Register & Provision New IIoT Gateway</DialogTitle>
                    <DialogDescription>
                      Daftarkan perangkat Edge Gateway baru dan buat *namespace* topik MQTT pada RabbitMQ Broker (`amq.topic`).
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Gateway Name *</Label>
                        <Input
                          placeholder="e.g. Assembly Line C Gateway"
                          value={newGw.name}
                          onChange={(e) => setNewGw({ ...newGw, name: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Gateway Code / ID (Opsional)</Label>
                        <Input
                          placeholder="Auto: GW-ASSE-F06"
                          className="font-mono"
                          value={newGw.gatewayId}
                          onChange={(e) => setNewGw({ ...newGw, gatewayId: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Factory Site</Label>
                        <Select value={newGw.siteId} onValueChange={(v) => setNewGw({ ...newGw, siteId: v })}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableSites.map((s) => (
                              <SelectItem key={s.id} value={`SITE-${s.code}`}>
                                {s.code} — {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Communication Protocol</Label>
                        <Select value={newGw.protocol} onValueChange={(v) => setNewGw({ ...newGw, protocol: v })}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="MQTT">MQTT (RabbitMQ Broker :1883)</SelectItem>
                            <SelectItem value="OPC-UA">OPC-UA Bridge (:4840)</SelectItem>
                            <SelectItem value="Modbus TCP">Modbus TCP Bridge (:502)</SelectItem>
                            <SelectItem value="LoRaWAN">LoRaWAN Packet Forwarder (:1700)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1.5 col-span-2">
                        <Label className="text-xs">Gateway Local IP Address</Label>
                        <Input
                          className="font-mono"
                          placeholder="192.168.1.110"
                          value={newGw.ip}
                          onChange={(e) => setNewGw({ ...newGw, ip: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Port</Label>
                        <Input
                          className="font-mono"
                          value={newGw.port}
                          onChange={(e) => setNewGw({ ...newGw, port: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setGatewayDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleAddGateway}>Register & Provision Gateway</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>*/}
            </div>

            <Tabs value={statusFilter} onValueChange={setStatusFilter} className="lg:ml-auto">
              <TabsList className="h-8">
                <TabsTrigger value="all" className={`text-xs px-3 h-7 ${statusFilter === 'all' ? 'bg-primary/15 text-primary' : ''}`}>All</TabsTrigger>
                <TabsTrigger value="online" className={`text-xs px-3 h-7 ${statusFilter === 'online' ? tabActiveClass.online : ''}`}>Online</TabsTrigger>
                <TabsTrigger value="offline" className={`text-xs px-3 h-7 ${statusFilter === 'offline' ? tabActiveClass.offline : ''}`}>Offline</TabsTrigger>
                <TabsTrigger value="warning" className={`text-xs px-3 h-7 ${statusFilter === 'warning' ? tabActiveClass.warning : ''}`}>Warning</TabsTrigger>
                <TabsTrigger value="error" className={`text-xs px-3 h-7 ${statusFilter === 'error' ? tabActiveClass.error : ''}`}>Error</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="max-h-[calc(100vh-380px)] overflow-y-auto rounded-lg border border-border/40 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/30">
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">Name & MQTT Topic</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">Type</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">Status</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60 hidden md:table-cell">Last Seen</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60 hidden lg:table-cell">Metrics</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60 text-right">MQTT & Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-16 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Inbox className="size-8 text-muted-foreground/30" />
                        <p className="text-sm font-medium text-muted-foreground">No devices found</p>
                        <p className="text-xs text-muted-foreground/50">Try adjusting your search or filter criteria.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((device) => {
                    const sc = statusConfig[device.status] || statusConfig.online
                    const ext = device as DeviceStatus & { siteId?: string; gatewayId?: string; mqttTopics?: { telemetryTopic?: string } }
                    const mqttTopic = ext.mqttTopics?.telemetryTopic || `iiot/${(ext.siteId || 'site-jkt-01').toLowerCase()}/${(ext.gatewayId || 'gw-a1-f01').toLowerCase()}/${device.id.toLowerCase()}/telemetry`
                    return (
                      <TableRow key={device.id} className={`hover:bg-muted/20 transition-colors duration-150 ${device.status === 'error' ? 'bg-red-500/5' : device.status === 'warning' ? 'bg-amber-500/5' : ''}`}>
                        <TableCell className="py-3">
                          <div className="font-medium flex items-center gap-2 flex-wrap">
                            <span>{device.name}</span>
                            <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0 border-cyan-500/30 text-cyan-400">
                              MQTT
                            </Badge>
                            {ext.siteId && (
                              <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0 border-border/60 text-muted-foreground">
                                {ext.siteId}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono">
                            {device.id} • <span className="text-muted-foreground/70">{mqttTopic}</span>
                          </div>
                        </TableCell>
                        <TableCell className="py-3">
                          <Badge variant="secondary" className="text-xs font-normal">{device.type}</Badge>
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="flex items-center gap-2">
                            <span className={`size-2 rounded-full ${device.status === 'online' ? 'bg-emerald-400' : device.status === 'offline' ? 'bg-red-400' : 'bg-amber-400'}`} />
                            <Badge variant="outline" className={`${sc.bg} ${sc.color} ${sc.border} ring-2 ${sc.ring} text-xs`} style={{ boxShadow: 'none' }}>{sc.label}</Badge>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm text-muted-foreground font-mono py-3">
                          {formatTime(device.lastSeen)}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell py-3">
                          {formatMetrics(device.metrics)}
                        </TableCell>
                        <TableCell className="text-right py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Inspect MQTT Topics & Send Command"
                              className="h-8 px-2 text-xs gap-1 text-cyan-400 hover:text-cyan-300"
                              onClick={() => {
                                setSelectedDevice(device)
                                setMqttModalOpen(true)
                              }}
                            >
                              <Send className="size-3.5" />
                              <span className="hidden sm:inline">Command</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Inspect Device"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                setSelectedDevice(device)
                                setMqttModalOpen(true)
                              }}
                            >
                              <Eye className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Delete Device"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-red-400"
                              onClick={() => handleDeleteDevice(device)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Showing {filtered.length} of {devices.length} devices</span>
            <span className="font-mono text-[11px] flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 className="size-3.5" />
              RabbitMQ Topic Exchange Bound (`amq.topic`)
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Dialog: Device MQTT Topics & Downlink Command Publisher */}
      <Dialog open={mqttModalOpen} onOpenChange={setMqttModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Radio className="size-4 text-cyan-400" />
              <span>RabbitMQ MQTT Control — {selectedDevice?.name} ({selectedDevice?.id})</span>
            </DialogTitle>
            <DialogDescription>
              Lihat topik MQTT perangkat dan kirim perintah *downlink* melalui RabbitMQ Exchange `amq.topic`.
            </DialogDescription>
          </DialogHeader>
          {selectedDevice && (
            <div className="space-y-4 py-2 text-xs">
              <div className="rounded-lg border border-border/50 bg-muted/30 p-3 space-y-1.5 font-mono">
                <div className="text-muted-foreground font-sans font-semibold mb-1">Provisioned RabbitMQ MQTT Topics:</div>
                <div>
                  <span className="text-muted-foreground">Uplink Telemetry: </span>
                  <span className="text-emerald-400">iiot/site-jkt-01/gw-a1-f01/{selectedDevice.id.toLowerCase()}/telemetry</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Uplink Status/LWT: </span>
                  <span className="text-emerald-400">iiot/site-jkt-01/gw-a1-f01/{selectedDevice.id.toLowerCase()}/status</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Downlink Command: </span>
                  <span className="text-cyan-400">iiot/site-jkt-01/gw-a1-f01/{selectedDevice.id.toLowerCase()}/command</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Downlink OTA: </span>
                  <span className="text-amber-400">iiot/site-jkt-01/gw-a1-f01/{selectedDevice.id.toLowerCase()}/ota</span>
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">MQTT Command Action</Label>
                    <Select value={mqttCommand} onValueChange={setMqttCommand}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="reboot">Reboot Device</SelectItem>
                        <SelectItem value="calibrate">Calibrate Sensor Zero</SelectItem>
                        <SelectItem value="set-interval">Set Telemetry Interval</SelectItem>
                        <SelectItem value="ota-update">Trigger Firmware OTA</SelectItem>
                        <SelectItem value="reset-alarm">Reset Local Alarm Latch</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">MQTT QoS Level</Label>
                    <Select value={mqttQos} onValueChange={(v) => setMqttQos(v as '0' | '1' | '2')}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">QoS 0 — At most once</SelectItem>
                        <SelectItem value="1">QoS 1 — At least once</SelectItem>
                        <SelectItem value="2">QoS 2 — Exactly once</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">JSON Payload Parameters</Label>
                  <Input
                    className="font-mono text-xs"
                    value={mqttCustomPayload}
                    onChange={(e) => setMqttCustomPayload(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMqttModalOpen(false)}>Close</Button>
            <Button onClick={handlePublishCommand} disabled={isPublishing} className="gap-2">
              <Send className="size-3.5" />
              {isPublishing ? 'Publishing...' : 'Publish to RabbitMQ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Device Warning Confirmation Dialog */}
      <Dialog open={!!deviceToDelete} onOpenChange={(open) => !open && setDeviceToDelete(null)}>
        <DialogContent className="sm:max-w-[440px] border-red-500/40">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-400">
              <AlertTriangle className="size-5 text-red-400 shrink-0" />
              Peringatan Hapus Perangkat (Cascade Delete)
            </DialogTitle>
            <DialogDescription>
              Anda akan menghapus perangkat <span className="font-semibold text-foreground">{deviceToDelete?.name}</span> (<span className="font-mono text-foreground">{deviceToDelete?.id}</span>).
            </DialogDescription>
          </DialogHeader>
          <Separator />
          {deviceToDelete && (
            <div className="space-y-3 py-1">
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs space-y-1.5">
                <p className="font-semibold text-red-400 flex items-center gap-1.5">
                  <AlertTriangle className="size-4 shrink-0" />
                  Tindakan ini tidak dapat dibatalkan!
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Menghapus perangkat <span className="font-mono text-foreground">{deviceToDelete.id}</span> akan otomatis menghapus seluruh riwayat data **Telemetry** di database dan menonaktifkan topik MQTT perangkat pada RabbitMQ Broker.
                </p>
              </div>
            </div>
          )}
          <Separator />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeviceToDelete(null)} disabled={isDeletingDevice}>
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeleteDevice}
              disabled={isDeletingDevice}
              className="gap-1.5"
            >
              <Trash2 className="size-3.5" />
              {isDeletingDevice ? 'Menghapus...' : 'Ya, Hapus Perangkat'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
