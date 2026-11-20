import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { buildDeviceTopics, publishToRabbitMQ } from '@/lib/rabbitmq'

export async function GET() {
  try {
    const dbDevices = await db.device.findMany({
      include: {
        gateway: true,
        site: true,
        telemetry: {
          orderBy: { timestamp: 'desc' },
          take: 6,
        },
      },
      orderBy: { createdAt: 'asc' },
    })

    const formatted = dbDevices.map((d) => {
      const metrics: Record<string, number> = {}
      for (const t of d.telemetry) {
        if (!(t.metric in metrics)) {
          metrics[t.metric] = t.value
        }
      }
      if (Object.keys(metrics).length === 0) {
        if (d.signal !== null) metrics.signal = d.signal
        if (d.battery !== null) metrics.battery = d.battery
      }

      const siteCode = d.site?.code ? `SITE-${d.site.code}` : d.siteId
      const gwCode = d.gateway?.gatewayId || 'GW-A1-F01'

      return {
        id: d.deviceId || d.id,
        name: d.name,
        type: d.deviceType,
        protocol: d.protocol,
        gatewayId: gwCode,
        siteId: siteCode,
        status: d.status,
        lastSeen: d.lastSeen ? d.lastSeen.toISOString() : d.updatedAt.toISOString(),
        metrics,
        mqttTopics: buildDeviceTopics(d.deviceId || d.id, siteCode, gwCode),
      }
    })

    return NextResponse.json({ data: formatted, total: formatted.length })
  } catch (error) {
    console.error('[GET /api/devices]', error)
    return NextResponse.json({ error: 'Failed to fetch devices from database' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      name,
      type = 'Temperature',
      protocol = 'MQTT',
      gatewayId = 'GW-A1-F01',
      siteId = 'SITE-JKT-01',
      status = 'online',
    } = body

    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Device name is required' }, { status: 400 })
    }

    const existingDevs = await db.device.findMany({ select: { id: true, deviceId: true } })
    const maxNum = existingDevs.reduce((max, d) => {
      const code = d.deviceId || d.id
      const match = code.match(/^DEV-(\d+)$/)
      return match ? Math.max(max, parseInt(match[1], 10)) : max
    }, 10)

    const id = body.id || `DEV-${String(maxNum + 1).padStart(3, '0')}`
    const mqttTopics = buildDeviceTopics(id, siteId, gatewayId)

    // Resolve Site & Gateway in DB
    const cleanSiteCode = siteId.replace(/^SITE-/i, '')
    const siteRecord =
      (await db.site.findFirst({
        where: { OR: [{ id: siteId }, { code: cleanSiteCode }, { code: siteId }] },
      })) || (await db.site.findFirst())

    const gwRecord = await db.gateway.findFirst({
      where: { OR: [{ id: gatewayId }, { gatewayId }] },
    })

    const saved = await db.device.create({
      data: {
        id,
        deviceId: id,
        name: name.trim(),
        deviceType: type,
        protocol,
        status,
        firmware: 'v2.4.0',
        firmwareVer: 'v2.4.0',
        battery: 100,
        signal: 99,
        lastSeen: new Date(),
        gatewayId: gwRecord?.id || null,
        siteId: siteRecord?.id || 'SITE-001',
      },
    })

    // Seed initial telemetry metric in DB
    const defaultMetric =
      type.toLowerCase() === 'temperature'
        ? { metric: 'temperature', value: 42.0, unit: '°C' }
        : type.toLowerCase() === 'vibration'
          ? { metric: 'vibration', value: 0.42, unit: 'mm/s' }
          : type.toLowerCase() === 'pressure'
            ? { metric: 'pressure', value: 4.5, unit: 'bar' }
            : { metric: 'signal', value: 99, unit: '%' }

    await db.telemetry.create({
      data: {
        deviceId: saved.id,
        metric: defaultMetric.metric,
        value: defaultMetric.value,
        unit: defaultMetric.unit,
      },
    })

    const responseDevice = {
      id: saved.deviceId,
      name: saved.name,
      type: saved.deviceType,
      protocol: saved.protocol,
      gatewayId,
      siteId,
      status: saved.status,
      lastSeen: (saved.lastSeen || new Date()).toISOString(),
      metrics: { [defaultMetric.metric]: defaultMetric.value, battery: 100 },
      mqttTopics,
    }

    await publishToRabbitMQ({
      topic: mqttTopics.statusTopic,
      deviceId: id,
      direction: 'uplink',
      qos: 1,
      payload: {
        event: 'device.provisioned',
        deviceId: id,
        name: saved.name,
        type: saved.deviceType,
        protocol: saved.protocol,
        gatewayId,
        siteId,
        status: saved.status,
      },
    })

    return NextResponse.json({ data: responseDevice }, { status: 201 })
  } catch (error) {
    console.error('[POST /api/devices]', error)
    return NextResponse.json({ error: 'Failed to register device in database' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, status, name, type, gatewayId, command, payload } = body

    const found = await db.device.findFirst({
      where: { OR: [{ id }, { deviceId: id }] },
      include: { site: true, gateway: true },
    })

    if (!found) {
      return NextResponse.json({ error: 'Device not found' }, { status: 404 })
    }

    const updated = await db.device.update({
      where: { id: found.id },
      data: {
        ...(status ? { status } : {}),
        ...(name ? { name } : {}),
        ...(type ? { deviceType: type } : {}),
        lastSeen: new Date(),
      },
    })

    const topics = buildDeviceTopics(
      updated.deviceId,
      found.site?.code || 'SITE-JKT-01',
      gatewayId || found.gateway?.gatewayId || 'GW-A1-F01'
    )

    if (command) {
      await publishToRabbitMQ({
        topic: topics.commandTopic,
        deviceId: updated.deviceId,
        direction: 'downlink',
        qos: 1,
        payload: {
          command,
          targetDevice: updated.deviceId,
          issuedAt: new Date().toISOString(),
          ...(payload || {}),
        },
      })
    }

    return NextResponse.json({ data: updated })
  } catch (error) {
    console.error('[PATCH /api/devices]', error)
    return NextResponse.json({ error: 'Failed to update device' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Device id is required' }, { status: 400 })
    }

    const found = await db.device.findFirst({
      where: { OR: [{ id }, { deviceId: id }] },
    })
    if (!found) {
      return NextResponse.json({ error: 'Device not found' }, { status: 404 })
    }

    await db.telemetry.deleteMany({ where: { deviceId: found.id } })
    await db.device.delete({ where: { id: found.id } })

    const topics = buildDeviceTopics(found.deviceId)
    await publishToRabbitMQ({
      topic: topics.statusTopic,
      deviceId: found.deviceId,
      direction: 'downlink',
      qos: 1,
      payload: {
        event: 'device.decommissioned',
        deviceId: found.deviceId,
        timestamp: new Date().toISOString(),
      },
    })

    return NextResponse.json({ success: true, removedId: id })
  } catch (error) {
    console.error('[DELETE /api/devices]', error)
    return NextResponse.json({ error: 'Failed to delete device' }, { status: 500 })
  }
}
