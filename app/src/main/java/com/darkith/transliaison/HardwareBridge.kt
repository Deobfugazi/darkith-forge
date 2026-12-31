package com.darkith.transliaison

import android.Manifest
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.PermissionInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.usb.UsbManager
import android.media.AudioManager
import android.media.MediaCodecList
import android.net.Uri
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.nfc.NfcAdapter
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.StatFs
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.Surface
import android.view.WindowManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.NetworkInterface
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * HardwareBridge: the device-hardware reach of the launcher (Bluetooth LE, local-network service discovery,
 * sensors, NFC state, USB host list, Wi-Fi/IP info, cast and system panels, permission census and requests).
 *
 * SPI-13: raw android.* only (no androidx), so the raw chain compiles against android.jar alone.
 * Every method returns a String: JSON on success, "ERROR: ..." on failure, never a fabricated reading.
 * A permission that is not granted is reported as an error naming the permission; nothing is faked.
 * Calls that wait for hardware (scan, discover, sensor) block the calling bridge thread for at most
 * the bounded time given, then return what was actually observed.
 */
class HardwareBridge(private val host: HomekeeperActivity) {

    companion object {
        const val VERSION = "hardware-bridge-1"
        const val REQ_PERMS = 0x0D77
        private const val MAX_WAIT_S = 20
    }

    private fun granted(p: String): Boolean = host.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun err(e: Throwable): String = "ERROR: " + (e.message ?: e.javaClass.simpleName)
    private fun clampS(s: Int, def: Int): Int = if (s <= 0) def else if (s > MAX_WAIT_S) MAX_WAIT_S else s

    private fun btScanPerm(): String =
        if (Build.VERSION.SDK_INT >= 31) Manifest.permission.BLUETOOTH_SCAN else Manifest.permission.ACCESS_FINE_LOCATION
    private fun btConnectPerm(): String =
        if (Build.VERSION.SDK_INT >= 31) Manifest.permission.BLUETOOTH_CONNECT else Manifest.permission.BLUETOOTH

