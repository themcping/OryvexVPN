package com.muvixo.oryvexvpn

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import java.util.concurrent.TimeUnit

data class OryDriveConfig(
    val configText: String = "",
    val routeMode: String = "auto",
    val googleIp: String = "",
    val frontSni: String = "",
    val sniRotation: Boolean = false,
    val utlsProfile: String = "chrome",
    val tlsFragment: Boolean = false,
    val fragmentBytes: Int = 40,
    val fragmentDelayMs: Int = 15,
    val autoScanEdgeIp: Boolean = true,
    val pollProfile: String = "balanced",
    val burstPollMs: Int = 90,
    val pollMs: Int = 250,
    val transport: String = "muxv5",
    val timeoutSeconds: Int = 240,
) {
    val configured: Boolean get() = configText.trim().isNotEmpty()

    fun toJson(): JSONObject = JSONObject()
        .put("configText", configText)
        .put("routeMode", routeMode)
        .put("googleIp", googleIp)
        .put("frontSni", frontSni)
        .put("sniRotation", sniRotation)
        .put("utlsProfile", utlsProfile)
        .put("tlsFragment", tlsFragment)
        .put("fragmentBytes", fragmentBytes)
        .put("fragmentDelayMs", fragmentDelayMs)
        .put("autoScanEdgeIp", autoScanEdgeIp)
        .put("pollProfile", pollProfile)
        .put("burstPollMs", burstPollMs)
        .put("pollMs", pollMs)
        .put("transport", transport)
        .put("timeoutSeconds", timeoutSeconds)

    companion object {
        fun fromJson(o: JSONObject?): OryDriveConfig {
            if (o == null) return OryDriveConfig()
            return OryDriveConfig(
                configText = o.optString("configText", ""),
                routeMode = o.optString("routeMode", "auto").ifBlank { "auto" },
                googleIp = o.optString("googleIp", ""),
                frontSni = o.optString("frontSni", ""),
                sniRotation = o.optBoolean("sniRotation", false),
                utlsProfile = o.optString("utlsProfile", "chrome").ifBlank { "chrome" },
                tlsFragment = o.optBoolean("tlsFragment", false),
                fragmentBytes = o.optInt("fragmentBytes", 40).coerceIn(8, 256),
                fragmentDelayMs = o.optInt("fragmentDelayMs", 15).coerceIn(0, 200),
                autoScanEdgeIp = o.optBoolean("autoScanEdgeIp", true),
                pollProfile = o.optString("pollProfile", "balanced").ifBlank { "balanced" },
                burstPollMs = o.optInt("burstPollMs", 90).coerceIn(20, 2000),
                pollMs = o.optInt("pollMs", 250).coerceIn(50, 5000),
                transport = o.optString("transport", "muxv5").ifBlank { "muxv5" },
                timeoutSeconds = o.optInt("timeoutSeconds", 240).coerceIn(15, 600),
            )
        }
    }
}

