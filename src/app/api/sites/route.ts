import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export interface SiteRecord {
  id: string
  name: string
  code: string
  address: string
  timezone: string
  deviceCount: number
  machineCount: number
  gatewayCount?: number
  status: 'active' | 'inactive' | 'commissioning'
}

export const sitesStore: SiteRecord[] = [
  {
    id: 'SITE-001',
    name: 'Main Plant - Jakarta',
    code: 'JKT-01',
    address: 'Kawasan Industri Pulogadung, Jakarta Timur',
    timezone: 'Asia/Jakarta',
    deviceCount: 5,
    machineCount: 3,
    gatewayCount: 2,
    status: 'active',
  },
  {
    id: 'SITE-002',
    name: 'Manufacturing Plant - Karawang',
    code: 'KRW-01',
    address: 'Kawasan Industri KIIC, Karawang Barat',
    timezone: 'Asia/Jakarta',
    deviceCount: 2,
    machineCount: 3,
    gatewayCount: 1,
    status: 'active',
  },
  {
    id: 'SITE-003',
    name: 'Assembly & Logistics - Surabaya',
    code: 'SBY-01',
    address: 'SIER Industrial Estate, Rungkut, Surabaya',
    timezone: 'Asia/Jakarta',
    deviceCount: 2,
    machineCount: 0,
    gatewayCount: 2,
    status: 'commissioning',
  },
  {
    id: 'SITE-004',
    name: 'Regional Plant - Semarang',
    code: 'SMG-01',
    address: 'Kawasan Industri Wijayakusuma, Semarang',
    timezone: 'Asia/Jakarta',
    deviceCount: 1,
    machineCount: 0,
    gatewayCount: 0,
    status: 'active',
  },
]