    private fun adapter(): BluetoothAdapter? =
        (host.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    /** Launch an intent on the UI thread and report whether it really started. */
    private fun launch(i: Intent): String {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (DryRun.hit("hwOpen", DryRun.intentDetail(i))) return "OK: dry-run intercepted"
        val failure = AtomicReference<Throwable?>(null)
        val done = CountDownLatch(1)
        host.runOnUiThread {
            try { host.startActivity(i) } catch (t: Throwable) { failure.set(t) } finally { done.countDown() }
        }
        if (!done.await(3, TimeUnit.SECONDS)) return "ERROR: the system did not answer"
        val f = failure.get()
        return if (f == null) "OK: opened" else "ERROR: this device has no such page (" + (f.message ?: f.javaClass.simpleName) + ")"
    }

    /* ------------------------------------------------------------------ caps */

    private fun gcd(a: Int, b: Int): Int {
        var x = if (a < 0) -a else a
        var y = if (b < 0) -b else b
        while (y != 0) { val t = x % y; x = y; y = t }
        return if (x == 0) 1 else x
    }

    @Suppress("DEPRECATION")
    private fun displayTelemetry(): JSONObject {
        val out = JSONObject()
        val wm = host.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return out
        val dm = DisplayMetrics()
        val disp = wm.defaultDisplay
        var widthPx = 0
        var heightPx = 0
        try {
            disp?.getRealMetrics(dm)
            if (Build.VERSION.SDK_INT >= 30) {
                val bounds = wm.maximumWindowMetrics.bounds
                widthPx = bounds.width()
                heightPx = bounds.height()
            } else {
                widthPx = dm.widthPixels
                heightPx = dm.heightPixels
            }
        } catch (_: Throwable) {
            widthPx = host.resources.displayMetrics.widthPixels
            heightPx = host.resources.displayMetrics.heightPixels
            dm.setTo(host.resources.displayMetrics)
        }
        val density = if (dm.density > 0f) dm.density else 1f
        val xdpi = if (dm.xdpi > 0f) dm.xdpi else dm.densityDpi.toFloat()
        val ydpi = if (dm.ydpi > 0f) dm.ydpi else dm.densityDpi.toFloat()
        val wIn = if (xdpi > 0f) widthPx / xdpi else 0f
        val hIn = if (ydpi > 0f) heightPx / ydpi else 0f
        val diagIn = kotlin.math.sqrt((wIn * wIn + hIn * hIn).toDouble())
        val ppi = if (diagIn > 0.0) kotlin.math.round(kotlin.math.sqrt((widthPx.toDouble() * widthPx + heightPx.toDouble() * heightPx)) / diagIn).toInt() else dm.densityDpi
        val g = gcd(widthPx, heightPx)
        val rot = when (disp?.rotation) {
            Surface.ROTATION_90 -> 90
            Surface.ROTATION_180 -> 180
            Surface.ROTATION_270 -> 270
            else -> 0
        }
        val modes = JSONArray()
        val seenHz = LinkedHashSet<Int>()
        try {
            if (Build.VERSION.SDK_INT >= 23 && disp != null) {
                disp.supportedModes.forEach { seenHz.add(kotlin.math.round(it.refreshRate).toInt()) }
            } else if (disp != null) {
                seenHz.add(kotlin.math.round(disp.refreshRate).toInt())
            }
        } catch (_: Throwable) {}
        seenHz.sorted().forEach { modes.put(it) }
        out.put("widthPx", widthPx)
        out.put("heightPx", heightPx)
        out.put("widthDp", kotlin.math.round(widthPx / density).toInt())
        out.put("heightDp", kotlin.math.round(heightPx / density).toInt())
        out.put("density", Math.round(density * 100.0) / 100.0)
        out.put("densityDpi", dm.densityDpi)
        out.put("xdpi", Math.round(xdpi * 10.0) / 10.0)
        out.put("ydpi", Math.round(ydpi * 10.0) / 10.0)
        out.put("physicalInches", Math.round(diagIn * 100.0) / 100.0)
        out.put("ppi", ppi)
        out.put("aspectRatio", if (widthPx > 0 && heightPx > 0) "${widthPx / g}:${heightPx / g}" else "")
        out.put("rotationDeg", rot)
        out.put("orientation", if (widthPx > heightPx) "landscape" else "portrait")
        out.put("refreshHz", kotlin.math.round(disp?.refreshRate ?: 60f).toInt())
        out.put("supportedHz", modes)
        if (Build.VERSION.SDK_INT >= 24) out.put("hdr", disp?.isHdr ?: false)
        if (Build.VERSION.SDK_INT >= 26) out.put("wideColorGamut", disp?.isWideColorGamut ?: false)
        return out
    }

    private fun audioTelemetry(): JSONObject {
        val out = JSONObject()
        val pm = host.packageManager
        val am = host.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        if (Build.VERSION.SDK_INT >= 17 && am != null) {
            am.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)?.toIntOrNull()?.let { out.put("sampleRateHz", it) }
            am.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER)?.toIntOrNull()?.let { out.put("framesPerBuffer", it) }
        }
        out.put("lowLatency", pm.hasSystemFeature(PackageManager.FEATURE_AUDIO_LOW_LATENCY))
        out.put("proAudio", if (Build.VERSION.SDK_INT >= 23) pm.hasSystemFeature(PackageManager.FEATURE_AUDIO_PRO) else false)
        out.put("midi", if (Build.VERSION.SDK_INT >= 23) pm.hasSystemFeature(PackageManager.FEATURE_MIDI) else false)
        return out
    }

    private fun codecTelemetry(): JSONObject {
        val video = JSONObject()
        val audio = JSONArray()
        val audioSeen = LinkedHashSet<String>()
        val vMap = linkedMapOf(
            "video/av01" to "av1",
            "video/x-vnd.on2.vp9" to "vp9",
            "video/x-vnd.on2.vp8" to "vp8",
            "video/hevc" to "hevc",
            "video/avc" to "avc",
            "video/mp4v-es" to "mp4v",
            "video/3gpp" to "h263"
        )
        val aMap = linkedMapOf(
            "audio/mp4a-latm" to "aac",
            "audio/flac" to "flac",
            "audio/mpeg" to "mp3",
            "audio/opus" to "opus",
            "audio/vorbis" to "vorbis",
            "audio/amr-wb" to "amr-wb",
            "audio/raw" to "pcm"
        )
        try {
            val list = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
            val states = HashMap<String, BooleanArray>()
            list.forEach { info ->
                val isHw = if (Build.VERSION.SDK_INT >= 29) info.isHardwareAccelerated else {
                    val n = info.name.lowercase()
                    !n.startsWith("omx.google.") && !n.startsWith("c2.android.") && !n.contains("sw")
                }
                val isEnc = info.isEncoder
                info.supportedTypes.forEach { mimeRaw ->
                    val mime = mimeRaw.lowercase()
                    vMap[mime]?.let { key ->
                        val arr = states.getOrPut(key) { BooleanArray(4) } // [hwDec, swDec, hwEnc, swEnc]
                        val idx = (if (isEnc) 2 else 0) + (if (isHw) 0 else 1)
                        arr[idx] = true
                    }
                    if (!isEnc) aMap[mime]?.let { audioSeen.add(it) }
                }
            }
            states.forEach { (k, arr) ->
                video.put(k, JSONObject().apply {
                    put("hwDec", arr[0]); put("swDec", arr[1]); put("hwEnc", arr[2]); put("swEnc", arr[3])
                })
            }
            audioSeen.sorted().forEach { audio.put(it) }
        } catch (_: Throwable) {}
        return JSONObject().apply { put("video", video); put("audio", audio) }
    }

    private fun readTextTrim(path: String): String? = try {
        val f = java.io.File(path)
        if (!f.exists() || !f.canRead()) null else f.readText().trim()
    } catch (_: Throwable) { null }

    private fun cpuFreqTelemetry(cores: Int): Pair<JSONArray, String> {
        val freqs = JSONArray()
        var readable = 0
        for (i in 0 until cores) {
            val raw = readTextTrim("/sys/devices/system/cpu/cpu$i/cpufreq/scaling_cur_freq")
                ?: readTextTrim("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_cur_freq")
                ?: readTextTrim("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_max_freq")
            val khz = raw?.toLongOrNull()
            if (khz != null && khz > 0L) {
                freqs.put(khz)
                readable++
            } else {
                freqs.put(0L)
            }
        }
        val state = if (readable > 0) "OK" else "SELINUX_RESTRICTED"
        return freqs to state
    }

    private fun memoryStorageTelemetry(): JSONObject {
        val out = JSONObject()
        try {
            val am = host.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            if (am != null) {
                val mi = ActivityManager.MemoryInfo()
                am.getMemoryInfo(mi)
                out.put("ramTotalBytes", mi.totalMem)
                out.put("ramAvailBytes", mi.availMem)
                out.put("lowMemory", mi.lowMemory)
            }
        } catch (_: Throwable) {}
        try {
            val sf = StatFs(Environment.getDataDirectory().path)
            out.put("dataTotalBytes", sf.totalBytes)
            out.put("dataFreeBytes", sf.availableBytes)
        } catch (_: Throwable) {}
        try {
            val memLines = java.io.File("/proc/meminfo").takeIf { it.canRead() }?.readLines() ?: emptyList()
            memLines.forEach { line ->
                val parts = line.split(':', limit = 2)
                if (parts.size == 2) {
                    val key = parts[0].trim()
                    val numKb = parts[1].trim().split(Regex("\\s+")).firstOrNull()?.toLongOrNull()
                    if (numKb != null) {
                        when (key) {
                            "MemAvailable" -> out.put("memAvailableBytes", numKb * 1024L)
                            "SwapTotal" -> out.put("swapTotalBytes", numKb * 1024L)
                            "SwapFree" -> out.put("swapFreeBytes", numKb * 1024L)
                            "Cached" -> out.put("cachedBytes", numKb * 1024L)
                            "Buffers" -> out.put("buffersBytes", numKb * 1024L)
                        }
                    }
                }
            }
        } catch (_: Throwable) {}
        val zramStat = readTextTrim("/sys/block/zram0/mm_stat")
        val zramDisk = readTextTrim("/sys/block/zram0/disksize")?.toLongOrNull()
        if (zramStat != null) {
            val cols = zramStat.split(Regex("\\s+")).mapNotNull { it.toLongOrNull() }
            if (cols.size >= 3) {
                out.put("zramOrigBytes", cols[0])
                out.put("zramCompBytes", cols[1])
                out.put("zramUsedBytes", cols[2])
            }
            if (zramDisk != null && zramDisk > 0L) out.put("zramTotalBytes", zramDisk)
            out.put("zramState", "OK")
        } else if (zramDisk != null && zramDisk > 0L) {
            out.put("zramTotalBytes", zramDisk)
            out.put("zramState", "PARTIAL")
        } else if (out.has("swapTotalBytes")) {
            out.put("zramState", "MEMINFO_SWAP_ONLY")
        } else {
            out.put("zramState", "SELINUX_RESTRICTED")
        }
        try {
            val extDirs = host.getExternalFilesDirs(null)
            val sd = extDirs.drop(1).firstOrNull {
                it != null && Environment.getExternalStorageState(it) == Environment.MEDIA_MOUNTED
            }
            if (sd != null) {
                val sfSd = StatFs(sd.path)
                out.put("sdCard", JSONObject().apply {
                    put("totalBytes", sfSd.totalBytes)
                    put("freeBytes", sfSd.availableBytes)
                    put("path", sd.absolutePath)
                })
            }
        } catch (_: Throwable) {}
        return out
    }

    fun caps(): String = try {
        val pm = host.packageManager
        val feats = JSONObject()
        listOf(
            "bluetooth" to PackageManager.FEATURE_BLUETOOTH,
            "ble" to PackageManager.FEATURE_BLUETOOTH_LE,
            "nfc" to PackageManager.FEATURE_NFC,
            "usbHost" to PackageManager.FEATURE_USB_HOST,
            "wifi" to PackageManager.FEATURE_WIFI,
            "wifiDirect" to PackageManager.FEATURE_WIFI_DIRECT,
            "wifiAware" to PackageManager.FEATURE_WIFI_AWARE,
            "camera" to PackageManager.FEATURE_CAMERA_ANY,
            "gps" to PackageManager.FEATURE_LOCATION_GPS,
            "fingerprint" to PackageManager.FEATURE_FINGERPRINT,
            "ir" to PackageManager.FEATURE_CONSUMER_IR
        ).forEach { (k, f) -> feats.put(k, pm.hasSystemFeature(f)) }
        val sm = host.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val wm = host.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val nfcA = NfcAdapter.getDefaultAdapter(host)
        val disp = try { displayTelemetry() } catch (_: Throwable) { JSONObject() }
        val aud = try { audioTelemetry() } catch (_: Throwable) { JSONObject() }
        val codecs = try { codecTelemetry() } catch (_: Throwable) { JSONObject() }
        val memStore = try { memoryStorageTelemetry() } catch (_: Throwable) { JSONObject() }
        val cores = Runtime.getRuntime().availableProcessors()
        val (cpuFreqs, cpuFreqState) = cpuFreqTelemetry(cores)
        val soc = if (Build.VERSION.SDK_INT >= 31) (Build.SOC_MODEL ?: "") else ""
        JSONObject().apply {
            put("bridge", VERSION)
            put("sdk", Build.VERSION.SDK_INT)
            put("abi", Build.SUPPORTED_ABIS.firstOrNull() ?: "")
            put("hardware", Build.HARDWARE ?: "")
            put("board", Build.BOARD ?: "")
            put("socModel", soc)
            put("cores", cores)
            put("cpuFreqsKhz", cpuFreqs)
            put("cpuFreqState", cpuFreqState)
            put("features", feats)
            put("display", disp)
            put("audio", aud)
            put("codecs", codecs)
            put("memory", memStore)
            put("bluetoothEnabled", adapter()?.isEnabled ?: false)
            put("wifiEnabled", wm.isWifiEnabled)
            put("nfcPresent", nfcA != null)
            put("nfcEnabled", nfcA?.isEnabled ?: false)
            put("sensorCount", sm.getSensorList(Sensor.TYPE_ALL).size)
            put("btScanPermission", btScanPerm().removePrefix("android.permission."))
            put("btScanGranted", granted(btScanPerm()))
        }.toString()
    } catch (e: Throwable) { err(e) }

    /* ------------------------------------------------------------------ bluetooth */

    @SuppressLint("MissingPermission")
    fun btScan(seconds: Int): String {
        return try {
            val a = adapter() ?: return "ERROR: this device has no Bluetooth adapter"
            if (!a.isEnabled) return "ERROR: Bluetooth is off (hw open bluetooth)"
            if (!granted(btScanPerm())) return "ERROR: permission not granted: " + btScanPerm()
            val scanner = a.bluetoothLeScanner ?: return "ERROR: Bluetooth LE scanner unavailable"
            if (DryRun.hit("hwBtScan", "seconds=${clampS(seconds, 5)}")) {
                return JSONObject().put("count", 0).put("devices", JSONArray()).put("dryRun", true).toString()
            }
            val found = ConcurrentHashMap<String, JSONObject>()
            var failed = 0
            val cb = object : ScanCallback() {
                override fun onScanResult(callbackType: Int, r: ScanResult) {
                    val addr = r.device.address ?: return
                    val prev = found[addr]
                    if (prev == null || r.rssi > prev.optInt("rssi", -999)) {
                        val o = JSONObject()
                        o.put("addr", addr)
                        o.put("rssi", r.rssi)
                        val rec = r.scanRecord
                        o.put("name", rec?.deviceName ?: JSONObject.NULL)
                        o.put("connectable", if (Build.VERSION.SDK_INT >= 26) r.isConnectable else JSONObject.NULL)
                        o.put("uuids", JSONArray((rec?.serviceUuids ?: emptyList()).map { it.toString() }))
                        found[addr] = o
                    }
                }
                override fun onScanFailed(errorCode: Int) { failed = errorCode }
            }
            scanner.startScan(cb)
            Thread.sleep(clampS(seconds, 5) * 1000L)
            scanner.stopScan(cb)
            if (failed != 0 && found.isEmpty()) return "ERROR: BLE scan failed (code $failed)"
            val arr = JSONArray()
            found.values.sortedByDescending { it.optInt("rssi", -999) }.forEach { arr.put(it) }
            JSONObject().put("count", arr.length()).put("devices", arr).toString()
        } catch (e: Throwable) { err(e) }
    }

    @SuppressLint("MissingPermission")
    fun btBonded(): String {
        return try {
            val a = adapter() ?: return "ERROR: this device has no Bluetooth adapter"
            if (!granted(btConnectPerm())) return "ERROR: permission not granted: " + btConnectPerm()
            val arr = JSONArray()
            for (d in a.bondedDevices) {
                arr.put(JSONObject().put("addr", d.address).put("name", d.name ?: JSONObject.NULL).put("type", d.type))
            }
            JSONObject().put("count", arr.length()).put("devices", arr).toString()
        } catch (e: Throwable) { err(e) }
    }

    /* ------------------------------------------------------------------ local network */

    fun lanInfo(): String = try {
        val ips = JSONArray()
        val ifs = NetworkInterface.getNetworkInterfaces()
        while (ifs != null && ifs.hasMoreElements()) {
            val ni = ifs.nextElement()
            if (!ni.isUp || ni.isLoopback) continue
            val addrs = ni.inetAddresses
            while (addrs.hasMoreElements()) {
                val ad = addrs.nextElement()
                val h = ad.hostAddress ?: continue
                ips.put(JSONObject().put("iface", ni.name).put("ip", h.substringBefore('%')).put("v6", h.contains(':')))
            }
        }
        val wm = host.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val o = JSONObject().put("addresses", ips).put("wifiEnabled", wm.isWifiEnabled)
        @Suppress("DEPRECATION")
        val ci = wm.connectionInfo
        if (ci != null) { o.put("rssi", ci.rssi); o.put("linkMbps", ci.linkSpeed) }
        o.toString()
    } catch (e: Throwable) { err(e) }

    fun lanDiscover(type: String?, seconds: Int): String {
        return try {
            var t = (type ?: "").trim()
            if (t.isEmpty()) t = "_http._tcp."
            if (!t.endsWith(".")) t += "."
            val nsd = host.getSystemService(Context.NSD_SERVICE) as NsdManager
            if (DryRun.hit("hwLanDiscover", "type=$t seconds=${clampS(seconds, 4)}")) {
                return JSONObject().put("type", t).put("count", 0).put("services", JSONArray()).put("dryRun", true).toString()
            }
            val found = java.util.Collections.synchronizedList(ArrayList<NsdServiceInfo>())
            var failed = 0
            val dl = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(serviceType: String) {}
                override fun onServiceFound(s: NsdServiceInfo) { found.add(s) }
                override fun onServiceLost(s: NsdServiceInfo) {}
                override fun onDiscoveryStopped(serviceType: String) {}
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) { failed = errorCode }
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            }
            nsd.discoverServices(t, NsdManager.PROTOCOL_DNS_SD, dl)
            Thread.sleep(clampS(seconds, 4) * 1000L)
            try { nsd.stopServiceDiscovery(dl) } catch (_: Throwable) {}
            if (failed != 0 && found.isEmpty()) return "ERROR: service discovery failed (code $failed)"
            val arr = JSONArray()
            val snapshot = ArrayList(found)
            for (s in snapshot.take(12)) {
                val row = JSONObject().put("name", s.serviceName).put("type", s.serviceType)
                val got = CountDownLatch(1)
                try {
                    nsd.resolveService(s, object : NsdManager.ResolveListener {
                        override fun onResolveFailed(si: NsdServiceInfo, errorCode: Int) { got.countDown() }
                        override fun onServiceResolved(si: NsdServiceInfo) {
                            row.put("host", si.host?.hostAddress ?: JSONObject.NULL)
                            row.put("port", si.port)
                            got.countDown()
                        }
                    })
                    got.await(2, TimeUnit.SECONDS)
                } catch (_: Throwable) { }
                arr.put(row)
            }
            JSONObject().put("type", t).put("count", snapshot.size).put("services", arr).toString()
        } catch (e: Throwable) { err(e) }
    }

    /* ------------------------------------------------------------------ sensors, nfc, usb */

    fun sensors(): String = try {
        val sm = host.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val arr = JSONArray()
        for (s in sm.getSensorList(Sensor.TYPE_ALL)) {
            arr.put(JSONObject().put("name", s.name).put("type", s.type).put("typeName", s.stringType ?: "")
                .put("vendor", s.vendor).put("maxRange", s.maximumRange.toDouble()).put("powerMa", s.power.toDouble()))
        }
        JSONObject().put("count", arr.length()).put("sensors", arr).toString()
    } catch (e: Throwable) { err(e) }

    private fun sensorType(which: String): Int? {
        val w = which.trim().lowercase()
        w.toIntOrNull()?.let { return it }
        return when (w) {
            "accel", "accelerometer" -> Sensor.TYPE_ACCELEROMETER
            "gyro", "gyroscope" -> Sensor.TYPE_GYROSCOPE
            "mag", "magnetometer", "magnetic" -> Sensor.TYPE_MAGNETIC_FIELD
            "light", "lux" -> Sensor.TYPE_LIGHT
            "prox", "proximity" -> Sensor.TYPE_PROXIMITY
            "pressure", "baro", "barometer" -> Sensor.TYPE_PRESSURE
            "gravity" -> Sensor.TYPE_GRAVITY
            "linear", "linearaccel" -> Sensor.TYPE_LINEAR_ACCELERATION
            "rotation" -> Sensor.TYPE_ROTATION_VECTOR
            "humidity" -> Sensor.TYPE_RELATIVE_HUMIDITY
            "temperature", "temp" -> Sensor.TYPE_AMBIENT_TEMPERATURE
            "steps", "stepcounter" -> Sensor.TYPE_STEP_COUNTER
            "heart", "heartrate" -> Sensor.TYPE_HEART_RATE
            else -> null
        }
    }

    fun sensorRead(which: String?, ms: Int): String {
        return try {
            val type = sensorType(which ?: "") ?: return "ERROR: unknown sensor '" + (which ?: "") + "' (try: hw sensors)"
            val sm = host.getSystemService(Context.SENSOR_SERVICE) as SensorManager
            val s = sm.getDefaultSensor(type) ?: return "ERROR: this device has no sensor of that type"
            if (type == Sensor.TYPE_HEART_RATE && !granted("android.permission.BODY_SENSORS")) return "ERROR: permission not granted: android.permission.BODY_SENSORS"
            if (type == Sensor.TYPE_STEP_COUNTER && Build.VERSION.SDK_INT >= 29 && !granted("android.permission.ACTIVITY_RECOGNITION")) return "ERROR: permission not granted: android.permission.ACTIVITY_RECOGNITION"
            val got = AtomicReference<FloatArray?>(null)
            val acc = AtomicReference(0)
            val latch = CountDownLatch(1)
            val l = object : SensorEventListener {
                override fun onSensorChanged(e: SensorEvent) {
                    if (got.compareAndSet(null, e.values.clone())) { acc.set(e.accuracy); latch.countDown() }
                }
                override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
            }
            val waitMs = if (ms < 200) 200L else if (ms > 10000) 10000L else ms.toLong()
            if (!sm.registerListener(l, s, SensorManager.SENSOR_DELAY_NORMAL, Handler(Looper.getMainLooper()))) {
                return "ERROR: could not register the sensor listener"
            }
            latch.await(waitMs, TimeUnit.MILLISECONDS)
            sm.unregisterListener(l)
            val v = got.get() ?: return "ERROR: the sensor produced no reading in " + waitMs + " ms"
            val arr = JSONArray()
            for (x in v) arr.put(x.toDouble())
            JSONObject().put("sensor", s.name).put("type", s.type).put("values", arr).put("accuracy", acc.get()).toString()
        } catch (e: Throwable) { err(e) }
    }

    fun nfc(): String = try {
        val a = NfcAdapter.getDefaultAdapter(host)
        JSONObject().put("present", a != null).put("enabled", a?.isEnabled ?: false)
            .put("note", "state only: reading tags is not implemented").toString()
    } catch (e: Throwable) { err(e) }

    fun usb(): String = try {
        val um = host.getSystemService(Context.USB_SERVICE) as UsbManager
        val arr = JSONArray()
        for (d in um.deviceList.values) {
            val o = JSONObject().put("path", d.deviceName).put("vendorId", d.vendorId).put("productId", d.productId)
                .put("class", d.deviceClass).put("permission", um.hasPermission(d))
            try { o.put("product", d.productName ?: JSONObject.NULL) } catch (e: Throwable) { o.put("product", JSONObject.NULL) }
            arr.put(o)
        }
        JSONObject().put("count", arr.length()).put("devices", arr).toString()
    } catch (e: Throwable) { err(e) }

    /* ------------------------------------------------------------------ system pages */

    private fun pkgUri(): Uri = Uri.parse("package:" + host.packageName)

    fun open(what: String?): String {
        return try {
            val w = (what ?: "").trim().lowercase()
            val i: Intent = when (w) {
                "cast" -> Intent(Settings.ACTION_CAST_SETTINGS)
                "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
                "wifi" -> Intent(Settings.ACTION_WIFI_SETTINGS)
                "nfc" -> Intent(Settings.ACTION_NFC_SETTINGS)
                "app" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri())
                "unused" -> if (Build.VERSION.SDK_INT >= 30) Intent(Intent.ACTION_AUTO_REVOKE_PERMISSIONS, pkgUri()) else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri())
                "allfiles" -> if (Build.VERSION.SDK_INT >= 30) Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, pkgUri()) else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri())
                "install" -> Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, pkgUri())
                "battery" -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkgUri())
                "overlay" -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri())
                "writesettings" -> Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, pkgUri())
                "alarms" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkgUri()) else return "ERROR: not applicable below Android 12"
                "dnd" -> Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                "panel:internet" -> if (Build.VERSION.SDK_INT >= 29) Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY) else return "ERROR: panels need Android 10"
                "panel:volume" -> if (Build.VERSION.SDK_INT >= 29) Intent(Settings.Panel.ACTION_VOLUME) else return "ERROR: panels need Android 10"
                "panel:nfc" -> if (Build.VERSION.SDK_INT >= 29) Intent(Settings.Panel.ACTION_NFC) else return "ERROR: panels need Android 10"
                "panel:wifi" -> if (Build.VERSION.SDK_INT >= 29) Intent(Settings.Panel.ACTION_WIFI) else return "ERROR: panels need Android 10"
                else -> return "ERROR: unknown page '" + w + "' (cast bluetooth wifi nfc app unused allfiles install battery overlay writesettings alarms dnd panel:internet panel:volume panel:nfc panel:wifi)"
            }
            launch(i)
        } catch (e: Throwable) { err(e) }
    }

    /* ------------------------------------------------------------------ permissions */

    private fun requestedPerms(): List<String> {
        val pi = host.packageManager.getPackageInfo(host.packageName, PackageManager.GET_PERMISSIONS)
        return pi.requestedPermissions?.toList() ?: emptyList()
    }

    private fun isDangerous(p: String): Boolean = try {
        val info = host.packageManager.getPermissionInfo(p, 0)
        (info.protectionLevel and PermissionInfo.PROTECTION_MASK_BASE) == PermissionInfo.PROTECTION_DANGEROUS
    } catch (e: Throwable) { false }

    fun permCensus(): String = try {
        val arr = JSONArray()
        var danger = 0
        var dangerGranted = 0
        for (p in requestedPerms()) {
            val d = isDangerous(p)
            val g = granted(p)
            if (d) { danger++; if (g) dangerGranted++ }
            arr.put(JSONObject().put("name", p.removePrefix("android.permission.")).put("dangerous", d).put("granted", g))
        }
        val special = JSONObject()
        if (Build.VERSION.SDK_INT >= 30) special.put("allfiles", Environment.isExternalStorageManager())
        special.put("install", if (Build.VERSION.SDK_INT >= 26) host.packageManager.canRequestPackageInstalls() else true)
        special.put("battery", (host.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(host.packageName))
        special.put("overlay", Settings.canDrawOverlays(host))
        special.put("writesettings", Settings.System.canWrite(host))
        if (Build.VERSION.SDK_INT >= 31) special.put("alarms", (host.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms())
        special.put("notifications", (host.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled())
        JSONObject().put("dangerousTotal", danger).put("dangerousGranted", dangerGranted)
            .put("permissions", arr).put("special", special).toString()
    } catch (e: Throwable) { err(e) }

    /**
     * mode "all": ask for every dangerous permission the manifest declares that is not yet granted, except
     * background location (Android refuses to ask for it together with foreground location).
     * mode "background": ask for background location only, once foreground location is granted.
     * Android shows its own dialogs; a permission denied twice cannot be asked again, use `hw open app`.
     */
    fun permRequest(mode: String?): String {
        return try {
            val m = (mode ?: "all").trim().lowercase()
            val bg = "android.permission.ACCESS_BACKGROUND_LOCATION"
            val todo: List<String> = if (m == "background") {
                if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) return "ERROR: grant location first (hw perms grant), then background"
                requestedPerms().filter { it == bg && !granted(it) }
            } else {
                requestedPerms().filter { it != bg && isDangerous(it) && !granted(it) }
            }
            if (todo.isEmpty()) {
                // Probe independence (FM-14): live and dry-run execute the exact same control flow.
                // DryRun.hit records the noop interception site when probed and is a no-op live.
                DryRun.hit("hwPermRequest", "mode=$m count=0 noop=nothing-left")
                JSONObject().put("requested", JSONArray()).put("note", "nothing left to ask for in this group").toString()
            } else {
                DryRun.ui(host, "hwPermRequest", "mode=$m count=${todo.size}") { host.requestPermissions(todo.toTypedArray(), REQ_PERMS) }
                JSONObject().put("requested", JSONArray(todo.map { it.removePrefix("android.permission.") }))
                    .put("note", "Android is showing its permission dialogs now; run `perms` again afterwards").toString()
            }
        } catch (e: Throwable) { err(e) }
    }
}
