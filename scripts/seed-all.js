/**
 * Master Seed Script for IIoT Platform + PoEMS Energy Meter
 * Populates all 11 Prisma database tables in prisma/dev.db:
 * Site, User, Gateway, Device, Machine, Telemetry, Production, Alarm, AlertRule, EnergyReading, AuditLog, PlatformSettings
 *
 * Run: node scripts/seed-all.js
 */
const fs = require('fs')
const path = require('path')
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

function loadPoemsAssets() {
  const filePath = path.join(__dirname, '..', 'src', 'lib', 'pems', 'asset-register.ts')
  const content = fs.readFileSync(filePath, 'utf8')
  const rows = []
  const lineRegex = /\{\s*no:\s*(\d+),\s*code:\s*"([^"]+)",\s*name:\s*"([^"]+)"[^}]*status:\s*"([^"]+)"[^}]*area:\s*"([^"]*)"[^}]*type:\s*"([^"]+)"/g
  let m
  while ((m = lineRegex.exec(content)) !== null) {
    rows.push({
      no: parseInt(m[1], 10),
      code: m[2],
      name: m[3],
      status: m[4],
      area: m[5] || 'UNASSIGNED',
      type: m[6],
    })
  }
  return rows
}

async function main() {
  console.log('=== Starting Full Database Seed (IIoT Platform + PoEMS) ===')

  // 1. Seed Sites
  const sitesData = [
    { id: 'SITE-001', name: 'Main Plant - Jakarta', code: 'JKT-01', address: 'Kawasan Industri Pulogadung, Jakarta Timur', timezone: 'Asia/Jakarta', status: 'active' },
    { id: 'SITE-002', name: 'Manufacturing Plant - Karawang', code: 'KRW-01', address: 'Kawasan Industri KIIC, Karawang Barat', timezone: 'Asia/Jakarta', status: 'active' },
    { id: 'SITE-003', name: 'Assembly & Logistics - Surabaya', code: 'SBY-01', address: 'SIER Industrial Estate, Rungkut, Surabaya', timezone: 'Asia/Jakarta', status: 'commissioning' },
    { id: 'SITE-004', name: 'Regional Plant - Semarang', code: 'SMG-01', address: 'Kawasan Industri Wijayakusuma, Semarang', timezone: 'Asia/Jakarta', status: 'active' },
    { id: 'SITE-BTG', name: 'POEMS Plant - Batang', code: 'BTG-01', address: 'Kawasan Industri Terpadu Batang, Jawa Tengah', timezone: 'Asia/Jakarta', status: 'active' },
  ]

  for (const s of sitesData) {
    await prisma.site.upsert({
      where: { code: s.code },
      update: { name: s.name, address: s.address, timezone: s.timezone, status: s.status },
      create: s,
    })
  }

  // Fetch actual site IDs by code in case any pre-existed
  const allSites = await prisma.site.findMany()
  const siteIdByCode = Object.fromEntries(allSites.map((s) => [s.code, s.id]))
  const jktId = siteIdByCode['JKT-01'] || 'SITE-001'
  const krwId = siteIdByCode['KRW-01'] || 'SITE-002'
  const sbyId = siteIdByCode['SBY-01'] || 'SITE-003'
  const btgId = siteIdByCode['BTG-01'] || 'SITE-BTG'

  // 2. Seed Users
  const usersData = [
    { id: 'USR-ADMIN', name: 'Admin', email: 'admin@iiot.local', password: 'admin123', role: 'admin', status: 'active', lastLogin: new Date() },
    { id: 'USR-001', name: 'James Wilson', email: 'james.wilson@factory.io', password: 'password123', role: 'admin', status: 'active', lastLogin: new Date(Date.now() - 1800000) },
    { id: 'USR-002', name: 'Sarah Chen', email: 'sarah.chen@factory.io', password: 'password123', role: 'manager', status: 'active', lastLogin: new Date(Date.now() - 3600000) },
    { id: 'USR-003', name: 'Michael Park', email: 'michael.park@factory.io', password: 'password123', role: 'supervisor', status: 'active', lastLogin: new Date(Date.now() - 7200000) },
    { id: 'USR-004', name: 'Emily Rodriguez', email: 'emily.rodriguez@factory.io', password: 'password123', role: 'engineer', status: 'active', lastLogin: new Date(Date.now() - 10800000) },
    { id: 'USR-005', name: 'David Kim', email: 'david.kim@factory.io', password: 'password123', role: 'engineer', status: 'active', lastLogin: new Date(Date.now() - 86400000) },
    { id: 'USR-006', name: 'Lisa Thompson', email: 'lisa.thompson@factory.io', password: 'password123', role: 'operator', status: 'active', lastLogin: new Date(Date.now() - 14400000) },
    { id: 'USR-007', name: 'Robert Zhang', email: 'robert.zhang@factory.io', password: 'password123', role: 'operator', status: 'inactive', lastLogin: new Date(Date.now() - 432000000) },
    { id: 'USR-008', name: 'Anna Müller', email: 'anna.muller@factory.io', password: 'password123', role: 'supervisor', status: 'active', lastLogin: new Date(Date.now() - 5400000) },
    { id: 'USR-009', name: 'Carlos Silva', email: 'carlos.silva@factory.io', password: 'password123', role: 'manager', status: 'inactive', lastLogin: new Date(Date.now() - 604800000) },
  ]

  for (const u of usersData) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, status: u.status },
      create: u,
    })
  }

  // 3. Seed Gateways (including PoEMS Plant Batang Gateways)
  const gatewaysData = [
    { id: 'GW-001', name: 'Floor A Gateway', gatewayId: 'GW-A1-F01', protocol: 'MQTT', status: 'online', firmware: 'v3.2.1', firmwareVer: 'v3.2.1', ip: '192.168.1.101', port: 1883, siteId: jktId },
    { id: 'GW-002', name: 'Floor B Gateway', gatewayId: 'GW-B1-F01', protocol: 'OPC-UA', status: 'online', firmware: 'v3.2.0', firmwareVer: 'v3.2.0', ip: '192.168.1.102', port: 4840, siteId: jktId },
    { id: 'GW-003', name: 'Warehouse Gateway', gatewayId: 'GW-WH-F01', protocol: 'Modbus TCP', status: 'degraded', firmware: 'v3.1.4', firmwareVer: 'v3.1.4', ip: '192.168.1.103', port: 502, siteId: sbyId },
    { id: 'GW-004', name: 'Utility Gateway', gatewayId: 'GW-UT-F01', protocol: 'MQTT', status: 'online', firmware: 'v3.2.1', firmwareVer: 'v3.2.1', ip: '192.168.1.104', port: 1883, siteId: krwId },
    { id: 'GW-005', name: 'Outdoor Sensor Hub', gatewayId: 'GW-OS-F01', protocol: 'LoRaWAN', status: 'offline', firmware: 'v3.0.8', firmwareVer: 'v3.0.8', ip: '192.168.2.201', port: 1700, siteId: sbyId },
    { id: 'GW-BTG-01', name: 'PoEMS MV/LV & Utility Gateway', gatewayId: 'GW-BTG-01', protocol: 'MQTT', status: 'online', firmware: 'v3.4.0', firmwareVer: 'v3.4.0', ip: '192.168.10.101', port: 1883, siteId: btgId },
    { id: 'GW-BTG-02', name: 'PoEMS Extrusion Line Gateway', gatewayId: 'GW-BTG-02', protocol: 'Modbus TCP', status: 'online', firmware: 'v3.4.0', firmwareVer: 'v3.4.0', ip: '192.168.10.102', port: 502, siteId: btgId },
    { id: 'GW-BTG-03', name: 'PoEMS Injection & Molding Gateway', gatewayId: 'GW-BTG-03', protocol: 'Modbus TCP', status: 'online', firmware: 'v3.4.0', firmwareVer: 'v3.4.0', ip: '192.168.10.103', port: 502, siteId: btgId },
    { id: 'GW-BTG-04', name: 'PoEMS Facility & Mixing Gateway', gatewayId: 'GW-BTG-04', protocol: 'MQTT', status: 'online', firmware: 'v3.4.0', firmwareVer: 'v3.4.0', ip: '192.168.10.104', port: 1883, siteId: btgId },
  ]

  for (const gw of gatewaysData) {
    await prisma.gateway.upsert({
      where: { gatewayId: gw.gatewayId },
      update: { name: gw.name, protocol: gw.protocol, status: gw.status, firmware: gw.firmware, ip: gw.ip, port: gw.port, siteId: gw.siteId },
      create: gw,
    })
  }

  const allGws = await prisma.gateway.findMany()
  const gwIdByCode = Object.fromEntries(allGws.map((g) => [g.gatewayId, g.id]))

  // 4. Seed Devices + Telemetry
  const devicesData = [
    { id: 'DEV-001', deviceId: 'DEV-001', name: 'Temp Sensor A1', deviceType: 'Temperature', protocol: 'MQTT', status: 'online', battery: 96, signal: 98, gatewayCode: 'GW-A1-F01', siteId: jktId, metrics: { temperature: 42.5, humidity: 65.2 } },
    { id: 'DEV-002', deviceId: 'DEV-002', name: 'Vibration Sensor B1', deviceType: 'Vibration', protocol: 'MQTT', status: 'online', battery: 91, signal: 95, gatewayCode: 'GW-A1-F01', siteId: jktId, metrics: { vibration: 0.45, frequency: 120 } },
    { id: 'DEV-003', deviceId: 'DEV-003', name: 'Pressure Sensor C1', deviceType: 'Pressure', protocol: 'MQTT', status: 'online', battery: 88, signal: 92, gatewayCode: 'GW-A1-F01', siteId: jktId, metrics: { pressure: 4.2, flow: 12.8 } },
    { id: 'DEV-004', deviceId: 'DEV-004', name: 'Flow Meter D1', deviceType: 'Flow', protocol: 'MQTT', status: 'warning', battery: 74, signal: 85, gatewayCode: 'GW-B1-F01', siteId: jktId, metrics: { flowRate: 8.5, totalFlow: 12450 } },
    { id: 'DEV-005', deviceId: 'DEV-005', name: 'Power Meter E1', deviceType: 'Energy', protocol: 'MQTT', status: 'online', battery: 100, signal: 99, gatewayCode: 'GW-UT-F01', siteId: krwId, metrics: { power: 45.2, voltage: 380, current: 68.7 } },
    { id: 'DEV-006', deviceId: 'DEV-006', name: 'Level Sensor F1', deviceType: 'Level', protocol: 'MQTT', status: 'online', battery: 89, signal: 94, gatewayCode: 'GW-WH-F01', siteId: sbyId, metrics: { level: 72.5, capacity: 100 } },
    { id: 'DEV-007', deviceId: 'DEV-007', name: 'pH Sensor G1', deviceType: 'Chemical', protocol: 'MQTT', status: 'error', battery: 62, signal: 78, gatewayCode: 'GW-B1-F01', siteId: sbyId, metrics: { ph: 6.8, orp: 250 } },
    { id: 'DEV-008', deviceId: 'DEV-008', name: 'Proximity Sensor H1', deviceType: 'Proximity', protocol: 'MQTT', status: 'online', battery: 95, signal: 98, gatewayCode: 'GW-A1-F01', siteId: jktId, metrics: { distance: 15.2, signal: 98 } },
    { id: 'DEV-009', deviceId: 'DEV-009', name: 'Load Cell I1', deviceType: 'Weight', protocol: 'MQTT', status: 'online', battery: 93, signal: 96, gatewayCode: 'GW-B1-F01', siteId: krwId, metrics: { weight: 245.7, tare: 2.1 } },
    { id: 'DEV-010', deviceId: 'DEV-010', name: 'Humidity Sensor J1', deviceType: 'Humidity', protocol: 'MQTT', status: 'online', battery: 97, signal: 99, gatewayCode: 'GW-A1-F01', siteId: jktId, metrics: { humidity: 52.3, temperature: 24.8 } },
  ]

  for (const d of devicesData) {
    const gwDbId = gwIdByCode[d.gatewayCode] || null
    const savedDev = await prisma.device.upsert({
      where: { deviceId: d.deviceId },
      update: {
        name: d.name,
        deviceType: d.deviceType,
        protocol: d.protocol,
        status: d.status,
        battery: d.battery,
        signal: d.signal,
        lastSeen: new Date(),
        gatewayId: gwDbId,
        siteId: d.siteId,
      },
      create: {
        id: d.id,
        deviceId: d.deviceId,
        name: d.name,
        deviceType: d.deviceType,
        protocol: d.protocol,
        status: d.status,
        firmware: 'v2.4.0',
        firmwareVer: 'v2.4.0',
        battery: d.battery,
        signal: d.signal,
        lastSeen: new Date(),
        gatewayId: gwDbId,
        siteId: d.siteId,
      },
    })

    // Seed latest telemetry points for each metric of this device
    for (const [metric, value] of Object.entries(d.metrics)) {
      await prisma.telemetry.create({
        data: {
          deviceId: savedDev.id,
          metric,
          value: Number(value),
          unit: metric === 'temperature' ? '°C' : metric === 'humidity' ? '%' : '',
          timestamp: new Date(),
        },
      })
    }
  }

  // 4b. Seed PoEMS Energy Meter Devices linked to SITE-BTG (POEMS Plant - Batang)
  const poemsAssets = loadPoemsAssets()
  for (const r of poemsAssets) {
    if (r.status !== 'available' && r.status !== 'available_unused') continue
    const numStr = String(r.no).padStart(3, '0')
    const meterCode = `PM-BTG-${numStr}`
    const gwIdx = (r.no % 4) + 1
    const gwCode = `GW-BTG-0${gwIdx}`
    const gwDbId = gwIdByCode[gwCode] || null
    const isOnline = r.status === 'available'
    const protocol = gwIdx === 1 || gwIdx === 4 ? 'MQTT' : 'Modbus TCP'

    const savedMeter = await prisma.device.upsert({
      where: { deviceId: meterCode },
      update: {
        name: `${r.name} (${meterCode})`,
        deviceType: 'Energy Meter',
        protocol,
        status: isOnline ? 'online' : 'offline',
        firmware: r.no <= 17 ? 'PM5560-v4.2' : 'PM5350-v3.8',
        firmwareVer: r.no <= 17 ? 'v4.2' : 'v3.8',
        lastSeen: isOnline ? new Date() : null,
        gatewayId: gwDbId,
        siteId: btgId,
      },
      create: {
        id: meterCode,
        deviceId: meterCode,
        name: `${r.name} (${meterCode})`,
        deviceType: 'Energy Meter',
        protocol,
        status: isOnline ? 'online' : 'offline',
        firmware: r.no <= 17 ? 'PM5560-v4.2' : 'PM5350-v3.8',
        firmwareVer: r.no <= 17 ? 'v4.2' : 'v3.8',
        battery: 100,
        signal: isOnline ? 98 : 0,
        lastSeen: isOnline ? new Date() : null,
        gatewayId: gwDbId,
        siteId: btgId,
      },
    })

    const existingTel = await prisma.telemetry.count({ where: { deviceId: savedMeter.id } })
    if (existingTel === 0 && isOnline) {
      const baseKw = Math.round((15 + (r.no % 12) * 8.4) * 10) / 10
      await prisma.telemetry.createMany({
        data: [
          { deviceId: savedMeter.id, metric: 'power', value: baseKw, unit: 'kW', timestamp: new Date() },
          { deviceId: savedMeter.id, metric: 'voltage', value: 380.4, unit: 'V', timestamp: new Date() },
          { deviceId: savedMeter.id, metric: 'pf', value: 0.92, unit: '', timestamp: new Date() },
        ],
      })
    }
  }

  // 5. Seed Machines + Production Orders
  const machinesData = [
    { id: 'MCH-001', name: 'CNC Lathe #1', machineType: 'CNC Machine', model: 'Mazak QT-250', manufacturer: 'Mazak', serialNumber: 'SN-MZK-001', status: 'running', oee: 87.3, availability: 94.2, performance: 95.1, quality: 97.8, siteId: jktId },
    { id: 'MCH-002', name: 'CNC Mill #1', machineType: 'CNC Machine', model: 'Haas VF-4', manufacturer: 'Haas', serialNumber: 'SN-HAS-002', status: 'running', oee: 82.1, availability: 91.5, performance: 88.7, quality: 99.2, siteId: jktId },
    { id: 'MCH-003', name: 'Injection Molder #1', machineType: 'Injection Molding', model: 'Engel Victory 300', manufacturer: 'Engel', serialNumber: 'SN-ENG-003', status: 'warning', oee: 79.5, availability: 88.3, performance: 92.4, quality: 97.1, siteId: jktId },
    { id: 'MCH-004', name: 'Conveyor Belt #1', machineType: 'Conveyor', model: 'Dorner 3200', manufacturer: 'Dorner', serialNumber: 'SN-DRN-004', status: 'running', oee: 91.2, availability: 96.8, performance: 95.3, quality: 99.5, siteId: krwId },
    { id: 'MCH-005', name: 'Robot Arm #1', machineType: 'Robot', model: 'FANUC M-20iD', manufacturer: 'FANUC', serialNumber: 'SN-FNC-005', status: 'idle', oee: 85.7, availability: 93.1, performance: 90.8, quality: 98.4, siteId: krwId },
    { id: 'MCH-006', name: 'Packaging Line #1', machineType: 'Packaging', model: 'Bosch Pack 403', manufacturer: 'Bosch', serialNumber: 'SN-BSC-006', status: 'running', oee: 88.9, availability: 95.6, performance: 92.7, quality: 98.9, siteId: sbyId },
  ]

  for (const m of machinesData) {
    await prisma.machine.upsert({
      where: { id: m.id },
      update: { name: m.name, machineType: m.machineType, status: m.status, oee: m.oee, availability: m.availability, performance: m.performance, quality: m.quality, siteId: m.siteId },
      create: m,
    })
  }

  const productionData = [
    { id: 'PO-001', machineId: 'MCH-001', productName: 'Bearing Housing BH-200', targetCount: 500, actualCount: 387, defectCount: 3, status: 'running', startTime: new Date(Date.now() - 28800000) },
    { id: 'PO-002', machineId: 'MCH-002', productName: 'Gear Shaft GS-150', targetCount: 200, actualCount: 198, defectCount: 1, status: 'running', startTime: new Date(Date.now() - 21600000) },
    { id: 'PO-003', machineId: 'MCH-003', productName: 'Plastic Cap PC-50', targetCount: 10000, actualCount: 7230, defectCount: 45, status: 'running', startTime: new Date(Date.now() - 43200000) },
    { id: 'PO-004', machineId: 'MCH-006', productName: 'Assembly Kit AK-100', targetCount: 1000, actualCount: 1000, defectCount: 2, status: 'completed', startTime: new Date(Date.now() - 36000000), endTime: new Date() },
    { id: 'PO-005', machineId: 'MCH-005', productName: 'Welded Frame WF-300', targetCount: 150, actualCount: 89, defectCount: 0, status: 'running', startTime: new Date(Date.now() - 14400000) },
  ]

  for (const p of productionData) {
    await prisma.production.upsert({
      where: { id: p.id },
      update: { productName: p.productName, targetCount: p.targetCount, actualCount: p.actualCount, defectCount: p.defectCount, status: p.status },
      create: p,
    })
  }

  // 6. Seed Alarms & Alert Rules
  const alarmsData = [
    { id: 'ALM-001', alarmId: 'ALM-20250101-001', severity: 'critical', source: 'CNC Lathe #1', message: 'Spindle temperature exceeds threshold (>80°C)', status: 'active', createdAt: new Date(Date.now() - 120000) },
    { id: 'ALM-002', alarmId: 'ALM-20250101-002', severity: 'warning', source: 'Flow Meter D1', message: 'Flow rate below minimum threshold', status: 'active', createdAt: new Date(Date.now() - 300000) },
    { id: 'ALM-003', alarmId: 'ALM-20250101-003', severity: 'warning', source: 'pH Sensor G1', message: 'Sensor communication lost', status: 'active', createdAt: new Date(Date.now() - 600000) },
    { id: 'ALM-004', alarmId: 'ALM-20250101-004', severity: 'info', source: 'Conveyor Belt #1', message: 'Scheduled maintenance in 2 hours', status: 'acknowledged', acknowledgedBy: 'Admin', acknowledgedAt: new Date(Date.now() - 900000), createdAt: new Date(Date.now() - 1800000) },
    { id: 'ALM-005', alarmId: 'ALM-20250101-005', severity: 'critical', source: 'Injection Molder #1', message: 'Hydraulic pressure drop detected', status: 'active', createdAt: new Date(Date.now() - 60000) },
  ]

  for (const a of alarmsData) {
    await prisma.alarm.upsert({
      where: { alarmId: a.alarmId },
      update: { severity: a.severity, source: a.source, message: a.message, status: a.status },
      create: a,
    })
  }

  const rulesData = [
    { id: 'RULE-001', name: 'High Spindle Temperature', description: 'Trigger critical alarm when spindle temp > 80°C', metric: 'temperature', condition: '>', threshold: 80, severity: 'critical', cooldown: 300, enabled: true },
    { id: 'RULE-002', name: 'Excessive Vibration', description: 'Warn when vibration exceeds 0.8 mm/s', metric: 'vibration', condition: '>', threshold: 0.8, severity: 'warning', cooldown: 180, enabled: true },
    { id: 'RULE-003', name: 'Low Hydraulic Pressure', description: 'Critical alert when pressure drops below 2.5 bar', metric: 'pressure', condition: '<', threshold: 2.5, severity: 'critical', cooldown: 120, enabled: true },
    { id: 'RULE-004', name: 'Low Power Factor Penalty', description: 'Warn when PF drops below 0.85', metric: 'powerFactor', condition: '<', threshold: 0.85, severity: 'warning', cooldown: 600, enabled: true },
  ]

  for (const r of rulesData) {
    await prisma.alertRule.upsert({
      where: { id: r.id },
      update: r,
      create: r,
    })
  }

  // 7. Seed Energy Readings (if fewer than 60 rows)
  const existingEnergy = await prisma.energyReading.count()
  if (existingEnergy < 60) {
    const now = Date.now()
    let kwh = 245.8
    const readings = []
    for (let i = 60; i >= 0; i--) {
      kwh += (Math.random() - 0.45) * 4
      readings.push({
        meterId: 'PM-MAIN-01',
        kwh: Math.round(kwh * 100) / 100,
        voltage: Math.round((380 + (Math.random() - 0.5) * 6) * 10) / 10,
        current: Math.round((65 + (Math.random() - 0.5) * 10) * 10) / 10,
        powerFactor: Math.round((0.92 + (Math.random() - 0.5) * 0.04) * 1000) / 1000,
        timestamp: new Date(now - i * 60000),
      })
    }
    await prisma.energyReading.createMany({ data: readings })
  }

  // 8. Seed PlatformSettings & AuditLog
  const settingsData = [
    { key: 'platformName', value: 'IIoT Monitor Pro', description: 'Display name of the platform' },
    { key: 'timezone', value: 'Asia/Jakarta', description: 'Default plant timezone' },
    { key: 'pemsSimulatorRunning', value: 'true', description: 'PoEMS Energy Meter simulator status' },
    { key: 'pemsAnomaliesEnabled', value: 'true', description: 'PoEMS field anomaly injection flag' },
  ]

  for (const st of settingsData) {
    await prisma.platformSettings.upsert({
      where: { key: st.key },
      update: { value: st.value, description: st.description },
      create: st,
    })
  }

  const auditCount = await prisma.auditLog.count()
  if (auditCount === 0) {
    await prisma.auditLog.createMany({
      data: [
        { action: 'CREATE', resource: 'Database Seed', details: 'Full IIoT + PoEMS database initialized', ipAddress: '127.0.0.1' },
        { action: 'LOGIN', resource: 'Auth Service', details: 'Admin session initialized', ipAddress: '127.0.0.1' },
      ],
    })
  }

  const counts = {
    sites: await prisma.site.count(),
    users: await prisma.user.count(),
    gateways: await prisma.gateway.count(),
    devices: await prisma.device.count(),
    machines: await prisma.machine.count(),
    telemetry: await prisma.telemetry.count(),
    production: await prisma.production.count(),
    alarms: await prisma.alarm.count(),
    alertRules: await prisma.alertRule.count(),
    energyReadings: await prisma.energyReading.count(),
    auditLogs: await prisma.auditLog.count(),
    platformSettings: await prisma.platformSettings.count(),
  }

  console.log('=== Database Seed Complete! Record Counts: ===')
  console.table(counts)
}

main()
  .catch((e) => {
    console.error('Seed error:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
