import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import type { TelemetrySeries } from '@/types'

function generateTelemetrySeries(
  deviceId: string,
  metric: string,
  from: number,
  to: number,
  interval: number
): TelemetrySeries {
  const points: Array<{ timestamp: number; value: number }> = []

  const baseValues: Record<string, { base: number; variance: number; unit: string }> = {
    temperature: { base: 42, variance: 8, unit: '°C' },
    vibration: { base: 0.45, variance: 0.3, unit: 'mm/s' },
    pressure: { base: 4.2, variance: 1.5, unit: 'bar' },
    flow: { base: 12.8, variance: 3, unit: 'L/min' },
    power: { base: 45.2, variance: 10, unit: 'kW' },
    rpm: { base: 800, variance: 100, unit: 'rpm' },
    current: { base: 65, variance: 10, unit: 'A' },
    voltage: { base: 380, variance: 6, unit: 'V' },
  }

  const config = baseValues[metric] || { base: 50, variance: 10, unit: '' }
  let value = config.base

  for (let ts = from; ts <= to; ts += interval) {
    const drift = (config.base - value) * 0.05
    const noise = (Math.random() - 0.5) * config.variance * 0.3
    value += drift + noise
    value = Math.max(config.base - config.variance * 2, Math.min(config.base + config.variance * 2, value))

    points.push({
      timestamp: ts,
      value: Math.round(value * 100) / 100,
    })
  }

  return {
    deviceId,
    metric,
    points,
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const deviceId = searchParams.get('deviceId') || 'DEV-001'
    const metric = searchParams.get('metric') || 'temperature'
    const fromParam = searchParams.get('from')
    const toParam = searchParams.get('to')
    const intervalParam = searchParams.get('interval')

    const now = Date.now()
    const from = fromParam ? parseInt(fromParam, 10) : now - 2 * 60 * 60 * 1000
    const to = toParam ? parseInt(toParam, 10) : now
    const interval = intervalParam ? parseInt(intervalParam, 10) : 60000

    const dbRows = await db.telemetry.findMany({
      where: {
        deviceId,
        metric,
      },
      orderBy: { timestamp: 'asc' },
      take: 300,
    })

    const generated = generateTelemetrySeries(deviceId, metric, from, to, interval)
    if (dbRows.length > 0) {
      const dbPoints = dbRows.map((r) => ({
        timestamp: r.timestamp.getTime(),
        value: r.value,
      }))
      // Append real DB points to the series
      generated.points = [...generated.points.slice(0, -dbPoints.length), ...dbPoints]
    }

    return NextResponse.json({
      data: [generated],
      total: generated.points.length,
      dbRecordsCount: dbRows.length,
      from,
      to,
      interval,
    })
  } catch (error) {
    console.error('[GET /api/telemetry]', error)
    return NextResponse.json(
      { error: 'Failed to fetch telemetry' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { deviceId, metric, value, unit = null } = body

    if (!deviceId || !metric || value === undefined) {
      return NextResponse.json(
        { error: 'deviceId, metric, and value are required' },
        { status: 400 }
      )
    }

    const created = await db.telemetry.create({
      data: {
        deviceId,
        metric,
        value: Number(value),
        unit,
      },
    })

    return NextResponse.json({ data: created }, { status: 201 })
  } catch (error) {
    console.error('[POST /api/telemetry]', error)
    return NextResponse.json(
      { error: 'Failed to store telemetry' },
      { status: 500 }
    )
  }
}
