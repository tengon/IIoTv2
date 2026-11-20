import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

function generateEnergyHistory(from: number, to: number, interval: number) {
  const data: Array<{ timestamp: number; kwh: number; voltage: number; current: number; powerFactor: number }> = []
  let kwh = 245.8

  for (let ts = from; ts <= to; ts += interval) {
    kwh += (Math.random() - 0.45) * 4
    data.push({
      timestamp: ts,
      kwh: Math.round(kwh * 100) / 100,
      voltage: 380 + (Math.random() - 0.5) * 6,
      current: 65 + (Math.random() - 0.5) * 10,
      powerFactor: 0.92 + (Math.random() - 0.5) * 0.04,
    })
  }

  return data
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const fromParam = searchParams.get('from')
    const toParam = searchParams.get('to')
    const intervalParam = searchParams.get('interval')
    const meterId = searchParams.get('meterId')

    const now = Date.now()
    const from = fromParam ? parseInt(fromParam, 10) : now - 2 * 60 * 60 * 1000
    const to = toParam ? parseInt(toParam, 10) : now
    const interval = intervalParam ? parseInt(intervalParam, 10) : 60000

    const dbReadings = await db.energyReading.findMany({
      where: {
        ...(meterId ? { meterId } : {}),
        timestamp: {
          gte: new Date(from),
          lte: new Date(to),
        },
      },
      orderBy: { timestamp: 'asc' },
      take: 500,
    })

    if (dbReadings.length > 0) {
      const data = dbReadings.map((r) => ({
        id: r.id,
        meterId: r.meterId,
        timestamp: r.timestamp.getTime(),
        kwh: r.kwh,
        voltage: r.voltage ?? 380,
        current: r.current ?? 65,
        powerFactor: r.powerFactor ?? 0.92,
      }))
      return NextResponse.json({ data, total: data.length, from, to, interval, source: 'database' })
    }

    // If no readings fall in the exact requested window, fetch latest DB readings or fallback
    const latestReadings = await db.energyReading.findMany({
      orderBy: { timestamp: 'asc' },
      take: 120,
    })

    if (latestReadings.length > 0) {
      const data = latestReadings.map((r) => ({
        id: r.id,
        meterId: r.meterId,
        timestamp: r.timestamp.getTime(),
        kwh: r.kwh,
        voltage: r.voltage ?? 380,
        current: r.current ?? 65,
        powerFactor: r.powerFactor ?? 0.92,
      }))
      return NextResponse.json({ data, total: data.length, from, to, interval, source: 'database' })
    }

    const data = generateEnergyHistory(from, to, interval)
    return NextResponse.json({ data, total: data.length, from, to, interval, source: 'generated' })
  } catch (error) {
    console.error('[GET /api/energy]', error)
    return NextResponse.json(
      { error: 'Failed to fetch energy history' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { meterId = 'DEV-006', kwh, voltage = 380, current = 65, powerFactor = 0.93 } = body

    if (kwh === undefined) {
      return NextResponse.json({ error: 'kwh is required' }, { status: 400 })
    }

    const created = await db.energyReading.create({
      data: {
        meterId,
        kwh: Number(kwh),
        voltage: Number(voltage),
        current: Number(current),
        powerFactor: Number(powerFactor),
      },
    })

    return NextResponse.json({ data: created }, { status: 201 })
  } catch (error) {
    console.error('[POST /api/energy]', error)
    return NextResponse.json({ error: 'Failed to store energy reading' }, { status: 500 })
  }
}
