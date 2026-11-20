'use client'

import { useEffect, useRef } from 'react'
import { useIIoTStore } from '@/store/iiot'
import { useRealtimeStore } from '@/store/realtime-store'
import type { Device, Alarm, ProductionOrder, EnergyDataPoint } from '@/types'

// ─── WebSocket + Database Hydration Component ──────────────────────────
// 1. Immediately hydrates state from the SQLite/Prisma Database via REST APIs
// 2. Connects to the IIoT WebSocket service for real-time telemetry updates

export function WSInit() {
  const legacyRef = useRef(useIIoTStore.getState())
  const realtimeRef = useRef(useRealtimeStore.getState())
  const initRef = useRef(false)

  useEffect(() => {
    if (initRef.current) return
    initRef.current = true

    let socket: any = null
    const legacy = legacyRef.current
    const rt = realtimeRef.current
    let dbDevicesHydrated = false
    let dbMachinesHydrated = false

    // ── Step 1: Hydrate stores from Database REST APIs ──
    const hydrateFromDatabase = async () => {
      try {
        const [devRes, mchRes, almRes, prodRes, nrgRes] = await Promise.all([
          fetch('/api/devices').catch(() => null),
          fetch('/api/machines').catch(() => null),
          fetch('/api/alarms').catch(() => null),
          fetch('/api/production').catch(() => null),
          fetch('/api/energy').catch(() => null),
        ])

        if (devRes?.ok) {
          const { data } = await devRes.json()
          if (Array.isArray(data)) {
            legacy.setDevices(data)
            rt.setDevices(data)
            dbDevicesHydrated = true
          }
        }

        if (mchRes?.ok) {
          const { data } = await mchRes.json()
          if (Array.isArray(data)) {
            const mapped = data.map((m: any) => ({
              ...m,
              healthScore: Math.round(m.oee || 85),
            }))
            legacy.setMachines(mapped)
            rt.setMachines(mapped)
            dbMachinesHydrated = true
          }
        }

        if (almRes?.ok) {
          const { data } = await almRes.json()
          if (Array.isArray(data) && data.length > 0) {
            legacy.setAlarms(data)
            rt.setAlarms(data)
          }
        }

        if (prodRes?.ok) {
          const { data } = await prodRes.json()
          if (Array.isArray(data) && data.length > 0) {
            legacy.setProduction(data)
            rt.setProduction(data)
          }
        }

        if (nrgRes?.ok) {
          const { data } = await nrgRes.json()
          if (Array.isArray(data) && data.length > 0) {
            legacy.setEnergyHistory(data)
            rt.setEnergyHistory(data)
          }
        }
      } catch (err) {
        console.error('[IIoT] Database hydration error:', err)
      }
    }

    // ── Step 2: Connect WebSocket for live streaming ──
    const init = async () => {
      await hydrateFromDatabase()

      try {
        const { io } = await import('socket.io-client')

        const wsUrl = window.location.port === '3000'
          ? 'http://localhost:3002'
          : window.location.origin + '/?XTransformPort=3002'

        socket = io(wsUrl, {
          transports: ['polling', 'websocket'],
          reconnection: true,
          reconnectionAttempts: 10,
          reconnectionDelay: 2000,
          timeout: 10000,
        })

        // ── Connection ──
        socket.on('connect', () => {
          legacy.setConnected(true)
          rt.setConnected(true)
          rt.setLastHeartbeat(Date.now())
        })

        socket.on('disconnect', () => {
          legacy.setConnected(false)
          rt.setConnected(false)
        })

        socket.on('connect_error', () => {})

        // ── Init (merge live WS metrics with DB records, never re-add deleted DB devices) ──
        socket.on('init', (data: any) => {
          const currentDevices = useIIoTStore.getState().devices
          const wsDevices: Device[] = data.devices.map((d: any) => ({
            id: d.id, name: d.name, type: d.type,
            status: d.status as Device['status'],
            lastSeen: new Date().toISOString(), metrics: d.metrics,
          }))

          if (dbDevicesHydrated) {
            const wsMap = new Map(wsDevices.map((wd) => [wd.id, wd]))
            const updatedDevices = currentDevices.map((cd) => {
              const live = wsMap.get(cd.id)
              return live ? { ...cd, metrics: live.metrics, lastSeen: live.lastSeen } : cd
            })
            legacy.setDevices(updatedDevices)
            rt.setDevices(updatedDevices)
          } else {
            legacy.setDevices(wsDevices)
            rt.setDevices(wsDevices)
          }

          if (!dbMachinesHydrated && useIIoTStore.getState().machines.length === 0) {
            const wsMachines = data.machines.map((m: any) => ({
              id: m.id, name: m.name, type: m.type,
              status: 'running' as const,
              oee: m.oee, availability: m.availability,
              performance: m.performance, quality: m.quality,
              temperature: m.baseTemp, rpm: m.baseRpm, power: m.basePower,
              healthScore: Math.floor(Math.random() * 29) + 70,
            }))
            legacy.setMachines(wsMachines)
            rt.setMachines(wsMachines)
          }

          if (useIIoTStore.getState().alarms.length === 0) {
            legacy.setAlarms(data.alarms)
            rt.setAlarms(data.alarms)
          }

          if (useIIoTStore.getState().production.length === 0) {
            legacy.setProduction(data.production)
            rt.setProduction(data.production)
          }

          if (useIIoTStore.getState().energyHistory.length === 0) {
            legacy.setEnergyHistory(data.energyHistory)
            rt.setEnergyHistory(data.energyHistory)
          }
        })

        // ── Telemetry ──
        socket.on('telemetry', (data: { deviceId: string; metric?: string; point: { timestamp: number; value: number } }) => {
          const key = data.metric ? `${data.deviceId}-${data.metric}` : data.deviceId
          legacy.updateTelemetry(key, data.point)
          rt.pushTelemetry(key, data.point)
          rt.setLastHeartbeat(Date.now())
        })

        // ── Alarms ──
        socket.on('alarms', (data: Alarm[]) => {
          legacy.setAlarms(data)
          rt.setAlarms(data)
        })

        // ── Production ──
        socket.on('production', (data: ProductionOrder[]) => {
          legacy.setProduction(data)
          rt.setProduction(data)
        })

        // ── Energy ──
        socket.on('energy', (data: EnergyDataPoint) => {
          const prevLegacy = useIIoTStore.getState().energyHistory
          legacy.setEnergyHistory([...prevLegacy.slice(-119), data])
          rt.pushEnergyPoint(data)
        })
      } catch (err) {
        console.error('[IIoT] Failed to initialize:', err)
      }
    }

    init()

    return () => {
      if (socket) { socket.removeAllListeners(); socket.disconnect() }
    }
  }, [])

  return null
}
