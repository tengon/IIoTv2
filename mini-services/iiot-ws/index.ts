import { Server } from 'socket.io'
import mqtt, { type MqttClient } from 'mqtt'

const PORT = Number(process.env.PORT || 3002)
const RABBITMQ_HOST = process.env.RABBITMQ_HOST || 'localhost'
const RABBITMQ_MQTT_PORT = Number(process.env.RABBITMQ_MQTT_PORT || 1883)
const RABBITMQ_AMQP_PORT = Number(process.env.RABBITMQ_AMQP_PORT || 5672)
const RABBITMQ_MGMT_PORT = Number(process.env.RABBITMQ_MGMT_PORT || 15672)
const RABBITMQ_USER = process.env.RABBITMQ_USER || ''
const RABBITMQ_PASS = process.env.RABBITMQ_PASS || ''
const SIMULATOR_ENABLED = process.env.SIMULATOR_ENABLED === 'true'

const io = new Server(PORT, {
  cors: { origin: (process.env.WS_ALLOWED_ORIGINS || 'https://iiot.elenio.id').split(',').map((value) => value.trim()) }
})

let mqttConnected = false
const mqttClient: MqttClient = mqtt.connect(`mqtt://${RABBITMQ_HOST}:${RABBITMQ_MQTT_PORT}`, {
  username: RABBITMQ_USER,
  password: RABBITMQ_PASS,
  clientId: `iiotv2-ws-${process.pid}`,
  clean: true,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
})

const liveAlarms: Array<Record<string, unknown>> = []

mqttClient.on('connect', () => {
  mqttConnected = true
  console.log(`[MQTT] Connected to ${RABBITMQ_HOST}:${RABBITMQ_MQTT_PORT}`)
  mqttClient.subscribe('iiot/#', { qos: 1 }, (error) => {
    if (error) console.error('[MQTT] Subscribe failed:', error.message)
    else console.log('[MQTT] Subscribed to iiot/#')
  })
})

mqttClient.on('reconnect', () => { mqttConnected = false })
mqttClient.on('close', () => { mqttConnected = false })
mqttClient.on('error', (error) => console.error('[MQTT] Connection error:', error.message))

mqttClient.on('message', (topic, message) => {
  let payload: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(message.toString())
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
    payload = parsed as Record<string, unknown>
  } catch {
    console.warn(`[MQTT] Ignoring non-JSON message on ${topic}`)
    return
  }

  const parts = topic.split('/')
  const kind = parts.at(-1)
  const deviceId = parts.length >= 5 ? parts[3] : 'unknown'
  const timestampValue = payload.timestamp
  const timestamp = typeof timestampValue === 'number'
    ? timestampValue
    : typeof timestampValue === 'string' && Number.isFinite(Date.parse(timestampValue))
      ? Date.parse(timestampValue)
      : Date.now()

  io.emit('mqtt-message', {
    topic,
    routingKey: topic.replace(/\//g, '.'),
    deviceId,
    direction: 'uplink',
    qos: 1,
    timestamp: new Date(timestamp).toISOString(),
    payload,
  })

  if (kind === 'telemetry') {
    const metrics = payload.metrics && typeof payload.metrics === 'object'
      ? payload.metrics as Record<string, unknown>
      : payload
    for (const [metric, value] of Object.entries(metrics)) {
      if (metric === 'timestamp' || metric === 'quality' || metric === 'metrics') continue
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      io.emit('telemetry', { deviceId, metric, point: { timestamp, value } })
    }
  } else if (kind === 'alarms') {
    const alarm = {
      id: String(payload.id || `${deviceId}-${timestamp}`),
      alarmId: String(payload.alarmId || `${deviceId}-${timestamp}`),
      severity: String(payload.severity || 'warning'),
      source: String(payload.source || deviceId),
      message: String(payload.message || 'Device alarm'),
      status: String(payload.status || 'active'),
      createdAt: new Date(timestamp).toISOString(),
    }
    liveAlarms.unshift(alarm)
    if (liveAlarms.length > 100) liveAlarms.pop()
    io.emit('alarms', [...liveAlarms])
  } else if (kind === 'status') {
    io.emit('device-status', { deviceId, ...payload, timestamp })
  }
})

