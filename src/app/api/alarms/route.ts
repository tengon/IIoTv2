import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const severity = searchParams.get('severity')
    const status = searchParams.get('status')
    const source = searchParams.get('source')

    const where: Record<string, unknown> = {}
    if (severity && severity !== 'all') where.severity = severity
    if (status && status !== 'all') where.status = status
    if (source) {
      where.source = { contains: source }
    }

    const rows = await db.alarm.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })

    const data = rows.map((a) => ({
      id: a.id,
      alarmId: a.alarmId,
      severity: a.severity,
      source: a.source,
      message: a.message,
      description: a.description,
      status: a.status,
      acknowledgedBy: a.acknowledgedBy,
      acknowledgedAt: a.acknowledgedAt?.toISOString() ?? null,
      resolvedAt: a.resolvedAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
    }))

    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    console.error('[GET /api/alarms]', error)
    return NextResponse.json(
      { error: 'Failed to fetch alarms' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { alarmId, action = 'acknowledge', severity, source, message, description } = body

    // Create new alarm if severity, source, and message are provided
    if (action === 'create' || (severity && source && message && !alarmId)) {
      const existing = await db.alarm.findMany({ select: { id: true } })
      const maxNum = existing.reduce((max, a) => {
        const match = a.id.match(/^ALM-(\d+)$/)
        return match ? Math.max(max, parseInt(match[1], 10)) : max
      }, 5)
      const id = `ALM-${String(maxNum + 1).padStart(3, '0')}`
      const code = `ALM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(maxNum + 1).padStart(3, '0')}`

      const created = await db.alarm.create({
        data: {
          id,
          alarmId: code,
          severity,
          source,
          message,
          description: description || null,
          status: 'active',
        },
      })

      return NextResponse.json({
        data: {
          ...created,
          createdAt: created.createdAt.toISOString(),
        },
      }, { status: 201 })
    }

    if (!alarmId) {
      return NextResponse.json(
        { error: 'alarmId is required for acknowledgement' },
        { status: 400 }
      )
    }

    const existing = await db.alarm.findFirst({
      where: {
        OR: [{ alarmId }, { id: alarmId }],
      },
    })

    if (!existing) {
      return NextResponse.json(
        { error: 'Alarm not found' },
        { status: 404 }
      )
    }

    const updated = await db.alarm.update({
      where: { id: existing.id },
      data: {
        status: action === 'resolve' ? 'resolved' : 'acknowledged',
        acknowledgedBy: body.acknowledgedBy || 'Admin Operator',
        acknowledgedAt: new Date(),
        ...(action === 'resolve' ? { resolvedAt: new Date() } : {}),
      },
    })

    return NextResponse.json({
      data: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        acknowledgedAt: updated.acknowledgedAt?.toISOString() ?? null,
        resolvedAt: updated.resolvedAt?.toISOString() ?? null,
      },
    })
  } catch (error) {
    console.error('[POST /api/alarms]', error)
    return NextResponse.json(
      { error: 'Failed to update alarm' },
      { status: 500 }
    )
  }
}
