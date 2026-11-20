import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// Default runtime sensor values per machine for live display enrichment
const defaultRuntimeByMachine: Record<string, { temperature: number; rpm: number; power: number }> = {
  'MCH-001': { temperature: 42.5, rpm: 1200, power: 15.5 },
  'MCH-002': { temperature: 45.2, rpm: 800, power: 22.3 },
  'MCH-003': { temperature: 185.4, rpm: 0, power: 35.2 },
  'MCH-004': { temperature: 28.3, rpm: 60, power: 5.8 },
  'MCH-005': { temperature: 35.1, rpm: 0, power: 8.2 },
  'MCH-006': { temperature: 30.2, rpm: 120, power: 12.1 },
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const siteId = searchParams.get('siteId')
    const status = searchParams.get('status')
    const id = searchParams.get('id')

    if (id) {
      const m = await db.machine.findUnique({ where: { id } })
      if (!m) {
        return NextResponse.json({ error: 'Machine not found' }, { status: 404 })
      }
      const rt = defaultRuntimeByMachine[m.id] || { temperature: 32.0, rpm: 0, power: 10.0 }
      return NextResponse.json({
        data: {
          id: m.id,
          name: m.name,
          type: m.machineType,
          model: m.model,
          manufacturer: m.manufacturer,
          serialNumber: m.serialNumber,
          status: m.status,
          oee: m.oee,
          availability: m.availability,
          performance: m.performance,
          quality: m.quality,
          temperature: rt.temperature,
          rpm: rt.rpm,
          power: rt.power,
          siteId: m.siteId,
        },
      })
    }

    const where: Record<string, unknown> = {}
    if (siteId) where.siteId = siteId
    if (status && status !== 'all') where.status = status

    const rows = await db.machine.findMany({
      where,
      orderBy: { id: 'asc' },
    })

    const data = rows.map((m) => {
      const rt = defaultRuntimeByMachine[m.id] || { temperature: 32.0, rpm: 0, power: 10.0 }
      return {
        id: m.id,
        name: m.name,
        type: m.machineType,
        model: m.model,
        manufacturer: m.manufacturer,
        serialNumber: m.serialNumber,
        status: m.status,
        oee: m.oee,
        availability: m.availability,
        performance: m.performance,
        quality: m.quality,
        temperature: rt.temperature,
        rpm: rt.rpm,
        power: rt.power,
        siteId: m.siteId,
      }
    })

    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    console.error('[GET /api/machines]', error)
    return NextResponse.json(
      { error: 'Failed to fetch machines' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      name,
      type,
      machineType,
      model = null,
      manufacturer = null,
      serialNumber = null,
      status = 'idle',
      siteId = 'SITE-001',
    } = body

    const resolvedType = type || machineType
    if (!name || !resolvedType) {
      return NextResponse.json(
        { error: 'name and type are required' },
        { status: 400 }
      )
    }

    const existing = await db.machine.findMany({ select: { id: true } })
    const maxNum = existing.reduce((max, m) => {
      const match = m.id.match(/^MCH-(\d+)$/)
      return match ? Math.max(max, parseInt(match[1], 10)) : max
    }, 6)
    const id = `MCH-${String(maxNum + 1).padStart(3, '0')}`

    const created = await db.machine.create({
      data: {
        id,
        name: name.trim(),
        machineType: resolvedType,
        model,
        manufacturer,
        serialNumber,
        status,
        oee: 85.0,
        availability: 95.0,
        performance: 92.0,
        quality: 98.0,
        siteId,
      },
    })

    return NextResponse.json(
      {
        data: {
          id: created.id,
          name: created.name,
          type: created.machineType,
          status: created.status,
          oee: created.oee,
          availability: created.availability,
          performance: created.performance,
          quality: created.quality,
          temperature: 28.0,
          rpm: 0,
          power: 5.0,
          siteId: created.siteId,
        },
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('[POST /api/machines]', error)
    return NextResponse.json(
      { error: 'Failed to create machine' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, name, type, status, oee, availability, performance, quality } = body
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    const updated = await db.machine.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(type !== undefined ? { machineType: type } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(oee !== undefined ? { oee: Number(oee) } : {}),
        ...(availability !== undefined ? { availability: Number(availability) } : {}),
        ...(performance !== undefined ? { performance: Number(performance) } : {}),
        ...(quality !== undefined ? { quality: Number(quality) } : {}),
      },
    })

    return NextResponse.json({ data: updated })
  } catch (error) {
    console.error('[PATCH /api/machines]', error)
    return NextResponse.json({ error: 'Failed to update machine' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    await db.machine.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[DELETE /api/machines]', error)
    return NextResponse.json({ error: 'Failed to delete machine' }, { status: 500 })
  }
}
