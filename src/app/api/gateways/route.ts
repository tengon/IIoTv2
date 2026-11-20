import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { publishToRabbitMQ, RABBITMQ_CONFIG } from '@/lib/rabbitmq'

export interface ManagedGateway {
  id: string
  name: string
  gatewayId: string
  siteId: string
  protocol: string
  status: 'online' | 'offline' | 'degraded'
  firmware: string
  ip: string
  port: number
  deviceCount: number
  uptime: string
  mqttNamespace: string
  brokerEndpoint: string
}

export async function GET() {
  try {
    const dbGateways = await db.gateway.findMany({
      include: {
        site: true,
        _count: {
          select: { devices: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const formatted: ManagedGateway[] = dbGateways.map((g) => {
      const siteCode = g.site?.code ? `SITE-${g.site.code}` : g.siteId
      return {
        id: g.id,
        name: g.name,
        gatewayId: g.gatewayId,
        siteId: siteCode,
        protocol: g.protocol,
        status: (g.status as ManagedGateway['status']) || 'online',
        firmware: g.firmware || g.firmwareVer || 'v3.2.1',
        ip: g.ip || '192.168.1.101',
        port: g.port || 1883,
        deviceCount: g._count?.devices ?? 0,
        uptime: g.status === 'offline' ? '-' : '30d 12h',
        mqttNamespace: `iiot/${siteCode.toLowerCase()}/${g.gatewayId.toLowerCase()}/#`,
        brokerEndpoint: `mqtt://${RABBITMQ_CONFIG.host}:${RABBITMQ_CONFIG.mqttPort}`,
      }
    })

    return NextResponse.json({ data: formatted, total: formatted.length })
  } catch (error) {
    console.error('[GET /api/gateways]', error)
    return NextResponse.json({ error: 'Failed to fetch gateways from database' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      name,
      gatewayId: customGatewayId,
      siteId = 'SITE-JKT-01',
      protocol = 'MQTT',
      ip = '192.168.1.110',
      port = 1883,
      firmware = 'v3.2.1',
    } = body

    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Gateway name is required' }, { status: 400 })
    }

    const existingGws = await db.gateway.findMany({ select: { id: true, gatewayId: true } })
    const maxNum = existingGws.reduce((max, g) => {
      const n = parseInt(g.id.replace(/\D/g, ''), 10)
      return Number.isFinite(n) && n > max ? n : max
    }, 5)
    const nextIdx = maxNum + 1
    const id = `GW-${String(nextIdx).padStart(3, '0')}`
    const gatewayId = (
      customGatewayId?.trim() ||
      `GW-${name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4)}-F0${nextIdx}`
    ).toUpperCase()

    // Resolve siteId in DB (match by id or code)
    const cleanCode = siteId.replace(/^SITE-/i, '')
    const siteRecord =
      (await db.site.findFirst({
        where: { OR: [{ id: siteId }, { code: cleanCode }, { code: siteId }] },
      })) || (await db.site.findFirst())

    const resolvedSiteId = siteRecord?.id || 'SITE-001'

    const createdDb = await db.gateway.create({
      data: {
        id,
        name: name.trim(),
        gatewayId,
        protocol,
        status: 'online',
        firmware,
        firmwareVer: firmware,
        ip,
        port: Number(port) || 1883,
        siteId: resolvedSiteId,
      },
    })

    const mqttNamespace = `iiot/${siteId.toLowerCase()}/${gatewayId.toLowerCase()}/#`
    const newGateway: ManagedGateway = {
      id: createdDb.id,
      name: createdDb.name,
      gatewayId: createdDb.gatewayId,
      siteId,
      protocol: createdDb.protocol,
      status: 'online',
      firmware: createdDb.firmware || firmware,
      ip: createdDb.ip || ip,
      port: createdDb.port || 1883,
      deviceCount: 0,
      uptime: '0d 0h (Just provisioned)',
      mqttNamespace,
      brokerEndpoint: `mqtt://${RABBITMQ_CONFIG.host}:${RABBITMQ_CONFIG.mqttPort}`,
    }

    const gwStatusTopic = `iiot/${siteId.toLowerCase()}/${gatewayId.toLowerCase()}/gateway/status`
    await publishToRabbitMQ({
      topic: gwStatusTopic,
      deviceId: gatewayId,
      direction: 'uplink',
      qos: 1,
      payload: {
        event: 'gateway.provisioned',
        gatewayId,
        name: newGateway.name,
        protocol: newGateway.protocol,
        ip: newGateway.ip,
        port: newGateway.port,
        siteId,
        mqttNamespace,
      },
    })

    return NextResponse.json(
      {
        data: newGateway,
        provisioning: {
          brokerUrl: `mqtt://${RABBITMQ_CONFIG.host}:${RABBITMQ_CONFIG.mqttPort}`,
          wsBrokerUrl: `ws://${RABBITMQ_CONFIG.host}:${RABBITMQ_CONFIG.wsMqttPort}/ws`,
          username: RABBITMQ_CONFIG.user,
          exchange: RABBITMQ_CONFIG.exchange,
          clientId: `iiot-gw-${gatewayId.toLowerCase()}`,
          publishTopicPattern: `iiot/${siteId.toLowerCase()}/${gatewayId.toLowerCase()}/{deviceId}/telemetry`,
          subscribeCommandTopic: `iiot/${siteId.toLowerCase()}/${gatewayId.toLowerCase()}/+/command`,
        },
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('[POST /api/gateways]', error)
    return NextResponse.json({ error: 'Failed to register gateway in database' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Gateway id is required' }, { status: 400 })
    }

    const found = await db.gateway.findFirst({
      where: { OR: [{ id }, { gatewayId: id }] },
    })
    if (!found) {
      return NextResponse.json({ error: 'Gateway not found' }, { status: 404 })
    }

    // Cascade delete devices and telemetry attached to this gateway
    const gwDevices = await db.device.findMany({
      where: { gatewayId: found.id },
      select: { id: true, deviceId: true },
    })
    const deviceIds = gwDevices.map((d) => d.id)

    const [delTelemetry, delDevices, removed] = await db.$transaction([
      db.telemetry.deleteMany({ where: { deviceId: { in: deviceIds } } }),
      db.device.deleteMany({ where: { gatewayId: found.id } }),
      db.gateway.delete({ where: { id: found.id } }),
    ])

    return NextResponse.json({
      success: true,
      removed,
      cascaded: {
        devices: delDevices.count,
        telemetry: delTelemetry.count,
        deletedDeviceIds: gwDevices.map((d) => d.deviceId || d.id),
      },
    })
  } catch (error) {
    console.error('[DELETE /api/gateways]', error)
    return NextResponse.json({ error: 'Failed to delete gateway' }, { status: 500 })
  }
}
