import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const rows = await db.production.findMany({
      include: { machine: { select: { name: true } } },
      orderBy: { id: 'asc' },
    })

    const data = rows.map((p) => {
      const progress = p.targetCount > 0
        ? Math.min(100, Math.round((p.actualCount / p.targetCount) * 1000) / 10)
        : 0
      return {
        id: p.id,
        machineId: p.machineId,
        machineName: p.machine?.name ?? p.machineId,
        productName: p.productName,
        target: p.targetCount,
        actual: p.actualCount,
        defects: p.defectCount,
        status: p.status,
        startTime: p.startTime.toISOString(),
        endTime: p.endTime?.toISOString() ?? null,
        progress,
      }
    })

    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    console.error('[GET /api/production]', error)
    return NextResponse.json(
      { error: 'Failed to fetch production orders' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { machineId = 'MCH-001', productName, target = 500, status = 'running' } = body

    if (!productName) {
      return NextResponse.json({ error: 'productName is required' }, { status: 400 })
    }

    const existing = await db.production.findMany({ select: { id: true } })
    const maxNum = existing.reduce((max, p) => {
      const match = p.id.match(/^PO-(\d+)$/)
      return match ? Math.max(max, parseInt(match[1], 10)) : max
    }, 5)
    const id = `PO-${String(maxNum + 1).padStart(3, '0')}`

    const created = await db.production.create({
      data: {
        id,
        machineId,
        productName,
        targetCount: Number(target),
        actualCount: 0,
        defectCount: 0,
        startTime: new Date(),
        status,
      },
      include: { machine: { select: { name: true } } },
    })

    return NextResponse.json(
      {
        data: {
          id: created.id,
          machineId: created.machineId,
          machineName: created.machine?.name ?? created.machineId,
          productName: created.productName,
          target: created.targetCount,
          actual: created.actualCount,
          defects: created.defectCount,
          status: created.status,
          startTime: created.startTime.toISOString(),
          progress: 0,
        },
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('[POST /api/production]', error)
    return NextResponse.json(
      { error: 'Failed to create production order' },
      { status: 500 }
    )
  }
}