export async function GET() {
  try {
    const [dbSites, allGateways, allDevices, allMachines] = await Promise.all([
      db.site.findMany({ orderBy: { createdAt: 'asc' } }),
      db.gateway.findMany({ select: { id: true, siteId: true } }),
      db.device.findMany({ select: { id: true, siteId: true, gatewayId: true } }),
      db.machine.findMany({ select: { id: true, siteId: true } }),
    ])

    const formatted: SiteRecord[] = dbSites.map((s) => {
      const siteGwIds = new Set(allGateways.filter((g) => g.siteId === s.id).map((g) => g.id))
      const siteDevs = allDevices.filter(
        (d) => d.siteId === s.id || (d.gatewayId && siteGwIds.has(d.gatewayId))
      )
      const siteMchs = allMachines.filter((m) => m.siteId === s.id)

      return {
        id: s.id,
        name: s.name,
        code: s.code,
        address: s.address || '',
        timezone: s.timezone || 'Asia/Jakarta',
        deviceCount: siteDevs.length,
        machineCount: siteMchs.length,
        gatewayCount: siteGwIds.size,
        status: (s.status as SiteRecord['status']) || 'active',
      }
    })

    return NextResponse.json({ data: formatted, total: formatted.length })
  } catch (error) {
    console.error('[GET /api/sites]', error)
    return NextResponse.json({ data: sitesStore, total: sitesStore.length })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      name,
      code,
      address = '',
      timezone = 'Asia/Jakarta',
      status = 'active',
      deviceCount = 0,
      machineCount = 0,
    } = body

    if (!name || !code) {
      return NextResponse.json({ error: 'Name and code are required' }, { status: 400 })
    }

    const existingSites = await db.site.findMany({ select: { id: true } })
    const maxNum = existingSites.reduce((max, s) => {
      const n = parseInt(s.id.replace(/\D/g, ''), 10)
      return Number.isFinite(n) && n > max ? n : max
    }, 4)

    const newSiteId = `SITE-${String(maxNum + 1).padStart(3, '0')}`

    const fallbackSite: SiteRecord = {
      id: newSiteId,
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      address: String(address).trim(),
      timezone,
      status: status as SiteRecord['status'],
      deviceCount: Number(deviceCount) || 0,
      machineCount: Number(machineCount) || 0,
      gatewayCount: 0,
    }

    const dbSite = await db.site.create({
      data: {
        id: newSiteId,
        name: fallbackSite.name,
        code: fallbackSite.code,
        address: fallbackSite.address,
        timezone: fallbackSite.timezone,
        status: fallbackSite.status,
      },
    })

    return NextResponse.json(
      {
        data: {
          ...fallbackSite,
          id: dbSite.id,
        },
        success: true,
      },
      { status: 201 }
    )
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to create site'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const { id, name, code, address, timezone, status, deviceCount, machineCount } = body

    if (!id) {
      return NextResponse.json({ error: 'Site ID is required' }, { status: 400 })
    }

    const updated = await db.site.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(code !== undefined ? { code: String(code).trim().toUpperCase() } : {}),
        ...(address !== undefined ? { address: String(address).trim() } : {}),
        ...(timezone !== undefined ? { timezone } : {}),
        ...(status !== undefined ? { status } : {}),
      },
    })

    return NextResponse.json({
      success: true,
      data: {
        id: updated.id,
        name: updated.name,
        code: updated.code,
        address: updated.address || '',
        timezone: updated.timezone,
        status: updated.status,
        deviceCount: deviceCount ?? 0,
        machineCount: machineCount ?? 0,
      },
    })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update site'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const idParam = searchParams.get('id')

    if (!idParam) {
      return NextResponse.json({ error: 'Site ID is required' }, { status: 400 })
    }

    const cleanCode = idParam.replace(/^SITE-/i, '')
    const siteRecord = await db.site.findFirst({
      where: {
        OR: [{ id: idParam }, { code: idParam }, { code: cleanCode }],
      },
    })

    if (!siteRecord) {
      return NextResponse.json({ error: 'Site not found' }, { status: 404 })
    }

    const targetSiteId = siteRecord.id

    // 1. Find all Gateways belonging to this Site
    const siteGateways = await db.gateway.findMany({
      where: { siteId: targetSiteId },
      select: { id: true, gatewayId: true },
    })
    const gatewayIds = siteGateways.map((g) => g.id)

    // 2. Find all Devices belonging directly to this Site OR connected to any of its Gateways
    const siteDevices = await db.device.findMany({
      where: {
        OR: [
          { siteId: targetSiteId },
          ...(gatewayIds.length > 0 ? [{ gatewayId: { in: gatewayIds } }] : []),
        ],
      },
      select: { id: true, deviceId: true },
    })
    const deviceIds = siteDevices.map((d) => d.id)

    // 3. Find all Machines belonging to this Site
    const siteMachines = await db.machine.findMany({
      where: { siteId: targetSiteId },
      select: { id: true },
    })
    const machineIds = siteMachines.map((m) => m.id)

    // 4. Execute Cascade Delete in a single atomic transaction
    const [delTelemetry, delDevices, delGateways, delProduction, delMachines] =
      await db.$transaction([
        db.telemetry.deleteMany({
          where: { deviceId: { in: deviceIds } },
        }),
        db.device.deleteMany({
          where: { id: { in: deviceIds } },
        }),
        db.gateway.deleteMany({
          where: { id: { in: gatewayIds } },
        }),
        db.production.deleteMany({
          where: { machineId: { in: machineIds } },
        }),
        db.machine.deleteMany({
          where: { id: { in: machineIds } },
        }),
        db.site.delete({
          where: { id: targetSiteId },
        }),
      ])

    const idx = sitesStore.findIndex((s) => s.id === targetSiteId)
    if (idx !== -1) {
      sitesStore.splice(idx, 1)
    }

    return NextResponse.json({
      success: true,
      message: 'Site and all associated resources deleted (Cascade Delete)',
      cascaded: {
        devices: delDevices.count,
        gateways: delGateways.count,
        machines: delMachines.count,
        telemetry: delTelemetry.count,
        production: delProduction.count,
        deletedDeviceIds: siteDevices.map((d) => d.deviceId || d.id),
        deletedGatewayIds: siteGateways.map((g) => g.gatewayId || g.id),
        deletedMachineIds: machineIds,
      },
    })
  } catch (error: unknown) {
    console.error('[DELETE /api/sites]', error)
    const msg = error instanceof Error ? error.message : 'Failed to delete site'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
