# Industrial IoT (IIoT) Monitoring Platform v2.5.0

Platform pemantauan **Industrial Internet of Things (IIoT)** berbasis web secara *real-time* yang dilengkapi **RabbitMQ (MQTT Broker + AMQP Message Queue)** untuk manajemen data telemetri, manajemen perangkat (*device provisioning & remote command*), pemantauan mesin industri, metrik produksi, **OEE (Overall Equipment Effectiveness)**, konsumsi energi, serta manajemen alarm dan pemeliharaan (*maintenance*) multi-pabrik (*multi-site*).

---

## Daftar Isi

1. [Fitur Utama](#-fitur-utama)
2. [Arsitektur RabbitMQ (MQTT Broker, Manajemen Data & Device)](#-arsitektur-rabbitmq-mqtt-broker-manajemen-data--device)
   - [Topologi Port & Plugin RabbitMQ](#topologi-port--plugin-rabbitmq)
   - [Standar Hierarki Topik MQTT & Routing Key AMQP](#standar-hierarki-topik-mqtt--routing-key-amqp)
   - [Daftar Antrean (Queues) Manajemen Data & Perangkat](#daftar-antrean-queues-manajemen-data--perangkat)
3. [Flowchart Sistem](#-flowchart-sistem)
   - [1. Flowchart Arsitektur & Infrastruktur Sistem (End-to-End)](#1-flowchart-arsitektur--infrastruktur-sistem-end-to-end)
   - [2. Flowchart RabbitMQ MQTT Broker, Manajemen Data & Device](#2-flowchart-rabbitmq-mqtt-broker-manajemen-data--device)
   - [3. Flowchart Provisioning Perangkat & Perintah Downlink (Device Control)](#3-flowchart-provisioning-perangkat--perintah-downlink-device-control)
   - [4. Flowchart Alur Data Hybrid (3-Layer State & REST Fallback)](#4-flowchart-alur-data-hybrid-3-layer-state--rest-fallback)
   - [5. Flowchart Autentikasi & Keamanan Akses](#5-flowchart-autentikasi--keamanan-akses)
   - [6. Skema Database (ERD)](#6-skema-database-erd)
4. [Modul & Navigasi Aplikasi (25 Halaman)](#-modul--navigasi-aplikasi-25-halaman)
5. [Tech Stack](#-tech-stack)
6. [Struktur Direktori](#-struktur-direktori)
7. [Daftar REST API, Endpoint MQTT & Event WebSocket](#-daftar-rest-api-endpoint-mqtt--event-websocket)
8. [Cara Menjalankan Proyek](#-cara-menjalankan-proyek)

---

## Fitur Utama

- **RabbitMQ MQTT Broker & AMQP Message Queue**: Menggunakan RabbitMQ dengan plugin `rabbitmq_mqtt`, `rabbitmq_web_mqtt`, dan `rabbitmq_management` untuk menjembatani protokol **MQTT (Port 1883)** dari sensor/gateway dengan antrean pesan **AMQP 0-9-1 (Port 5672)** secara *durable* dan *fault-tolerant*.
- **Manajemen Perangkat IoT (Device Provisioning & Remote Control)**: Pendaftaran perangkat otomatis memetakan topik MQTT (*Uplink Telemetry*, *Status/LWT*, *Alarms*, *Downlink Command*, dan *Firmware OTA*). Operator dapat mengirimkan perintah langsung ke perangkat (`reboot`, `calibrate`, `set-interval`, `ota-update`) dari antarmuka web.
- **Real-Time Telemetry Streaming**: Pemantauan metrik mesin (Suhu, RPM, Daya) dan sensor (Getaran, Tekanan, Flow, Energi, pH, Level, Proximity) secara *real-time* melalui **RabbitMQ → Socket.IO Bridge** (interval 2 detik).
- **3-Layer Frontend State Architecture & Hybrid Fallback**: Menggabungkan **Server State** (TanStack Query), **Real-Time State** (Zustand + WebSocket), dan **UI State** (Zustand + LocalStorage). Jika koneksi WebSocket terputus, sistem otomatis beralih (*fallback*) ke **REST API** tanpa kehilangan tampilan data.
- **Analitik OEE Komprehensif**: Perhitungan dan visualisasi **Availability**, **Performance**, dan **Quality** per mesin maupun per *site* pabrik.
- **Manajemen Alarm & Alert Rules**: Deteksi anomali otomatis dari antrean `iiot.alarms.queue`, notifikasi *toast* langsung (*real-time*), *acknowledge* alarm, riwayat alarm, dan konfigurasi aturan ambang batas (*threshold* & *cooldown*).
- **Manajemen Energi**: Pemantauan konsumsi daya (kWh), tegangan (V), arus (A), dan *Power Factor* beserta estimasi biaya dan jejak karbon.

---

## Arsitektur RabbitMQ (MQTT Broker, Manajemen Data & Device)

### Topologi Port & Plugin RabbitMQ

Konfigurasi RabbitMQ disimpan pada `docker/rabbitmq/rabbitmq.conf` dan `docker/rabbitmq/enabled_plugins`:

| Port | Protokol | Plugin RabbitMQ | Fungsi dalam Sistem IIoT |
| :--- | :--- | :--- | :--- |
| `1883` | **MQTT (TCP)** | `rabbitmq_mqtt` | Broker utama untuk koneksi sensor IoT, PLC, dan IIoT Edge Gateway. |
| `5672` | **AMQP 0-9-1** | Core Broker | Konsumsi antrean data (*telemetry ingestion*, *alarm worker*, *device management*). |
| `15675` | **Web-MQTT (WS)** | `rabbitmq_web_mqtt` | Koneksi MQTT di atas WebSocket untuk perangkat berbasis web/edge modern. |
| `15672` | **HTTP / UI** | `rabbitmq_management` | Dashboard manajemen RabbitMQ & HTTP API untuk inspeksi antrean dan *publish* perintah. |

---

### Standar Hierarki Topik MQTT & Routing Key AMQP

Plugin `rabbitmq_mqtt` menerjemahkan seluruh pesan MQTT ke dalam **Topic Exchange `amq.topic`** (di mana pemisah garis miring `/` pada topik MQTT otomatis dikonversi menjadi titik `.` pada *routing key* AMQP):

| Arah Aliran | Pola Topik MQTT (`/` separator) | Routing Key AMQP (`.` separator) | QoS | Kegunaan |
| :--- | :--- | :--- | :--- | :--- |
| **Uplink** (Device → Platform) | `iiot/{siteId}/{gatewayId}/{deviceId}/telemetry` | `iiot.{siteId}.{gatewayId}.{deviceId}.telemetry` | `1` | Pengiriman data sensor & metrik mesin berkala. |
| **Uplink** (Device → Platform) | `iiot/{siteId}/{gatewayId}/{deviceId}/status` | `iiot.{siteId}.{gatewayId}.{deviceId}.status` | `1` | Status koneksi (*Online/Offline* via *MQTT Last Will & Testament*) & *heartbeat*. |
| **Uplink** (Device → Platform) | `iiot/{siteId}/{gatewayId}/{deviceId}/alarms` | `iiot.{siteId}.{gatewayId}.{deviceId}.alarms` | `2` | Pelaporan alarm darurat & pelanggaran ambang batas dari *edge*. |
| **Downlink** (Platform → Device) | `iiot/{siteId}/{gatewayId}/{deviceId}/command` | `iiot.{siteId}.{gatewayId}.{deviceId}.command` | `1` | Perintah kendali jarak jauh (`reboot`, `calibrate`, `set-interval`, `reset-alarm`). |
| **Downlink** (Platform → Device) | `iiot/{siteId}/{gatewayId}/{deviceId}/ota` | `iiot.{siteId}.{gatewayId}.{deviceId}.ota` | `2` | Instruksi pengunduhan & pembaruan *Firmware Over-The-Air (OTA)*. |

---

### Daftar Antrean (Queues) Manajemen Data & Perangkat

Seluruh antrean dideklarasikan sebagai **Durable Queue** dan diikat (*bound*) ke exchange `amq.topic`:

1. **`iiot.telemetry.queue`** (`iiot.*.*.*.telemetry`): Menampung aliran data sensor berkecepatan tinggi (*buffering/backpressure*) sebelum disimpan ke *hypertable* **TimescaleDB** dan disiarkan ke browser via WebSocket.
2. **`iiot.alarms.queue`** (`iiot.*.*.*.alarms`): Memproses insiden kritis secara prioritas untuk dievaluasi terhadap `AlertRule` dan memicu notifikasi `AlarmToast`.
3. **`iiot.device.status.queue`** (`iiot.*.*.*.status`): Melacak siklus hidup perangkat (*provisioning*, *heartbeat*, `lastSeen`, baterai, sinyal, dan status *online/offline*).
4. **`iiot.device.commands.queue`** (`iiot.*.*.*.command`): Mengelola antrean perintah *downlink* dari operator menuju perangkat atau gateway target.
5. **`iiot.ota.queue`** (`iiot.*.*.*.ota`): Mengelola distribusi *firmware* ke kelompok perangkat secara bertahap.

---

## Flowchart Sistem

### 1. Flowchart Arsitektur & Infrastruktur Sistem (End-to-End)

```mermaid
flowchart TB
    subgraph Edge["Layer Perangkat & Pabrik (Edge Layer)"]
        Sensors["Sensor IoT\n(Temp, Vibration, Pressure, Flow, Power, pH)"]
        Machines["Mesin Industri\n(CNC, Injection Molder, Conveyor, Robot Arm)"]
        Gateways["IIoT Edge Gateways\n(MQTT / Modbus TCP / OPC-UA)"]
        Sensors --> Gateways
        Machines --> Gateways
    end

    subgraph Broker["Message Broker & Queue Layer (RabbitMQ)"]
        MQTTPort["RabbitMQ MQTT Plugin (:1883)\n& Web-MQTT (:15675)"]
        Exchange{{"Topic Exchange\n'amq.topic'"}}
        QTelemetry[("Queue:\niiot.telemetry.queue")]
        QAlarms[("Queue:\niiot.alarms.queue")]
        QStatus[("Queue:\niiot.device.status.queue")]
        QCmd[("Queue:\niiot.device.commands.queue")]

        MQTTPort <--> Exchange
        Exchange -->|iiot.*.*.*.telemetry| QTelemetry
        Exchange -->|iiot.*.*.*.alarms| QAlarms
        Exchange -->|iiot.*.*.*.status| QStatus
        Exchange -->|iiot.*.*.*.command| QCmd
    end

    subgraph Backend["Backend & Real-Time Services Layer"]
        WSService["IIoT WS + RabbitMQ Bridge (:3002)\nBun + Socket.IO Server\nHealthcheck (:3003)"]
        NextApp["Next.js 16 App Server (:3000)\nApp Router + REST API (/api/mqtt, /api/devices)"]
    end

    subgraph Database["Time-Series & Relational Database Layer"]
        TimescaleDB[("PostgreSQL 16 + TimescaleDB (:5432)\nHypertables: Telemetry & EnergyReading\nMaster Data: Device, Machine, Gateway, Alarm")]
    end

    subgraph Proxy["Reverse Proxy Layer"]
        Caddy["Caddy Web Server (:81)\nRouting HTTP & WebSocket"]
    end

    subgraph Client["Frontend Layer (Browser)"]
        UI["React 19 + Tailwind CSS 4 + shadcn/ui\n25 Halaman Modul IIoT"]
    end

    Gateways <-->|MQTT Publish / Subscribe (:1883)| MQTTPort
    QTelemetry & QAlarms & QStatus --> WSService
    WSService -->|Ingest Batch / Update Status| TimescaleDB
    NextApp <-->|Publish Command / Query Queue (:15672 / :5672)| Exchange
    NextApp <-->|Prisma ORM| TimescaleDB
    Caddy -->|HTTP Traffic| NextApp
    Caddy -->|?XTransformPort=3002| WSService
    UI <-->|HTTP REST & Socket.IO (:81)| Caddy
```

---

### 2. Flowchart RabbitMQ MQTT Broker, Manajemen Data & Device

Diagram ini menunjukkan bagaimana data dari perangkat dikelola oleh **RabbitMQ** mulai dari penerimaan paket MQTT, pemisahan ke dalam antrean AMQP sesuai jenis pesan, penyimpanan ke TimescaleDB, hingga penyiaran *real-time* ke pengguna.

```mermaid
flowchart TD
    Dev(["Perangkat IoT / Edge Gateway"]) -->|Publish Paket MQTT\nPort 1883| RMQ["RabbitMQ Broker\n(Plugin rabbitmq_mqtt)"]

    RMQ --> AuthCheck{"Autentikasi Kredensial\n& Validasi VHost '/'?"}
    AuthCheck -->|Ditolak| Reject["Putuskan Koneksi MQTT (CONNACK Error)"]
    AuthCheck -->|Diterima| TopicEx["Teruskan ke Topic Exchange 'amq.topic'\nKonversi '/' menjadi '.' pada Routing Key"]

    TopicEx --> RouteType{"Evaluasi Pola\nRouting Key?"}

    RouteType -->|iiot.*.*.*.telemetry| TelemetryQ["Queue: iiot.telemetry.queue"]
    RouteType -->|iiot.*.*.*.alarms| AlarmQ["Queue: iiot.alarms.queue"]
    RouteType -->|iiot.*.*.*.status| StatusQ["Queue: iiot.device.status.queue"]

    subgraph DataManagement["Manajemen Data (Data Ingestion & Processing)"]
        TelemetryQ --> ConsumerT["Worker / Bridge Consumer"]
        ConsumerT --> SaveHypertable["Simpan ke Hypertable TimescaleDB\n(Tabel Telemetry & EnergyReading)"]
        ConsumerT --> StreamWS["Broadcast Socket.IO Event:\n'telemetry' & 'mqtt-message'"]

        AlarmQ --> ConsumerA["Alarm Rule Evaluator"]
        ConsumerA --> SaveAlarm["Simpan Insiden ke Tabel Alarm"]
        ConsumerA --> PushAlarmWS["Broadcast Socket.IO Event: 'alarms'\n& Tampilkan AlarmToast"]
    end

    subgraph DeviceManagement["Manajemen Status Perangkat (Device Lifecycle)"]
        StatusQ --> ConsumerS["Device Lifecycle Manager"]
        ConsumerS --> UpdateDeviceDB["Update Tabel Device:\nstatus (online/offline), lastSeen, battery, signal"]
        UpdateDeviceDB --> SyncStore["Sinkronisasi Status Perangkat di UI"]
    end

    StreamWS & PushAlarmWS & SyncStore --> DashboardUI(["Tampilan Live Dashboard & Halaman Devices"])
```

---

### 3. Flowchart Provisioning Gateway, Perangkat & Perintah Downlink (Device Control)

Diagram berikut menjelaskan alur ketika Administrator/Operator mendaftarkan **Edge Gateway baru (`Add Gateway`)**, mendaftarkan **Sensor/Perangkat (`Add Device`)**, atau mengirimkan perintah jarak jauh (*Downlink Command* / *OTA*) melalui RabbitMQ.

```mermaid
flowchart LR
    subgraph GatewayProv["A. Alur Registrasi & Provisioning Gateway (Add Gateway)"]
        AdminGw(["Operator / Admin"]) -->|Menu Gateways -> Klik 'Add Gateway'| FormGw["Input Nama, Site, Protokol\n(MQTT/OPC-UA/Modbus/LoRaWAN), IP & Port"]
        FormGw -->|POST /api/gateways| APIGw["Next.js Gateway Manager"]
        APIGw --> GenNamespace["Generate Gateway ID & Namespace MQTT:\niiot/{siteId}/{gatewayId}/#\nClient ID: iiot-gw-{gatewayId}"]
        GenNamespace --> PubGwEvent["Publish Event 'gateway.provisioned'\nke Exchange 'amq.topic'"]
        PubGwEvent --> ShowCreds["Tampilkan Modal Kredensial MQTT,\nTopik Publish/Subscribe & CLI Config"]
    end

    subgraph Provisioning["B. Alur Registrasi & Provisioning Perangkat (Add Device)"]
        Admin(["Operator / Admin"]) -->|Menu Devices -> Klik 'Add Device'| FormUI["Input Nama, Tipe Sensor,\nPilih Gateway & Pabrik (Site)"]
        FormUI -->|POST /api/devices| APIDev["Next.js Device Manager"]
        APIDev --> GenTopic["Generate 5 Topik MQTT di bawah Gateway:\niiot/{site}/{gw}/{devId}/*"]
        GenTopic --> PubProv["Publish Event 'device.provisioned'\nke Exchange 'amq.topic'"]
        PubProv --> ReadyDev["Perangkat Aktif & Siap Streaming"]
    end

    subgraph DownlinkCommand["C. Alur Pengiriman Perintah ke Perangkat (Downlink)"]
        Operator(["Operator"]) -->|Klik 'Command' pada Device| CmdModal["Pilih Aksi:\nReboot / Calibrate / Set Interval / OTA"]
        CmdModal -->|POST /api/mqtt| APIMqtt["RabbitMQ Publisher\n(src/lib/rabbitmq.ts)"]
        APIMqtt -->|Publish Routing Key:\niiot.{site}.{gw}.{devId}.command| ExchangeCmd{{"RabbitMQ Exchange\n'amq.topic'"}}
        ExchangeCmd --> CmdQueue[("Queue:\niiot.device.commands.queue")]
        ExchangeCmd -->|Push via MQTT Subscriber\nQoS 1 / QoS 2| TargetDevice(["Perangkat IoT / Gateway Target"])
        TargetDevice -->|Eksekusi & Kirim ACK Status| StatusTopic["Publish ke .../status"]
    end
```

---

### 4. Flowchart Alur Data Hybrid (3-Layer State & REST Fallback)

Sistem menggunakan arsitektur **3-Layer State** agar tampilan *Dashboard*, *Live Monitoring*, dan *Devices* tetap berjalan mulus baik saat layanan *streaming* terhubung maupun terputus.

```mermaid
flowchart TD
    Start(["Aplikasi Dimuat (Browser)"]) --> InitWS["Inisialisasi WSInit & TanStack Query"]
    
    InitWS --> CheckWS{"Status Koneksi\nWebSocket (:3002)?"}

    CheckWS -->|Terhubung (Connected)| StreamMode["Mode Real-Time Streaming\n(RabbitMQ → Socket.IO Bridge)"]
    CheckWS -->|Terputus (Disconnected)| FallbackMode["Mode REST API Fallback"]

    subgraph RealtimeLayer["Layer 1: Real-Time State (Zustand)"]
        StreamMode --> ReceiveInit["Terima Event 'init'\n(Mesin, Sensor, Alarm, Energi, Status Broker MQTT)"]
        ReceiveInit --> ListenEvents["Dengarkan Event Berkelanjutan:\n- 'telemetry' & 'mqtt-message' (tiap 2 dtk)\n- 'energy' (tiap 2 dtk)\n- 'production' (tiap 5 dtk)\n- 'alarms' (tiap 8 dtk)"]
        ListenEvents --> UpdateRTStore["Update useRealtimeStore & useIIoTStore"]
    end

    subgraph ServerLayer["Layer 2: Server State (TanStack Query)"]
        FallbackMode --> FetchREST["Fetch REST API Endpoints:\n- /api/machines & /api/devices\n- /api/mqtt (Status Broker & Antrean)\n- /api/alarms & /api/production\n- /api/energy & /api/telemetry"]
        FetchREST --> NormalizeData["Normalisasi Data Server\n& Buat Sparkline Sintetis"]
    end

    subgraph UILayer["Layer 3: UI State (Zustand + LocalStorage)"]
        GlobalFilters["Filter Global & Preferensi UI:\n- Pilihan Pabrik (Site)\n- Rentang Waktu (Time Range)\n- Konfigurasi Grafik & Tema"]
    end

    UpdateRTStore --> MergeLogic{"Hybrid Data Merge\nisConnected && wsData.length > 0?"}
    NormalizeData --> MergeLogic
    GlobalFilters --> RenderUI

    MergeLogic -->|Ya| UseWS["Gunakan Data Streaming\n(Badge: STREAMING / LIVE)"]
    MergeLogic -->|Tidak| UseREST["Gunakan Data REST API\n(Badge: REST API Fallback)"]

    UseWS --> RenderUI["Render Komponen Halaman, KPI, & Grafik Recharts"]
    UseREST --> RenderUI
```

---

### 5. Flowchart Autentikasi & Keamanan Akses

```mermaid
flowchart TD
    User(["Pengguna Mengakses URL"]) --> Middleware["Next.js Middleware (middleware.ts)"]
    
    Middleware --> IsAsset{"Apakah Rute Publik / Aset\n(/_next, /api, favicon)?"}
    IsAsset -->|Ya| AllowAsset["Izinkan Akses Langsung"]
    
    IsAsset -->|Tidak| ReadCookie["Baca Cookie 'iiot-session'"]
    ReadCookie --> VerifyJWT{"Verifikasi JWT\n(HS256 via jose)?"}

    VerifyJWT -->|Tidak Valid / Kosong| IsLoginPage{"Apakah di Halaman\n/login?"}
    IsLoginPage -->|Tidak| RedirectLogin["Redirect ke /login?callbackUrl=..."]
    IsLoginPage -->|Ya| ShowLogin["Tampilkan Halaman Login"]

    ShowLogin --> SubmitCreds["Submit Email & Password\nPOST /api/auth/login"]
    SubmitCreds --> ValidateZod{"Validasi Input (Zod)\n& Cek User di DB?"}
    ValidateZod -->|Gagal / Inactive| ReturnError["Tampilkan Pesan Error (400/401/403)"]
    ValidateZod -->|Berhasil| CreateSession["Update lastLogin di DB\n& Set Cookie HTTP-Only 'iiot-session'"]
    CreateSession --> RedirectHome["Redirect ke Dashboard (/)"]

    VerifyJWT -->|Valid (Authenticated)| IsLoginPageAuth{"Apakah Mengakses\n/login?"}
    IsLoginPageAuth -->|Ya| RedirectHome
    IsLoginPageAuth -->|Tidak| RenderApp["Buka Aplikasi Utama (SPA Navigation)"]
```

---

### 6. Skema Database (ERD)

```mermaid
erDiagram
    SITE ||--o{ DEVICE : "memiliki"
    SITE ||--o{ MACHINE : "memiliki"
    SITE ||--o{ GATEWAY : "memiliki"
    GATEWAY ||--o{ DEVICE : "menghubungkan"
    DEVICE ||--o{ TELEMETRY : "menghasilkan"
    MACHINE ||--o{ PRODUCTION : "menjalankan"
    USER ||--o{ AUDIT_LOG : "mencatat"

    SITE {
        string id PK
        string name
        string code UK
        string address
        string timezone
        string status
    }

    GATEWAY {
        string id PK
        string name
        string gatewayId UK
        string protocol
        string status
        string ip
        int port
        string siteId FK
    }

    DEVICE {
        string id PK
        string name
        string deviceId UK
        string deviceType
        string protocol
        string status
        float battery
        float signal
        string gatewayId FK
        string siteId FK
    }

    MACHINE {
        string id PK
        string name
        string machineType
        string status
        float oee
        float availability
        float performance
        float quality
        string siteId FK
    }

    TELEMETRY {
        string id PK
        string deviceId FK
        string metric
        float value
        string unit
        datetime timestamp
    }

    PRODUCTION {
        string id PK
        string machineId FK
        string productName
        int targetCount
        int actualCount
        int defectCount
        string status
    }

    ALARM {
        string id PK
        string alarmId UK
        string severity
        string source
        string message
        string status
        string acknowledgedBy
    }

    ALERT_RULE {
        string id PK
        string name
        string metric
        string condition
        float threshold
        string severity
        int cooldown
        boolean enabled
    }

    ENERGY_READING {
        string id PK
        string meterId
        float kwh
        float voltage
        float current
        float powerFactor
        datetime timestamp
    }

    USER {
        string id PK
        string name
        string email UK
        string role
        string status
        datetime lastLogin
    }

    AUDIT_LOG {
        string id PK
        string userId FK
        string action
        string resource
        string ipAddress
    }
```

---

## Modul & Navigasi Aplikasi (25 Halaman)

| Kategori | Halaman (`PageId`) | Deskripsi Fungsi |
| :--- | :--- | :--- |
| **1. OVERVIEW** | **Dashboard** (`dashboard`) | Ringkasan KPI utama pabrik, status mesin, alarm aktif, konsumsi energi, dan metrik OEE. |
| | **Availability Mesin** (`availability`) | Analisis waktu operasional (*uptime*), *downtime*, dan kesiapan mesin. |
| | **Performance Mesin** (`performance`) | Analisis kecepatan siklus produksi, RPM, dan efisiensi beban kerja mesin. |
| | **Quality** (`quality`) | Analisis rasio produk baik (*good count*) terhadap produk cacat (*defect rate*). |
| **2. OPERATIONS** | **Live Monitoring** (`live-monitoring`) | Pemantauan telemetri mesin & sensor secara *real-time* lengkap dengan *sparkline* dan indikator status. |
| | **Assets & Machines** (`assets-machines`) | Inventaris detail mesin industri, skor kesehatan (*health score*), dan spesifikasi aset. |
| | **Production** (`production`) | Pelacakan *Production Order* (target vs aktual, progres produksi, tingkat cacat). |
| | **Maintenance** (`maintenance`) | Penjadwalan pemeliharaan preventif, korektif, dan prediktif beserta *work order*. |
| **3. ANALYTICS** | **Historical Data** (`historical-data`) | Penjelajahan data historis sensor berdasarkan rentang waktu dengan fitur ekspor CSV. |
| | **Analytics** (`analytics`) | Analisis tren mendalam, korelasi antar metrik sensor, dan deteksi anomali. |
| | **Energy Monitoring** (`energy-monitoring`) | Pemantauan kWh, tegangan, arus, *power factor*, serta analisis biaya listrik. |
| | **OEE** (`oee`) | Perhitungan mendalam *Overall Equipment Effectiveness* ($\text{Availability} \times \text{Performance} \times \text{Quality}$). |
| | **Reports** (`reports`) | Pembuatan dan pengunduhan laporan berkala (produksi, energi, alarm, pemeliharaan). |
| **4. ALERTS** | **Active Alarms** (`active-alarms`) | Daftar alarm aktif (*Critical*, *Warning*, *Info*) dengan aksi *Acknowledge* cepat. |
| | **Alarm History** (`alarm-history`) | Log riwayat seluruh insiden alarm yang telah diselesaikan (*resolved*). |
| | **Alert Rules** (`alert-rules`) | Konfigurasi aturan pemicu alarm otomatis (metrik, kondisi operator, ambang batas, *cooldown*). |
| **5. MANAGEMENT** | **Devices** (`devices`) | Manajemen perangkat IoT, inspeksi antrean **RabbitMQ MQTT**, *auto-provisioning* topik, & pengiriman perintah *downlink*. |
| | **Gateways** (`gateways`) | Manajemen *edge gateway*, alamat IP/Port, protokol komunikasi (MQTT, OPC-UA, Modbus), dan perangkat terhubung. |
| | **Firmware / OTA** (`firmware-ota`) | Manajemen versi *firmware* perangkat dan distribusi pembaruan *Over-The-Air (OTA)* via `iiot.ota.queue`. |
| **6. ADMINISTRATION** | **Users** (`users`) | Manajemen akun pengguna, status aktif, dan riwayat login terakhir. |
| | **Sites** (`sites`) | Manajemen lokasi pabrik/fasilitas produksi multi-cabang beserta zona waktu. |
| | **Roles & Permissions** (`roles-permissions`) | Pengaturan hak akses berbasis peran (*Admin*, *Engineer*, *Operator*, *Viewer*). |
| | **Audit Log** (`audit-log`) | Pencatatan jejak aktivitas pengguna untuk keamanan dan kepatuhan audit. |
| | **Diagnostics** (`diagnostics`) | Pemantauan kesehatan sistem (termasuk RabbitMQ Broker, TimescaleDB, WebSocket) & diagram *3-Layer State*. |
| | **Platform Settings** (`settings`) | Konfigurasi parameter global platform, notifikasi, dan integrasi sistem. |

---

## Tech Stack

| Komponen | Teknologi |
| :--- | :--- |
| **Framework Utama** | [Next.js 16.1](https://nextjs.org/) (App Router, Standalone Build) + [React 19](https://react.dev/) |
| **Bahasa Pemrograman** | TypeScript 5 |
| **Message Broker & MQTT** | [RabbitMQ 3.13](https://www.rabbitmq.com/) (`rabbitmq_mqtt` :1883, `AMQP` :5672, `rabbitmq_web_mqtt` :15675, `rabbitmq_management` :15672) |
| **Real-Time Bridge** | [Socket.IO](https://socket.io/) + RabbitMQ Bridge dijalankan di atas runtime [Bun](https://bun.sh/) (`mini-services/iiot-ws`) |
| **Styling & UI** | Tailwind CSS 4, [shadcn/ui](https://ui.shadcn.com/) (Radix UI), Lucide Icons, Framer Motion |
| **Visualisasi Data** | [Recharts](https://recharts.org/) |
| **State Management** | [Zustand 5](https://zustand-demo.pmnd.rs/) (Real-time & UI State) + [TanStack Query v5](https://tanstack.com/query) (Server State) |
| **Database & ORM** | PostgreSQL 16 + [TimescaleDB](https://www.timescale.com/) (Time-Series Hypertables) + [Prisma ORM 6](https://www.prisma.io/) |
| **Autentikasi** | Custom JWT Session (`jose` HS256 HTTP-Only Cookie) + Validasi Schema `zod` |
| **Deployment & Proxy** | Docker Compose, Caddy 2 Reverse Proxy, PM2 |

---

## Struktur Direktori

```text
IoTPlatform/
├── docker/
│   └── rabbitmq/
│       ├── enabled_plugins       # Mengaktifkan rabbitmq_mqtt, rabbitmq_web_mqtt, rabbitmq_management
│       └── rabbitmq.conf         # Konfigurasi listener MQTT (:1883), AMQP (:5672), & exchange amq.topic
├── mini-services/
│   └── iiot-ws/                  # Layanan mikro WebSocket + RabbitMQ Bridge (Socket.IO + Bun)
│       ├── index.ts              # Deklarasi Queue RabbitMQ, Bridge MQTT -> WS (:3002), & Healthcheck (:3003)
│       ├── package.json
│       └── Dockerfile
├── prisma/
│   └── schema.prisma             # Skema database PostgreSQL / TimescaleDB
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── api/                  # Endpoint REST API
│   │   │   ├── mqtt/route.ts     # Inspeksi status RabbitMQ, antrean AMQP, & publish perintah MQTT
│   │   │   ├── devices/route.ts  # CRUD perangkat IoT + auto-provisioning topik MQTT RabbitMQ
│   │   │   └── ...               # machines, alarms, production, energy, telemetry, sites, users
│   │   ├── login/                # Halaman autentikasi pengguna
│   │   └── page.tsx              # Entry point utama & router halaman berbasis state
│   ├── features/                 # Modul halaman berdasarkan domain bisnis (25 halaman)
│   ├── hooks/queries/            # Custom hooks TanStack Query per entitas API
│   ├── lib/
│   │   ├── rabbitmq.ts           # Library manajemen topik MQTT, antrean AMQP, & HTTP API RabbitMQ
│   │   ├── db.ts                 # Klien Prisma ORM
│   │   └── session.ts            # Manajemen sesi JWT
│   ├── services/websocket/       # Klien Socket.IO (iiot-client.ts)
│   ├── shared/                   # Komponen bersama (GlobalFilters, StateArchitectureDiagram, dll.)
│   ├── store/                    # Zustand stores (realtime-store, ui-store, iiot, navigation)
│   └── types/                    # Definisi tipe TypeScript terpusat
├── Caddyfile                     # Konfigurasi reverse proxy Caddy (:81)
├── docker-compose.yml            # Orkestrasi 5 kontainer (RabbitMQ, WS Bridge, TimescaleDB, App, Caddy)
├── Dockerfile                    # Multi-stage Dockerfile untuk Next.js
├── middleware.ts                 # Proteksi rute & verifikasi sesi JWT
└── package.json
```

---

## Daftar REST API, Endpoint MQTT & Event WebSocket

### REST API Endpoints (`src/app/api/`)

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/mqtt` | Mengambil status broker RabbitMQ, metrik *publish/deliver rate*, daftar 5 antrean AMQP/MQTT, dan log pesan MQTT terbaru. |
| `POST` | `/api/mqtt` | Mengirimkan pesan/perintah MQTT (`reboot`, `calibrate`, `set-interval`, `ota-update`) ke topik perangkat via exchange `amq.topic`. |
| `GET` | `/api/gateways` | Mengambil daftar IIoT Edge Gateway beserta *namespace* topik MQTT masing-masing gateway. |
| `POST` | `/api/gateways` | Mendaftarkan Gateway baru, membuat *namespace* `iiot/{siteId}/{gatewayId}/#`, dan mengembalikan kredensial koneksi MQTT. |
| `DELETE` | `/api/gateways?id=...` | Menghapus Gateway dari platform. |
| `GET` | `/api/devices` | Mengambil daftar perangkat sensor IoT beserta peta topik MQTT masing-masing perangkat. |
| `POST` | `/api/devices` | Mendaftarkan perangkat baru sekaligus melakukan *auto-provisioning* topik MQTT pada RabbitMQ. |
| `PATCH` | `/api/devices` | Memperbarui konfigurasi/gateway perangkat atau mengirim perintah langsung ke perangkat. |
| `DELETE` | `/api/devices?id=...` | Menghapus perangkat dan mengirim event *decommission* ke antrean status RabbitMQ. |
| `GET` | `/api/machines` | Mengambil daftar status mesin dan metrik OEE (`siteId` & `status` filter). |
| `GET` | `/api/alarms` | Mengambil daftar alarm dengan filter `severity`, `status`, dan `source`. |
| `GET` | `/api/production` | Mengambil daftar *Production Order* beserta progres dan jumlah produk cacat. |
| `GET` | `/api/energy` | Mengambil data pembacaan energi (kWh, tegangan, arus, *power factor*). |
| `GET` | `/api/telemetry` | Mengambil data deret waktu (*time-series*) historis per perangkat dan metrik. |
| `POST` | `/api/auth/login` | Autentikasi email & password, mengembalikan cookie `iiot-session`. |
| `POST` | `/api/auth/logout` | Menghapus sesi login pengguna. |

### WebSocket & RabbitMQ Bridge Events (`mini-services/iiot-ws` - Port `3002`)

| Arah | Nama Event | Interval | Payload / Fungsi |
| :--- | :--- | :--- | :--- |
| **Server → Client** | `init` | Saat Koneksi | Mengirimkan snapshot awal `{ machines, devices, alarms, production, energyHistory, mqttBroker }`. |
| **Server → Client** | `telemetry` | Setiap 2 detik | Mengirim titik data terbaru untuk setiap mesin dan sensor. |
| **Server → Client** | `mqtt-message` | Setiap 2 detik / Aksi | Mengirim metadata paket MQTT (`topic`, `routingKey`, `direction`, `qos`, `payload`). |
| **Server → Client** | `energy` | Setiap 2 detik | Mengirim pembacaan meter energi terbaru (`kwh`, `voltage`, `current`, `powerFactor`). |
| **Server → Client** | `production` | Setiap 5 detik | Memperbarui jumlah produksi aktual dan persentase progres *Production Order*. |
| **Server → Client** | `alarms` | Setiap 8 detik | Mengirimkan daftar alarm terbaru apabila terdapat pemicu anomali baru. |
| **Client → Server** | `device-command` | Sesuai Aksi User | Meneruskan perintah *downlink* ke topik `iiot/{site}/{gw}/{devId}/command`. |
| **Client → Server** | `device-register` | Sesuai Aksi User | Mendaftarkan perangkat baru ke dalam siklus *streaming* MQTT/WebSocket. |
| **Client → Server** | `acknowledge-alarm` | Sesuai Aksi User | Mengubah status alarm menjadi `acknowledged` berdasarkan `alarmId`. |

---

## Cara Menjalankan Proyek

### 1. Mode Development (Lokal)

1. **Salin dan konfigurasi file environment:**
   ```bash
   cp .env.example .env
   ```

2. **(Opsional) Jalankan RabbitMQ & TimescaleDB melalui Docker:**
   ```bash
   docker compose up -d rabbitmq timescaledb
   ```
   *(Catatan: Jika kontainer RabbitMQ tidak dijalankan secara lokal, `src/lib/rabbitmq.ts` dan `mini-services/iiot-ws` otomatis berjalan dalam **Simulated Broker Mode** sehingga seluruh fitur UI, simulasi topik MQTT, dan pengiriman perintah tetap berfungsi penuh).*

3. **Instal dependensi & sinkronisasi database:**
   ```bash
   bun install
   bun --cwd mini-services/iiot-ws install
   bun run db:generate
   bun run db:push
   ```

4. **Jalankan layanan WebSocket + RabbitMQ Bridge (Terminal 1):**
   ```bash
   bun run ws
   ```

5. **Jalankan aplikasi Next.js (Terminal 2):**
   ```bash
   bun run dev
   ```
   *Akses aplikasi di `http://localhost:3000` dan RabbitMQ Management UI di `http://localhost:15672`.*

---

### 2. Mode Production (Docker Compose Lengkap)

```bash
# Buat volume eksternal untuk penyimpanan persisten PostgreSQL (jika belum ada)
docker volume create iotplatform_pgdata

# Build dan jalankan seluruh 5 layanan (rabbitmq, timescaledb, iiot-ws, app, caddy)
docker compose up -d --build
```

- **Aplikasi Web IIoT Platform:** `http://localhost:81`
- **RabbitMQ Management Console:** `http://localhost:15672`
- **Endpoint MQTT Broker (untuk Sensor/Gateway):** `mqtt://localhost:1883`
- **Endpoint Web-MQTT (WebSocket):** `ws://localhost:15675/ws`