data class NimbexConfig(
    val secret: String = "",
    val endpoints: List<String> = emptyList(),
    val timeoutSec: Int = 35,
    val mitmHttps: Boolean = false,
    val autoMode: Boolean = true,
    val edgeIp: String = "",
    val sni: String = "",
    val tlsFragment: Boolean = false,
    val fragmentBytes: Int = 32,
    val fragmentDelayMs: Int = 10,
    val maxBodyMb: Int = 20,
    val bypassDirect: Boolean = true,
) {
    val configured: Boolean get() = secret.trim().length >= 8 && endpoints.any { it.trim().startsWith("https://") }

    fun toJson(): JSONObject = JSONObject()
        .put("secret", secret)
        .put("endpoints", JSONArray(endpoints))
        .put("timeoutSec", timeoutSec)
        .put("mitmHttps", mitmHttps)
        .put("autoMode", autoMode)
        .put("edgeIp", edgeIp)
        .put("sni", sni)
        .put("tlsFragment", tlsFragment)
        .put("fragmentBytes", fragmentBytes)
        .put("fragmentDelayMs", fragmentDelayMs)
        .put("maxBodyMb", maxBodyMb)
        .put("bypassDirect", bypassDirect)

    companion object {
        fun fromJson(o: JSONObject?): NimbexConfig {
            if (o == null) return NimbexConfig()
            val arr = o.optJSONArray("endpoints")
            val eps = buildList {
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val u = arr.optString(i, "").trim()
                        if (u.isNotEmpty()) add(u)
                    }
                }
            }
            return NimbexConfig(
                secret = o.optString("secret", ""),
                endpoints = eps,
                timeoutSec = o.optInt("timeoutSec", 35).coerceIn(5, 180),
                mitmHttps = o.optBoolean("mitmHttps", false),
                autoMode = o.optBoolean("autoMode", true),
                edgeIp = o.optString("edgeIp", ""),
                sni = o.optString("sni", ""),
                tlsFragment = o.optBoolean("tlsFragment", false),
                fragmentBytes = o.optInt("fragmentBytes", 32).coerceIn(8, 256),
                fragmentDelayMs = o.optInt("fragmentDelayMs", 10).coerceIn(0, 200),
                maxBodyMb = o.optInt("maxBodyMb", 20).coerceIn(1, 100),
                bypassDirect = o.optBoolean("bypassDirect", true),
            )
        }
    }
}

object OwnTunnels {
    private const val NS = "own_tunnels"
    private const val KEY_ORYDRIVE = "orydrive"
    private const val KEY_NIMBEX = "nimbex"

    fun loadOryDrive(context: Context): OryDriveConfig {
        val raw = OryvexDatabase.get(context).getString(NS, KEY_ORYDRIVE, null) ?: return OryDriveConfig()
        return runCatching { OryDriveConfig.fromJson(JSONObject(raw)) }.getOrDefault(OryDriveConfig())
    }

    fun saveOryDrive(context: Context, cfg: OryDriveConfig) {
        OryvexDatabase.get(context).putString(NS, KEY_ORYDRIVE, cfg.toJson().toString())
    }

    fun clearOryDrive(context: Context) {
        OryvexDatabase.get(context).remove(NS, KEY_ORYDRIVE)
    }

    fun loadNimbex(context: Context): NimbexConfig {
        val raw = OryvexDatabase.get(context).getString(NS, KEY_NIMBEX, null) ?: return NimbexConfig()
        return runCatching { NimbexConfig.fromJson(JSONObject(raw)) }.getOrDefault(NimbexConfig())
    }

    fun saveNimbex(context: Context, cfg: NimbexConfig) {
        OryvexDatabase.get(context).putString(NS, KEY_NIMBEX, cfg.toJson().toString())
    }

    fun clearNimbex(context: Context) {
        OryvexDatabase.get(context).remove(NS, KEY_NIMBEX)
    }

