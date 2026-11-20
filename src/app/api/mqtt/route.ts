import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  getRabbitMQStatus,
  publishToRabbitMQ,
  buildDeviceTopics,
  buildUnsTopic,
  parseUnsTopic,
  type UnsElectricPayload,
  type UnsOeePayload,
} from '@/lib/rabbitmq'

export async function GET() {
  try {
    const status = await getRabbitMQStatus()
    return NextResponse.json({ data: status })
  } catch (error) {
    console.error('[API /api/mqtt GET]', error)
    return NextResponse.json(
      { error: 'Failed to retrieve RabbitMQ MQTT Broker status' },
      { status: 500 }
    )
  }
}

function isUnsElectricPayload(obj: unknown): obj is UnsElectricPayload {
  if (!obj || typeof obj !== 'object') return false
  const rec = obj as Record<string, unknown>
  return typeof rec.meter_id === 'string' && typeof rec.metrics === 'object' && rec.metrics !== null
}

function isUnsOeePayload(obj: unknown): obj is UnsOeePayload {
  if (!obj || typeof obj !== 'object') return false
  const rec = obj as Record<string, unknown>
  return (
    typeof rec.asset_id === 'string' &&
    typeof rec.machine_state === 'object' &&
    rec.machine_state !== null &&
    typeof rec.production_counts === 'object' &&
    rec.production_counts !== null
  )
}