const machines = [
  { id: 'MCH-001', name: 'CNC Lathe #1', type: 'CNC Machine', baseTemp: 42, baseRpm: 1200, basePower: 15.5, oee: 87.3, availability: 94.2, performance: 95.1, quality: 97.8 },
  { id: 'MCH-002', name: 'CNC Mill #1', type: 'CNC Machine', baseTemp: 45, baseRpm: 800, basePower: 22.3, oee: 82.1, availability: 91.5, performance: 88.7, quality: 99.2 },
  { id: 'MCH-003', name: 'Injection Molder #1', type: 'Injection Molding', baseTemp: 185, baseRpm: 0, basePower: 35.2, oee: 79.5, availability: 88.3, performance: 92.4, quality: 97.1 },
  { id: 'MCH-004', name: 'Conveyor Belt #1', type: 'Conveyor', baseTemp: 28, baseRpm: 60, basePower: 5.8, oee: 91.2, availability: 96.8, performance: 95.3, quality: 99.5 },
  { id: 'MCH-005', name: 'Robot Arm #1', type: 'Robot', baseTemp: 35, baseRpm: 0, basePower: 8.2, oee: 85.7, availability: 93.1, performance: 90.8, quality: 98.4 },
  { id: 'MCH-006', name: 'Packaging Line #1', type: 'Packaging', baseTemp: 30, baseRpm: 120, basePower: 12.1, oee: 88.9, availability: 95.6, performance: 92.7, quality: 98.9 },
]

const devices: Array<{
  id: string
  name: string
  type: string
  status: string
  protocol?: string
  gatewayId?: string
  siteId?: string
  metrics: Record<string, number>
}> = [
  { id: 'DEV-001', name: 'Temp Sensor A1', type: 'Temperature', status: 'online', protocol: 'MQTT', gatewayId: 'GW-A1-F01', siteId: 'SITE-JKT-01', metrics: { temperature: 42.5, humidity: 65.2 } },
  { id: 'DEV-002', name: 'Vibration Sensor B1', type: 'Vibration', status: 'online', protocol: 'MQTT', gatewayId: 'GW-A1-F01', siteId: 'SITE-JKT-01', metrics: { vibration: 0.45, frequency: 120 } },
  { id: 'DEV-003', name: 'Pressure Sensor C1', type: 'Pressure', status: 'online', protocol: 'MQTT', gatewayId: 'GW-A1-F01', siteId: 'SITE-JKT-01', metrics: { pressure: 4.2, flow: 12.8 } },
  { id: 'DEV-004', name: 'Flow Meter D1', type: 'Flow', status: 'warning', protocol: 'MQTT', gatewayId: 'GW-B1-F01', siteId: 'SITE-JKT-01', metrics: { flowRate: 8.5, totalFlow: 12450 } },
  { id: 'DEV-005', name: 'Power Meter E1', type: 'Energy', status: 'online', protocol: 'MQTT', gatewayId: 'GW-UT-F01', siteId: 'SITE-JKT-01', metrics: { power: 45.2, voltage: 380, current: 68.7 } },
  { id: 'DEV-006', name: 'Level Sensor F1', type: 'Level', status: 'online', protocol: 'MQTT', gatewayId: 'GW-WH-F01', siteId: 'SITE-SBY-02', metrics: { level: 72.5, capacity: 100 } },
  { id: 'DEV-007', name: 'pH Sensor G1', type: 'Chemical', status: 'error', protocol: 'MQTT', gatewayId: 'GW-B1-F01', siteId: 'SITE-SBY-02', metrics: { ph: 6.8, orp: 250 } },
  { id: 'DEV-008', name: 'Proximity Sensor H1', type: 'Proximity', status: 'online', protocol: 'MQTT', gatewayId: 'GW-A1-F01', siteId: 'SITE-JKT-01', metrics: { distance: 15.2, signal: 98 } },
]

const alarms = [
  { id: 'ALM-001', alarmId: 'ALM-20250101-001', severity: 'critical', source: 'CNC Lathe #1', message: 'Spindle temperature exceeds threshold (>80°C)', status: 'active', createdAt: new Date(Date.now() - 120000).toISOString() },
  { id: 'ALM-002', alarmId: 'ALM-20250101-002', severity: 'warning', source: 'Flow Meter D1', message: 'Flow rate below minimum threshold', status: 'active', createdAt: new Date(Date.now() - 300000).toISOString() },
  { id: 'ALM-003', alarmId: 'ALM-20250101-003', severity: 'warning', source: 'pH Sensor G1', message: 'Sensor communication lost', status: 'active', createdAt: new Date(Date.now() - 600000).toISOString() },
  { id: 'ALM-004', alarmId: 'ALM-20250101-004', severity: 'info', source: 'Conveyor Belt #1', message: 'Scheduled maintenance in 2 hours', status: 'acknowledged', createdAt: new Date(Date.now() - 1800000).toISOString() },
  { id: 'ALM-005', alarmId: 'ALM-20250101-005', severity: 'critical', source: 'Injection Molder #1', message: 'Hydraulic pressure drop detected', status: 'active', createdAt: new Date(Date.now() - 60000).toISOString() },
]