    fun generateNimbexSecret(): String {
        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun readNimbexCodeGs(context: Context): String = runCatching {
        context.assets.open("nimbex/Code.gs").bufferedReader().use { it.readText() }
    }.getOrDefault("")

    fun scanOryDriveEdgeIp(context: Context, sni: String = "www.google.com", utlsProfile: String = "chrome", tlsFragment: Boolean = false): String {
        val exe = File(context.applicationInfo.nativeLibraryDir, "liborydrive.so")
        if (!exe.exists()) throw IOException("OryDrive core binary is missing in this build")
        val args = mutableListOf(
            exe.absolutePath,
            "scan",
            "--sni", sni.ifBlank { "www.google.com" },
            "--utls-profile", utlsProfile.ifBlank { "chrome" },
        )
        if (tlsFragment) args += "--fragment"
        val proc = ProcessBuilder(args).redirectErrorStream(true).start()
        val out = StringBuilder()
        val reader = Thread {
            runCatching {
                proc.inputStream.bufferedReader().forEachLine { line ->
                    if (out.length < 16_384) out.appendLine(line)
                }
            }
        }.apply { start() }
        val finished = proc.waitFor(35, TimeUnit.SECONDS)
        if (!finished) proc.destroyForcibly()
        reader.join(1000)
        val text = out.toString()
        val ipRegex = Regex("""\b(?:\d{1,3}\.){3}\d{1,3}\b""")
        val found = ipRegex.findAll(text).map { it.value }.firstOrNull { !it.startsWith("127.") && !it.startsWith("0.") }
        return found ?: throw IOException("No working Google Edge IP found")
    }

    fun openOryDrive(context: Context, through: Int?, note: (String) -> Unit, cancelled: () -> Boolean): Opened {
        val cfg = loadOryDrive(context)
        if (!cfg.configured) throw IOException("OryDrive is not configured yet. Open Settings → OryDrive & Nimbex to paste your client.oryvexdt profile.")
        val exe = File(context.applicationInfo.nativeLibraryDir, "liborydrive.so")
        if (!exe.exists()) throw IOException("OryDrive core binary is missing in this build")

        val dir = File(context.filesDir, "ownways/orydrive").apply { mkdirs() }
        val cfgFile = File(dir, "client.oryvexdt")
        cfgFile.writeText(cfg.configText.trim())

        val port = Programs.freePort()
        val args = mutableListOf(
            exe.absolutePath,
            "serve-client",
            "--config", cfgFile.absolutePath,
            "--listen", "127.0.0.1:$port",
            "--route-mode", cfg.routeMode.ifBlank { "auto" },
            "--utls-profile", cfg.utlsProfile.ifBlank { "chrome" },
            "--transport", cfg.transport.ifBlank { "muxv5" },
            "--timeout-seconds", cfg.timeoutSeconds.coerceIn(15, 600).toString(),
        )
        if (cfg.googleIp.isNotBlank()) {
            args += listOf("--google-ip", cfg.googleIp.trim())
        }
        if (cfg.frontSni.isNotBlank()) {
            args += listOf("--front-sni", cfg.frontSni.trim())
        }
        if (cfg.sniRotation) args += "--sni-rotation"
        if (cfg.tlsFragment) {
            args += listOf(
                "--tls-fragment",
                "--fragment-bytes", cfg.fragmentBytes.coerceIn(8, 256).toString(),
                "--fragment-delay-ms", cfg.fragmentDelayMs.coerceIn(0, 200).toString(),
            )
        }
        if (cfg.autoScanEdgeIp) args += "--auto-scan-edge-ip"
        when (cfg.pollProfile) {
            "fast" -> args += listOf("--burst-poll", "--burst-poll-ms", cfg.burstPollMs.coerceIn(20, 1000).toString())
            "eco" -> args += listOf("--no-burst-poll", "--poll-ms", cfg.pollMs.coerceIn(100, 5000).toString())
            else -> args += listOf("--burst-poll", "--burst-poll-ms", cfg.burstPollMs.coerceIn(40, 2000).toString(), "--poll-ms", cfg.pollMs.coerceIn(80, 5000).toString())
        }
        if (through != null) {
            args += listOf("--upstream-proxy", "socks5h://127.0.0.1:$through")
        }

        note("[orydrive] starting OryDrive on 127.0.0.1:$port (mode=${cfg.routeMode}, transport=${cfg.transport})")
        val pb = ProcessBuilder(args).directory(dir).redirectErrorStream(true)
        val proc = pb.start()
        Thread {
            runCatching {
                proc.inputStream.bufferedReader().forEachLine { line ->
                    if (line.isNotBlank()) note("[orydrive] ${line.take(280)}")
                }
            }
        }.start()

        waitForPort(port, proc, 15_000L, cancelled, "OryDrive")
        return Opened(port, process = proc) {
            runCatching { proc.destroy() }
        }
    }

    fun openNimbex(context: Context, through: Int?, note: (String) -> Unit, cancelled: () -> Boolean): Opened {
        val cfg = loadNimbex(context)
        if (!cfg.configured) throw IOException("Nimbex is not configured yet. Open Settings → OryDrive & Nimbex to set your secret and Google Apps Script URL.")
        val exe = File(context.applicationInfo.nativeLibraryDir, "libnimbex.so")
        if (!exe.exists()) throw IOException("Nimbex core binary is missing in this build")

        val dir = File(context.filesDir, "ownways/nimbex").apply { mkdirs() }
        val caDir = File(dir, "ca").apply { mkdirs() }
        val socksPort = Programs.freePort()
        var httpPort = Programs.freePort()
        if (httpPort == socksPort) httpPort = Programs.freePort()

        val json = JSONObject()
            .put("listen", "127.0.0.1:$httpPort")
            .put("socks_listen", "127.0.0.1:$socksPort")
            .put("secret", cfg.secret.trim())
            .put("endpoints", JSONArray(cfg.endpoints.map { it.trim() }.filter { it.isNotEmpty() }))
            .put("timeout_sec", cfg.timeoutSec.coerceIn(5, 180))
            .put("mitm_https", cfg.mitmHttps)
            .put("ca_dir", caDir.absolutePath)
            .put("auto_mode", cfg.autoMode)
            .put("edge_ip", cfg.edgeIp.trim())
            .put("sni", cfg.sni.trim())
            .put("tls_fragment", cfg.tlsFragment)
            .put("fragment_bytes", cfg.fragmentBytes.coerceIn(8, 256))
            .put("fragment_delay_ms", cfg.fragmentDelayMs.coerceIn(0, 200))
            .put("max_body_mb", cfg.maxBodyMb.coerceIn(1, 100))
            .put("bypass_direct", cfg.bypassDirect)
        val cfgFile = File(dir, "nimbex.json")
        cfgFile.writeText(json.toString(2))

        val args = mutableListOf(
            exe.absolutePath,
            "up",
            "-c", cfgFile.absolutePath,
            "--socks", "127.0.0.1:$socksPort",
            "--listen", "127.0.0.1:$httpPort",
            "--no-tui",
            "--skip-ping",
        )
        if (cfg.edgeIp.isNotBlank()) args += listOf("--edge-ip", cfg.edgeIp.trim())
        if (cfg.sni.isNotBlank()) args += listOf("--sni", cfg.sni.trim())
        if (cfg.tlsFragment) args += "--tls-fragment"
        if (!cfg.autoMode) args += "--no-auto"
        if (!cfg.mitmHttps) args += "--no-mitm"

        note("[nimbex] starting Nimbex on SOCKS 127.0.0.1:$socksPort (${cfg.endpoints.size} endpoint(s))")
        val pb = ProcessBuilder(args).directory(dir).redirectErrorStream(true)
        if (through != null) {
            pb.environment()["ALL_PROXY"] = "socks5h://127.0.0.1:$through"
            pb.environment()["HTTPS_PROXY"] = "socks5h://127.0.0.1:$through"
        }
        val proc = pb.start()
        Thread {
            runCatching {
                proc.inputStream.bufferedReader().forEachLine { line ->
                    if (line.isNotBlank()) note("[nimbex] ${line.take(280)}")
                }
            }
        }.start()

        waitForPort(socksPort, proc, 15_000L, cancelled, "Nimbex")
        return Opened(socksPort, process = proc) {
            runCatching { proc.destroy() }
        }
    }

    private fun waitForPort(port: Int, proc: Process, timeoutMs: Long, cancelled: () -> Boolean, name: String) {
        val deadline = System.nanoTime() + timeoutMs * 1_000_000L
        while (System.nanoTime() < deadline) {
            if (cancelled()) {
                runCatching { proc.destroy() }
                throw IOException("cancelled")
            }
            val code = Programs.exitCode(proc)
            if (code != null) {
                throw IOException("$name exited early (code $code)")
            }
            val ok = runCatching {
                Socket().use { s ->
                    s.connect(InetSocketAddress("127.0.0.1", port), 250)
                    true
                }
            }.getOrDefault(false)
            if (ok) return
            Thread.sleep(150)
        }
        runCatching { proc.destroy() }
        throw IOException("$name did not open its local SOCKS port in time")
    }
}
