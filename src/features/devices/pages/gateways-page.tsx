'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Radio,
  Plus,
  Search,
  Wifi,
  WifiOff,
  AlertTriangle,
  Cpu,
  Globe,
  Server,
  Layers,
  Terminal,
  Trash2,
  Copy,
  Check,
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'

interface Gateway {
  id: string
  name: string
  gatewayId: string
  siteId?: string
  protocol: string
  status: 'online' | 'offline' | 'degraded'
  firmware: string
  ip: string
  port: number
  deviceCount: number
  uptime?: string
  mqttNamespace?: string
  brokerEndpoint?: string
}

const defaultGateways: Gateway[] = [
  { id: 'GW-001', name: 'Floor A Gateway', gatewayId: 'GW-A1-F01', siteId: 'SITE-JKT-01', protocol: 'MQTT', status: 'online', firmware: 'v3.2.1', ip: '192.168.1.101', port: 1883, deviceCount: 24, uptime: '45d 12h', mqttNamespace: 'iiot/site-jkt-01/gw-a1-f01/#' },
  { id: 'GW-002', name: 'Floor B Gateway', gatewayId: 'GW-B1-F01', siteId: 'SITE-JKT-01', protocol: 'OPC-UA', status: 'online', firmware: 'v3.2.0', ip: '192.168.1.102', port: 4840, deviceCount: 18, uptime: '30d 8h', mqttNamespace: 'iiot/site-jkt-01/gw-b1-f01/#' },
  { id: 'GW-003', name: 'Warehouse Gateway', gatewayId: 'GW-WH-F01', siteId: 'SITE-SBY-02', protocol: 'Modbus TCP', status: 'degraded', firmware: 'v3.1.4', ip: '192.168.1.103', port: 502, deviceCount: 12, uptime: '12d 3h', mqttNamespace: 'iiot/site-sby-02/gw-wh-f01/#' },
  { id: 'GW-004', name: 'Utility Gateway', gatewayId: 'GW-UT-F01', siteId: 'SITE-JKT-01', protocol: 'MQTT', status: 'online', firmware: 'v3.2.1', ip: '192.168.1.104', port: 1883, deviceCount: 8, uptime: '60d 1h', mqttNamespace: 'iiot/site-jkt-01/gw-ut-f01/#' },
  { id: 'GW-005', name: 'Outdoor Sensor Hub', gatewayId: 'GW-OS-F01', siteId: 'SITE-SBY-02', protocol: 'LoRaWAN', status: 'offline', firmware: 'v3.0.8', ip: '192.168.2.201', port: 1700, deviceCount: 6, uptime: '-', mqttNamespace: 'iiot/site-sby-02/gw-os-f01/#' },
]

const statusConfig: Record<string, { dotColor: string; label: string; icon: typeof Wifi; colorClass: string }> = {
  online: { dotColor: '#10b981', label: 'Online', icon: Wifi, colorClass: 'text-emerald-400' },
  offline: { dotColor: '#ef4444', label: 'Offline', icon: WifiOff, colorClass: 'text-red-400' },
  degraded: { dotColor: '#f59e0b', label: 'Degraded', icon: AlertTriangle, colorClass: 'text-amber-400' },
}

const statusBadgeConfig: Record<string, { color: string; bg: string; border: string; ring: string }> = {
  online: { color: 'text-emerald-400', bg: 'bg-emerald-400/10', border: 'border-emerald-400/30', ring: 'ring-emerald-400/20' },
  offline: { color: 'text-red-400', bg: 'bg-red-400/10', border: 'border-red-400/30', ring: 'ring-red-400/20' },
  degraded: { color: 'text-amber-400', bg: 'bg-amber-400/10', border: 'border-amber-400/30', ring: 'ring-amber-400/20' },
}

const protocolColors: Record<string, string> = {
  'MQTT': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  'OPC-UA': 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
  'Modbus TCP': 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  'LoRaWAN': 'bg-purple-500/10 text-purple-400 border-purple-500/30',
}

const defaultPorts: Record<string, number> = {
  'MQTT': 1883,
  'OPC-UA': 4840,
  'Modbus TCP': 502,
  'LoRaWAN': 1700,
}