const production = [
  { id: 'PO-001', machineName: 'CNC Lathe #1', productName: 'Bearing Housing BH-200', target: 500, actual: 387, defects: 3, status: 'running', startTime: new Date(Date.now() - 28800000).toISOString(), progress: 77.4 },
  { id: 'PO-002', machineName: 'CNC Mill #1', productName: 'Gear Shaft GS-150', target: 200, actual: 198, defects: 1, status: 'running', startTime: new Date(Date.now() - 21600000).toISOString(), progress: 99.0 },
  { id: 'PO-003', machineName: 'Injection Molder #1', productName: 'Plastic Cap PC-50', target: 10000, actual: 7230, defects: 45, status: 'running', startTime: new Date(Date.now() - 43200000).toISOString(), progress: 72.3 },
  { id: 'PO-004', machineName: 'Packaging Line #1', productName: 'Assembly Kit AK-100', target: 1000, actual: 1000, defects: 2, status: 'completed', startTime: new Date(Date.now() - 36000000).toISOString(), progress: 100 },
  { id: 'PO-005', machineName: 'Robot Arm #1', productName: 'Welded Frame WF-300', target: 150, actual: 89, defects: 0, status: 'running', startTime: new Date(Date.now() - 14400000).toISOString(), progress: 59.3 },
]

let energyBase = 245.8
const energyHistory: Array<{ timestamp: number; kwh: number; voltage: number; current: number; powerFactor: number }> = []
const now = Date.now()
for (let i = 120; i >= 0; i--) {
  energyBase += (Math.random() - 0.45) * 8
  energyHistory.push({
    timestamp: now - i * 60000,
    kwh: Math.round(energyBase * 100) / 100,
    voltage: 380 + (Math.random() - 0.5) * 6,
    current: 65 + (Math.random() - 0.5) * 10,
    powerFactor: 0.92 + (Math.random() - 0.5) * 0.04,
  })
}

function jitter(base: number, range: number): number {
  return Math.round((base + (Math.random() - 0.5) * range) * 100) / 100
}

// ── RabbitMQ Topology Provisioner (Queues + Bindings on amq.topic) ────────────
let rabbitMQConnected = false
const authHeader = 'Basic ' + Buffer.from(`${RABBITMQ_USER}:${RABBITMQ_PASS}`).toString('base64')
const mgmtBaseUrl = `http://${RABBITMQ_HOST}:${RABBITMQ_MGMT_PORT}/api`

const QUEUE_BINDINGS = [
  { queue: 'iiot.telemetry.queue', routingKey: 'iiot.*.*.*.telemetry' },
  { queue: 'iiot.alarms.queue', routingKey: 'iiot.*.*.*.alarms' },
  { queue: 'iiot.device.status.queue', routingKey: 'iiot.*.*.*.status' },
  { queue: 'iiot.device.commands.queue', routingKey: 'iiot.*.*.*.command' },
  { queue: 'iiot.ota.queue', routingKey: 'iiot.*.*.*.ota' },
  { queue: 'uns.wages.electric.queue', routingKey: '*.*.*.*.*.Wages.Electric' },
  { queue: 'uns.oee.status.queue', routingKey: '*.*.*.*.*.OEE.Status' },
]