function mapOeeMachineStatus(status: string): string {
  const s = (status || '').toUpperCase()
  if (s === 'RUNNING' || s === 'RUN') return 'running'
  if (s === 'DOWNTIME' || s === 'FAULT' || s === 'ERROR' || s === 'BREAKDOWN') return 'error'
  if (s === 'MAINTENANCE') return 'maintenance'
  return 'idle'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Support ISA-95 UNS Electric OR OEE/Status payloads at root OR nested under `payload`
    const unsPayload: UnsElectricPayload | null = isUnsElectricPayload(body)
      ? body
      : isUnsElectricPayload(body?.payload)
        ? body.payload
        : null

    const oeePayload: UnsOeePayload | null = isUnsOeePayload(body)
      ? body
      : isUnsOeePayload(body?.payload)
        ? body.payload
        : null

    const {
      deviceId = unsPayload?.meter_id || oeePayload?.asset_id || 'DEV-001',
      siteId = 'site-jkt-01',
      gatewayId = 'gw-a1-f01',
      action = unsPayload || oeePayload ? 'telemetry' : 'command',
      command,
      topic: customTopic,
      qos = 1,
      payload = {},
    } = body

    const defaultUnsTopic = unsPayload
      ? buildUnsTopic({
          enterprise: body.enterprise || 'Wavin',
          site: body.site || 'Batang',
          area: body.area || 'Extrution',
          line: body.line || 'Line_1',
          cell: body.cell || 'Extrude',
          functionalDomain: body.functionalDomain || 'Wages',
          metric: body.metric || 'Electric',
        })
      : oeePayload
        ? buildUnsTopic({
            enterprise: body.enterprise || 'Wavin',
            site: body.site || 'Batang',
            area: body.area || 'Extrution',
            line: body.line || 'Line_1',
            cell: body.cell || oeePayload.asset_id,
            functionalDomain: 'OEE',
            metric: 'Status',
          })
        : null

    const topics = buildDeviceTopics(deviceId, siteId, gatewayId)
    let targetTopic = customTopic || defaultUnsTopic || topics.commandTopic
    let direction: 'uplink' | 'downlink' = 'downlink'

    if (action === 'telemetry' || unsPayload || oeePayload) {
      targetTopic = customTopic || defaultUnsTopic || topics.telemetryTopic
      direction = 'uplink'
    } else if (action === 'ota') {
      targetTopic = customTopic || topics.otaTopic
      direction = 'downlink'
    } else if (action === 'alarm') {
      targetTopic = customTopic || topics.alarmTopic
      direction = 'uplink'
    }

    const finalPayload = unsPayload
      ? unsPayload
      : oeePayload
        ? oeePayload
        : command
          ? {
              command,
              deviceId,
              issuedAt: new Date().toISOString(),
              ...payload,
            }
          : payload

    let persisted: Record<string, unknown> | null = null
    const parsedUns = parseUnsTopic(targetTopic)

    // 1. Persist ISA-95 UNS Electric payload
    if (unsPayload) {
      const m = unsPayload.metrics
      const ts = unsPayload.timestamp ? new Date(unsPayload.timestamp) : new Date()
      const validTs = Number.isNaN(ts.getTime()) ? new Date() : ts
      const reactiveKvarh = m.total_energy_react_kvarh ?? m['total_energy _react_kvarh']

      try {
        const siteHint = parsedUns?.site || 'Batang'
        const siteRecord =
          (await db.site.findFirst({
            where: {
              OR: [
                { name: { contains: siteHint } },
                { code: { contains: siteHint.toUpperCase() } },
              ],
            },
          })) || (await db.site.findFirst())

        const existingDev = await db.device.findFirst({
          where: { OR: [{ deviceId: unsPayload.meter_id }, { id: unsPayload.meter_id }] },
        })
        const devRecord =
          existingDev ||
          (await db.device.create({
            data: {
              id: unsPayload.meter_id,
              deviceId: unsPayload.meter_id,
              name: parsedUns
                ? `${parsedUns.area} ${parsedUns.line} ${parsedUns.cell} (${unsPayload.meter_id})`
                : `Energy Meter (${unsPayload.meter_id})`,
              deviceType: 'Energy Meter',
              protocol: 'MQTT',
              status: unsPayload.quality === 'BAD' ? 'error' : 'online',
              lastSeen: validTs,
              siteId: siteRecord?.id || 'SITE-BTG',
            },
          }))

        if (existingDev) {
          await db.device.update({
            where: { id: existingDev.id },
            data: {
              status: unsPayload.quality === 'BAD' ? 'error' : 'online',
              lastSeen: validTs,
            },
          })
        }

        const energyRow = await db.energyReading.create({
          data: {
            meterId: unsPayload.meter_id,
            kwh: Number(m.total_energy_act_kwh ?? m.active_power_kw ?? 0),
            voltage: m.voltage_avg_v !== undefined ? Number(m.voltage_avg_v) : null,
            current: m.current_l1_a !== undefined ? Number(m.current_l1_a) : null,
            powerFactor: m.power_factor !== undefined ? Number(m.power_factor) : null,
            timestamp: validTs,
          },
        })

        const metricRows: Array<{ deviceId: string; metric: string; value: number; unit: string; timestamp: Date }> = []
        const addMetric = (key: string, val: number | undefined, unit: string) => {
          if (typeof val === 'number' && Number.isFinite(val)) {
            metricRows.push({ deviceId: devRecord.id, metric: key, value: val, unit, timestamp: validTs })
          }
        }
        addMetric('active_power_kw', m.active_power_kw, 'kW')
        addMetric('reactive_power_kvar', m.reactive_power_kvar, 'kVAR')
        addMetric('apparent_power_kva', m.apparent_power_kva, 'kVA')
        addMetric('power_factor', m.power_factor, '')
        addMetric('total_energy_act_kwh', m.total_energy_act_kwh, 'kWh')
        addMetric('total_energy_react_kvarh', reactiveKvarh, 'kVARh')
        addMetric('voltage_avg_v', m.voltage_avg_v, 'V')
        addMetric('current_l1_a', m.current_l1_a, 'A')
        addMetric('current_l2_a', m.current_l2_a, 'A')
        addMetric('current_l3_a', m.current_l3_a, 'A')
        addMetric('earth_leakage_ma', m.earth_leakage_ma, 'mA')

        if (metricRows.length > 0) {
          await db.telemetry.createMany({ data: metricRows })
        }

        persisted = {
          type: 'uns_electric',
          deviceId: devRecord.deviceId,
          energyReadingId: energyRow.id,
          telemetryCount: metricRows.length,
        }
      } catch (dbErr) {
        console.error('[API /api/mqtt POST] Electric DB persist warning:', dbErr)
      }
    }

    // 2. Persist ISA-95 UNS OEE/Status payload (Machine + Production + Downtime Alarm)
    if (oeePayload) {
      const ts = oeePayload.timestamp ? new Date(oeePayload.timestamp) : new Date()
      const validTs = Number.isNaN(ts.getTime()) ? new Date() : ts
      const st = oeePayload.machine_state
      const pc = oeePayload.production_counts

      const totalCount = (pc.good_count || 0) + (pc.reject_count || 0)
      const quality = totalCount > 0 ? Math.round(((pc.good_count / totalCount) * 100) * 10) / 10 : 100
      const performance =
        pc.target_speed_bpm > 0
          ? Math.round(Math.min(100, (pc.actual_speed_bpm / pc.target_speed_bpm) * 100) * 10) / 10
          : 0
      const mappedStatus = mapOeeMachineStatus(st.status)
      const availability = mappedStatus === 'running' ? 95.0 : mappedStatus === 'idle' ? 80.0 : 65.0
      const oee = Math.round(((availability * performance * quality) / 10000) * 10) / 10

      try {
        const siteHint = parsedUns?.site || 'Batang'
        const siteRecord =
          (await db.site.findFirst({
            where: {
              OR: [
                { name: { contains: siteHint } },
                { code: { contains: siteHint.toUpperCase() } },
              ],
            },
          })) || (await db.site.findFirst())

        const machine = await db.machine.upsert({
          where: { id: oeePayload.asset_id },
          update: {
            status: mappedStatus,
            oee,
            availability,
            performance,
            quality,
          },
          create: {
            id: oeePayload.asset_id,
            name: parsedUns
              ? `${parsedUns.area} ${parsedUns.line} - ${parsedUns.cell} (${oeePayload.asset_id})`
              : `Machine ${oeePayload.asset_id}`,
            machineType: parsedUns?.cell || 'Production Machine',
            status: mappedStatus,
            oee,
            availability,
            performance,
            quality,
            siteId: siteRecord?.id || 'SITE-BTG',
          },
        })

        const prodId = oeePayload.batch_id || `PO-${oeePayload.asset_id}`
        const productionOrder = await db.production.upsert({
          where: { id: prodId },
          update: {
            productName: oeePayload.sku,
            actualCount: pc.good_count,
            defectCount: pc.reject_count,
            status: mappedStatus === 'running' ? 'running' : mappedStatus === 'error' ? 'paused' : 'idle',
          },
          create: {
            id: prodId,
            machineId: machine.id,
            productName: oeePayload.sku,
            targetCount: Math.max(pc.good_count, (pc.target_speed_bpm || 100) * 60),
            actualCount: pc.good_count,
            defectCount: pc.reject_count,
            startTime: validTs,
            status: mappedStatus === 'running' ? 'running' : 'paused',
          },
        })

        let alarmIdCreated: string | null = null
        if (mappedStatus === 'error' || st.status.toUpperCase() === 'DOWNTIME') {
          const alarmCode = `ALM-OEE-${oeePayload.asset_id}-${st.reason_code || st.code}-${Date.now().toString(36).toUpperCase()}`
          const alarm = await db.alarm.create({
            data: {
              alarmId: alarmCode,
              severity: st.sub_status === 'UNPLANNED_BREAKDOWN' ? 'critical' : 'warning',
              source: `${oeePayload.asset_id}${parsedUns ? ` (${parsedUns.line})` : ''}`,
              message: `[${st.reason_code || `CODE-${st.code}`}] ${st.reason_desc || st.sub_status || st.status}`,
              description: `Shift: ${oeePayload.shift} | Batch: ${oeePayload.batch_id} | SKU: ${oeePayload.sku} | Sub-status: ${st.sub_status || '-'}`,
              status: 'active',
              createdAt: validTs,
            },
          })
          alarmIdCreated = alarm.alarmId
        }

        persisted = {
          type: 'uns_oee_status',
          machineId: machine.id,
          productionId: productionOrder.id,
          calculatedOee: { oee, availability, performance, quality },
          alarmCreated: alarmIdCreated,
        }
      } catch (dbErr) {
        console.error('[API /api/mqtt POST] OEE DB persist warning:', dbErr)
      }
    }

    const result = await publishToRabbitMQ({
      topic: targetTopic,
      deviceId,
      direction,
      qos,
      payload: finalPayload as unknown as Record<string, unknown>,
    })

    return NextResponse.json({
      success: true,
      routed: result.routed,
      mode: result.mode,
      uns: parsedUns,
      persisted,
      data: result.message,
    })
  } catch (error) {
    console.error('[API /api/mqtt POST]', error)
    return NextResponse.json(
      { error: 'Failed to publish MQTT message to RabbitMQ' },
      { status: 500 }
    )
  }
}