export function GatewaysPage() {
  const [gateways, setGateways] = useState<Gateway[]>(defaultGateways)
  const [availableSites, setAvailableSites] = useState<Array<{ id: string; code: string; name: string }>>([
    { id: 'SITE-001', code: 'JKT-01', name: 'Main Plant - Jakarta' },
    { id: 'SITE-002', code: 'KRW-01', name: 'Manufacturing Plant - Karawang' },
    { id: 'SITE-003', code: 'SBY-01', name: 'Assembly & Logistics - Surabaya' },
    { id: 'SITE-004', code: 'SMG-01', name: 'Regional Plant - Semarang' },
    { id: 'SITE-BTG', code: 'BTG-01', name: 'POEMS Plant - Batang' },
  ])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedGateway, setSelectedGateway] = useState<Gateway | null>(null)
  const [gatewayToDelete, setGatewayToDelete] = useState<Gateway | null>(null)
  const [isDeletingGateway, setIsDeletingGateway] = useState(false)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [newGw, setNewGw] = useState({
    name: '',
    gatewayId: '',
    siteId: 'SITE-JKT-01',
    protocol: 'MQTT',
    ip: '192.168.1.110',
    port: '1883',
    firmware: 'v3.2.1',
  })

  const { lastUpdate } = useIIoTStore()
  const [lastUpdatedText, setLastUpdatedText] = useState('—')

  const fetchGateways = useCallback(async () => {
    try {
      const [res, siteRes] = await Promise.all([
        fetch('/api/gateways', { cache: 'no-store' }),
        fetch('/api/sites', { cache: 'no-store' }),
      ])
      if (res.ok) {
        const json = await res.json()
        if (Array.isArray(json.data)) {
          setGateways(json.data)
        }
      }
      if (siteRes.ok) {
        const json = await siteRes.json()
        if (Array.isArray(json.data) && json.data.length > 0) {
          const sites = json.data.map((s: { id: string; code: string; name: string }) => ({
            id: s.id,
            code: s.code,
            name: s.name,
          }))
          setAvailableSites(sites)
          const validValues = sites.map((s: { code: string }) => `SITE-${s.code}`)
          setNewGw((prev) => (validValues.includes(prev.siteId) ? prev : { ...prev, siteId: validValues[0] }))
        }
      }
    } catch {
      // fallback to defaultGateways
    }
  }, [])

  useEffect(() => {
    fetchGateways()
  }, [fetchGateways])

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

  const onlineCount = gateways.filter((g) => g.status === 'online').length
  const totalDevices = gateways.reduce((sum, g) => sum + g.deviceCount, 0)

  const filteredGateways = useMemo(() => {
    return gateways.filter((gw) => {
      const matchSearch =
        !search ||
        gw.name.toLowerCase().includes(search.toLowerCase()) ||
        gw.gatewayId.toLowerCase().includes(search.toLowerCase()) ||
        gw.protocol.toLowerCase().includes(search.toLowerCase()) ||
        gw.ip.toLowerCase().includes(search.toLowerCase())
      const matchStatus = statusFilter === 'all' || gw.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [gateways, search, statusFilter])

  const previewGwId = (
    newGw.gatewayId.trim() ||
    (newGw.name.trim()
      ? `GW-${newGw.name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}-F0${gateways.length + 1}`
      : `GW-NEW-F0${gateways.length + 1}`)
  ).toLowerCase()

  const handleProtocolChange = (proto: string) => {
    setNewGw((prev) => ({
      ...prev,
      protocol: proto,
      port: String(defaultPorts[proto] || 1883),
    }))
  }

  const handleRegisterGateway = async () => {
    if (!newGw.name.trim()) {
      toast.error('Nama Gateway wajib diisi')
      return
    }
    setIsSubmitting(true)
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
        const created: Gateway = json.data
        setGateways((prev) => [created, ...prev])
        setDialogOpen(false)
        setSelectedGateway(created)
        setNewGw({
          name: '',
          gatewayId: '',
          siteId: 'SITE-JKT-01',
          protocol: 'MQTT',
          ip: '192.168.1.110',
          port: '1883',
          firmware: 'v3.2.1',
        })
        toast.success(`Gateway ${created.gatewayId} berhasil didaftarkan & dihubungkan ke RabbitMQ Broker!`)
      }
    } catch {
      toast.error('Gagal mendaftarkan gateway')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteGateway = (gw: Gateway) => {
    setGatewayToDelete(gw)
  }

  const confirmDeleteGateway = async () => {
    if (!gatewayToDelete) return
    setIsDeletingGateway(true)
    try {
      const res = await fetch(`/api/gateways?id=${encodeURIComponent(gatewayToDelete.id)}`, { method: 'DELETE' })
      if (res.ok) {
        const json = await res.json()
        const cascadedDevices = json.cascaded?.devices ?? 0
        setGateways((prev) => prev.filter((item) => item.id !== gatewayToDelete.id))
        toast.success(`Gateway ${gatewayToDelete.gatewayId} beserta ${cascadedDevices} perangkat terhubung berhasil dihapus`)
        setGatewayToDelete(null)
      }
    } catch {
      toast.error('Gagal menghapus gateway')
    } finally {
      setIsDeletingGateway(false)
    }
  }

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedField(key)
    setTimeout(() => setCopiedField(null), 1500)
  }

  return (
    <div className="space-y-2 animate-slide-up">
     
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 animate-slide-up stagger-1">
        <Card className="h-[60] justify-center border-border/50 hover:border-border/60 transition-colors duration-300">
          <CardContent className="pt-5 px-5 pb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Radio className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Gateways</p>
              <p className="text-2xl font-bold metric-value">{gateways.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="h-[60] justify-center border-emerald-500/20 hover:border-border/60 transition-colors duration-300">
          <CardContent className="pt-5 px-5 pb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
              <Wifi className="size-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Online</p>
              <p className="text-2xl font-bold text-emerald-400 metric-value">{onlineCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="h-[60] justify-center border-amber-500/20 hover:border-border/60 transition-colors duration-300">
          <CardContent className="pt-5 px-5 pb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
              <Layers className="size-5 text-amber-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Connected Devices</p>
              <p className="text-3xl font-bold text-amber-400 metric-value">{totalDevices}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Action Toolbar: Search -> Add Gateway (immediately adjacent) -> Status Tabs on right */}
      <Card className="flex justify-center h-6 border-border/50">
        <CardContent className="py-0 px-5 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Search gateways..."
              className="pl-9 h-8 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-8 text-xs gap-1.5">
                <Plus className="size-3.5" />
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
                    <Select value={newGw.protocol} onValueChange={handleProtocolChange}>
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

                <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 text-xs space-y-1.5 font-mono">
                  <div className="font-sans font-semibold text-cyan-400">
                    Auto-Provisioned RabbitMQ MQTT Namespace:
                  </div>
                  <div className="text-muted-foreground">
                    Uplink Telemetry: <span className="text-emerald-400">iiot/{newGw.siteId.toLowerCase()}/{previewGwId}/+/telemetry</span>
                  </div>
                  <div className="text-muted-foreground">
                    Downlink Command: <span className="text-amber-400">iiot/{newGw.siteId.toLowerCase()}/{previewGwId}/+/command</span>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleRegisterGateway} disabled={isSubmitting}>
                  {isSubmitting ? 'Provisioning...' : 'Register & Provision Gateway'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Tabs value={statusFilter} onValueChange={setStatusFilter} className="sm:ml-auto">
            <TabsList className="h-8">
              <TabsTrigger value="all" className={`text-xs px-3 h-7 ${statusFilter === 'all' ? 'bg-primary/15 text-primary' : ''}`}>All</TabsTrigger>
              <TabsTrigger value="online" className={`text-xs px-3 h-7 ${statusFilter === 'online' ? 'bg-emerald-500/15 text-emerald-400' : ''}`}>Online</TabsTrigger>
              <TabsTrigger value="degraded" className={`text-xs px-3 h-7 ${statusFilter === 'degraded' ? 'bg-amber-500/15 text-amber-400' : ''}`}>Degraded</TabsTrigger>
              <TabsTrigger value="offline" className={`text-xs px-3 h-7 ${statusFilter === 'offline' ? 'bg-red-500/15 text-red-400' : ''}`}>Offline</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 animate-slide-up stagger-2">
        {filteredGateways.map((gw, i) => {
          const sc = statusConfig[gw.status] || statusConfig.online
          const sbc = statusBadgeConfig[gw.status] || statusBadgeConfig.online
          const namespace = gw.mqttNamespace || `iiot/${(gw.siteId || 'site-jkt-01').toLowerCase()}/${gw.gatewayId.toLowerCase()}/#`
          return (
            <Card
              key={gw.id}
              className={`border-border/50 hover:border-border/60 transition-colors duration-300 relative overflow-hidden ${gw.status === 'degraded' ? 'border-amber-500/30' : gw.status === 'offline' ? 'border-red-500/30' : ''}`}
              style={{ animationDelay: `${(i + 2) * 50}ms` }}
            >
              <div className={`absolute top-0 left-0 right-0 h-[2px] ${gw.status === 'online' ? 'bg-emerald-500' : gw.status === 'degraded' ? 'bg-amber-500' : 'bg-red-500'}`} />
              <CardHeader className="pb-3 pt-5">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-base font-semibold">{gw.name}</CardTitle>
                    <p className="text-xs font-mono text-muted-foreground">{gw.gatewayId} • {gw.siteId || 'SITE-JKT-01'}</p>
                  </div>
                  <Badge variant="outline" className={`${sbc.bg} ${sbc.color} ${sbc.border} ring-2 ${sbc.ring} text-xs`} style={{ boxShadow: 'none' }}>
                    <span className="size-1.5 rounded-full mr-1" style={{ backgroundColor: sc.dotColor }} />
                    {sc.label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className={`${protocolColors[gw.protocol] || 'bg-muted text-muted-foreground border-border'} text-xs`}>{gw.protocol}</Badge>
                  <Badge variant="secondary" className="text-xs font-mono">{gw.firmware}</Badge>
                </div>
                <div className="rounded bg-muted/30 border border-border/40 px-2.5 py-1.5 text-[11px] font-mono text-cyan-400 truncate">
                  Topic: {namespace}
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Globe className="size-3" />
                      IP Address
                    </div>
                    <p className="font-mono text-xs">{gw.ip}:{gw.port}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Cpu className="size-3" />
                      Devices
                    </div>
                    <p className="font-mono text-sm font-bold metric-value">{gw.deviceCount}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Server className="size-3" />
                      Firmware
                    </div>
                    <p className="font-mono text-xs">{gw.firmware}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Wifi className="size-3" />
                      Uptime
                    </div>
                    <p className={`font-mono text-xs font-medium ${gw.uptime === '-' ? 'text-red-400' : ''}`}>{gw.uptime}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-border/30 flex items-center justify-between gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1.5 flex-1 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/10"
                    onClick={() => setSelectedGateway(gw)}
                  >
                    <Terminal className="size-3.5" />
                    MQTT Config & Credentials
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-red-400"
                    onClick={() => handleDeleteGateway(gw)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Modal Kredensial & Panduan Koneksi Fisik Edge Gateway ke RabbitMQ */}
      <Dialog open={!!selectedGateway} onOpenChange={(open) => !open && setSelectedGateway(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Terminal className="size-4 text-cyan-400" />
              <span>Gateway Provisioning Config — {selectedGateway?.gatewayId}</span>
            </DialogTitle>
            <DialogDescription>
              Gunakan parameter di bawah ini pada perangkat fisik Edge Gateway / PLC / Node-RED Anda untuk terhubung ke RabbitMQ MQTT Broker.
            </DialogDescription>
          </DialogHeader>
          {selectedGateway && (() => {
            const site = (selectedGateway.siteId || 'site-jkt-01').toLowerCase()
            const gwId = selectedGateway.gatewayId.toLowerCase()
            const pubTopic = `iiot/${site}/${gwId}/dev-001/telemetry`
            const subTopic = `iiot/${site}/${gwId}/+/command`
            const mosquittoCmd = `mosquitto_pub -h localhost -p 1883 -u iiot_admin -P iiot_secret_2026 -t "${pubTopic}" -m '{"temperature":44.2,"humidity":61.5}'`

            return (
              <div className="space-y-3 py-1 text-xs">
                <div className="grid grid-cols-2 gap-2.5 font-mono">
                  <div className="rounded border border-border/50 bg-muted/30 p-2.5">
                    <span className="text-muted-foreground block font-sans text-[11px]">MQTT Broker Host & Port</span>
                    <span className="text-emerald-400">mqtt://localhost:1883</span>
                  </div>
                  <div className="rounded border border-border/50 bg-muted/30 p-2.5">
                    <span className="text-muted-foreground block font-sans text-[11px]">MQTT Client ID</span>
                    <span className="text-cyan-400">iiot-gw-{gwId}</span>
                  </div>
                  <div className="rounded border border-border/50 bg-muted/30 p-2.5">
                    <span className="text-muted-foreground block font-sans text-[11px]">Broker Username / VHost</span>
                    <span>iiot_admin (vhost: /)</span>
                  </div>
                  <div className="rounded border border-border/50 bg-muted/30 p-2.5">
                    <span className="text-muted-foreground block font-sans text-[11px]">Target Exchange</span>
                    <span className="text-amber-400">amq.topic (QoS 1)</span>
                  </div>
                </div>

                <div className="rounded-lg border border-border/50 bg-muted/20 p-3 space-y-2 font-mono">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-sans font-medium">Uplink Telemetry Topic:</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => copyText('pub', pubTopic)}
                    >
                      {copiedField === 'pub' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                    </Button>
                  </div>
                  <div className="text-emerald-400 bg-background/70 px-2.5 py-1.5 rounded">{pubTopic}</div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-muted-foreground font-sans font-medium">Downlink Command Subscription:</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => copyText('sub', subTopic)}
                    >
                      {copiedField === 'sub' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                    </Button>
                  </div>
                  <div className="text-cyan-400 bg-background/70 px-2.5 py-1.5 rounded">{subTopic}</div>
                </div>

                <div className="rounded-lg border border-border/50 bg-muted/20 p-3 space-y-1.5 font-mono">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-sans font-medium">Contoh Pengujian via CLI (mosquitto_pub):</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => copyText('cli', mosquittoCmd)}
                    >
                      {copiedField === 'cli' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                    </Button>
                  </div>
                  <pre className="text-[11px] text-amber-300 bg-background/80 p-2.5 rounded overflow-x-auto whitespace-pre-wrap">
                    {mosquittoCmd}
                  </pre>
                </div>
              </div>
            )
          })()}
          <DialogFooter>
            <Button onClick={() => setSelectedGateway(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cascade Delete Gateway Warning Confirmation Dialog */}
      <Dialog open={!!gatewayToDelete} onOpenChange={(open) => !open && setGatewayToDelete(null)}>
        <DialogContent className="sm:max-w-[460px] border-red-500/40">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-400">
              <AlertTriangle className="size-5 text-red-400 shrink-0" />
              Peringatan Hapus Gateway (Cascade Delete)
            </DialogTitle>
            <DialogDescription>
              Anda akan menghapus gateway <span className="font-semibold text-foreground">{gatewayToDelete?.name}</span> (<span className="font-mono text-foreground">{gatewayToDelete?.gatewayId}</span>).
            </DialogDescription>
          </DialogHeader>
          {gatewayToDelete && (
            <div className="space-y-3 py-2">
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 space-y-2 text-xs">
                <p className="font-semibold text-red-400 flex items-center gap-1.5">
                  <AlertTriangle className="size-4 shrink-0" />
                  PERHATIAN: Seluruh perangkat di bawah Gateway ini akan ikut terhapus!
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Menghapus Gateway <span className="font-mono text-foreground">{gatewayToDelete.gatewayId}</span> akan otomatis menghapus secara permanen:
                </p>
                <ul className="list-disc list-inside space-y-1 text-foreground/90 font-medium pl-1">
                  <li>
                    <span className="font-mono font-bold text-red-400">{gatewayToDelete.deviceCount}</span> Perangkat IoT (Devices) yang terhubung
                  </li>
                  <li>Seluruh riwayat Telemetry dan rute topik MQTT `{gatewayToDelete.mqttNamespace}`</li>
                </ul>
              </div>
              <p className="text-xs text-muted-foreground">
                Apakah Anda yakin ingin melanjutkan penghapusan permanen ini?
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setGatewayToDelete(null)} disabled={isDeletingGateway}>
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeleteGateway}
              disabled={isDeletingGateway}
              className="gap-1.5"
            >
              <Trash2 className="size-3.5" />
              {isDeletingGateway ? 'Menghapus...' : 'Ya, Hapus Gateway & Device'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