async function initRabbitMQTopology() {
  try {
    const res = await fetch(`${mgmtBaseUrl}/overview`, {
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(2000),
    })
    if (!res.ok) {
      rabbitMQConnected = false
      return
    }
    rabbitMQConnected = true
    console.log(`[RabbitMQ Bridge] Connected to RabbitMQ Broker at ${RABBITMQ_HOST}:${RABBITMQ_MQTT_PORT} (AMQP :${RABBITMQ_AMQP_PORT})`)

    for (const item of QUEUE_BINDINGS) {
      // Declare durable queue
      await fetch(`${mgmtBaseUrl}/queues/%2F/${item.queue}`, {
        method: 'PUT',
        headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ auto_delete: false, durable: true }),
      })
      // Bind queue to amq.topic exchange
      await fetch(`${mgmtBaseUrl}/bindings/%2F/e/amq.topic/q/${item.queue}`, {
        method: 'POST',
        headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ routing_key: item.routingKey }),
      })
    }
    console.log('[RabbitMQ Bridge] 5 IIoT AMQP/MQTT queues declared & bound to amq.topic')
  } catch {
    rabbitMQConnected = false
    console.log('[RabbitMQ Bridge] Broker not reachable locally — running in standalone MQTT simulator mode')
  }
}

initRabbitMQTopology()

let alarmCounter = 6

io.on('connection', (socket) => {
  console.log(`[IIoT WS] Client connected: ${socket.id}`)

  socket.emit('init', {
    machines: SIMULATOR_ENABLED ? machines : [],
    devices: SIMULATOR_ENABLED ? devices : [],
    alarms: SIMULATOR_ENABLED ? alarms : liveAlarms,
    production: SIMULATOR_ENABLED ? production : [],
    energyHistory: SIMULATOR_ENABLED ? energyHistory : [],
    mqttBroker: {
      connected: mqttConnected && rabbitMQConnected,
      mode: mqttConnected && rabbitMQConnected ? 'live-broker' : 'disconnected',
      host: RABBITMQ_HOST,
      mqttPort: RABBITMQ_MQTT_PORT,
      amqpPort: RABBITMQ_AMQP_PORT,
      exchange: 'amq.topic',
    },
  })

  const telemetryInterval = SIMULATOR_ENABLED ? setInterval(() => {
    const ts = Date.now()
    machines.forEach((m) => {
      socket.emit('telemetry', {
        deviceId: m.id,
        point: { timestamp: ts, value: jitter(m.baseTemp, 8) },
        metrics: {
          temperature: jitter(m.baseTemp, 8),
          rpm: jitter(m.baseRpm, 50),
          power: jitter(m.basePower, 3),
        },
      })
    })

    devices.forEach((d) => {
      const keys = Object.keys(d.metrics)
      const latestPayload: Record<string, number> = {}
      keys.forEach((k) => {
        const val = jitter(d.metrics[k], d.metrics[k] * 0.05)
        latestPayload[k] = val
        socket.emit('telemetry', {
          deviceId: d.id,
          metric: k,
          point: { timestamp: ts, value: val },
        })
      })

      // Emit MQTT topic telemetry packet metadata
      const siteCode = (d.siteId || 'site-jkt-01').toLowerCase()
      const gwCode = (d.gatewayId || 'gw-a1-f01').toLowerCase()
      const topic = `iiot/${siteCode}/${gwCode}/${d.id.toLowerCase()}/telemetry`
      socket.emit('mqtt-message', {
        topic,
        routingKey: topic.replace(/\//g, '.'),
        deviceId: d.id,
        direction: 'uplink',
        qos: 1,
        timestamp: new Date(ts).toISOString(),
        payload: latestPayload,
      })
    })

    energyBase += (Math.random() - 0.45) * 4
    socket.emit('energy', {
      timestamp: ts,
      kwh: Math.round(energyBase * 100) / 100,
      voltage: 380 + (Math.random() - 0.5) * 6,
      current: 65 + (Math.random() - 0.5) * 10,
      powerFactor: 0.92 + (Math.random() - 0.5) * 0.04,
    })
  }, 2000) : undefined

  const productionInterval = SIMULATOR_ENABLED ? setInterval(() => {
    production.forEach((p) => {
      if (p.status === 'running' && p.actual < p.target) {
        p.actual += Math.floor(Math.random() * 3)
        if (p.actual >= p.target) {
          p.actual = p.target
          p.status = 'completed'
        }
        p.progress = Math.round((p.actual / p.target) * 1000) / 10
      }
    })
    socket.emit('production', production)
  }, 5000) : undefined

  const alarmInterval = SIMULATOR_ENABLED ? setInterval(() => {
    if (Math.random() > 0.7) {
      alarmCounter++
      const sources = ['CNC Lathe #1', 'CNC Mill #1', 'Injection Molder #1', 'Flow Meter D1', 'pH Sensor G1']
      const msgs = [
        'Temperature fluctuation detected',
        'Vibration level above normal',
        'Communication latency increased',
        'Power consumption spike',
        'Sensor calibration drift',
      ]
      const newAlarm = {
        id: `ALM-${String(alarmCounter).padStart(3, '0')}`,
        alarmId: `ALM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(alarmCounter).padStart(3, '0')}`,
        severity: ['critical', 'warning', 'info'][Math.floor(Math.random() * 3)],
        source: sources[Math.floor(Math.random() * sources.length)],
        message: msgs[Math.floor(Math.random() * msgs.length)],
        status: 'active',
        createdAt: new Date().toISOString(),
      }
      alarms.unshift(newAlarm as any)
      if (alarms.length > 50) alarms.pop()
      socket.emit('alarms', [...alarms])
    }
  }, 8000) : undefined

  socket.on('acknowledge-alarm', (alarmId: string) => {
    const alarm = alarms.find((a) => a.alarmId === alarmId || a.id === alarmId)
    if (alarm) {
      alarm.status = 'acknowledged'
      socket.emit('alarms', [...alarms])
    }
  })

  // ── Downlink MQTT Command Handler (Platform → RabbitMQ MQTT → Device) ──
  socket.on('device-command', (data: { deviceId: string; command: string; payload?: Record<string, unknown> }, acknowledge?: (result: { ok: boolean; error?: string }) => void) => {
    if (!data?.deviceId || !data.command || !mqttConnected) {
      acknowledge?.({ ok: false, error: mqttConnected ? 'Invalid command' : 'MQTT broker is disconnected' })
      return
    }
    const dev = devices.find((d) => d.id === data.deviceId)
    const siteCode = (dev?.siteId || 'site-jkt-01').toLowerCase()
    const gwCode = (dev?.gatewayId || 'gw-a1-f01').toLowerCase()
    const topic = `iiot/${siteCode}/${gwCode}/${data.deviceId.toLowerCase()}/command`
    const payload = { command: data.command, ...(data.payload || {}), timestamp: new Date().toISOString() }
    mqttClient.publish(topic, JSON.stringify(payload), { qos: 1 }, (error) => {
      if (error) {
        acknowledge?.({ ok: false, error: 'MQTT publish failed' })
        return
      }
      io.emit('mqtt-message', {
        topic,
        routingKey: topic.replace(/\//g, '.'),
        deviceId: data.deviceId,
        direction: 'downlink',
        qos: 1,
        timestamp: new Date().toISOString(),
        payload,
      })
      acknowledge?.({ ok: true })
    })
  })

  // ── Dynamic Device Provisioning Handler ──
  socket.on('device-register', (newDev: any) => {
    if (newDev && newDev.id && !devices.some((d) => d.id === newDev.id)) {
      devices.push({
        id: newDev.id,
        name: newDev.name,
        type: newDev.type || 'Temperature',
        status: newDev.status || 'online',
        protocol: newDev.protocol || 'MQTT',
        gatewayId: newDev.gatewayId || 'GW-A1-F01',
        siteId: newDev.siteId || 'SITE-JKT-01',
        metrics: newDev.metrics || { signal: 98, battery: 100 },
      })
      io.emit('init', { machines, devices, alarms, production, energyHistory })
    }
  })

  socket.on('device-delete', (deviceId: string) => {
    const idx = devices.findIndex((d) => d.id === deviceId)
    if (idx !== -1) {
      devices.splice(idx, 1)
      io.emit('init', { machines, devices, alarms, production, energyHistory })
    }
  })

  socket.on('disconnect', () => {
    console.log(`[IIoT WS] Client disconnected: ${socket.id}`)
    if (telemetryInterval) clearInterval(telemetryInterval)
    if (productionInterval) clearInterval(productionInterval)
    if (alarmInterval) clearInterval(alarmInterval)
  })
})

console.log(`[IIoT WS + RabbitMQ Bridge] Service running on port ${PORT}`)

// ── Health check HTTP server ─────────────────────────────────────────────────
Bun.serve({
  port: 3003,
  fetch() {
    return new Response(
      JSON.stringify({
        status: 'ok',
        wsPort: PORT,
        rabbitMQHost: RABBITMQ_HOST,
        mqttPort: RABBITMQ_MQTT_PORT,
        amqpPort: RABBITMQ_AMQP_PORT,
        rabbitMQConnected: rabbitMQConnected && mqttConnected,
        mqttConnected,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  },
})
console.log('[IIoT WS] Health endpoint on port 3003')
