package com.muvixo.oryvexvpn

import android.content.Context
import android.util.Base64
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * Real Discord Rich Presence (RPC) manager for Android.
 * Connects to Discord Gateway v10 (wss://gateway.discord.gg/?v=10&encoding=json) using an embedded
 * RFC 6455 WebSocket client (zero external dependencies), routing through the active local VPN
 * SOCKS5 proxy when available so it works even on networks where Discord is filtered.
 *
 * Supports explicit Disconnect, Reconnect / Restart, Auto-Reconnect with exponential backoff,
 * clean presence clearing on disconnect/disable/shutdown, rapid-click rate-limit protection,
 * and zero-crash graceful degradation on network or token errors.
 */
object DiscordRpcManager {
    private const val TAG = "OryvexDiscordRPC"
    private const val PREF = "oryvex_advanced_prefs"
    private const val DEFAULT_APP_ID = "1583062078174789664"
    private const val DEFAULT_LARGE_IMAGE = "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Windows/resources/icon.png"
    private const val ACTION_COOLDOWN_MS = 1_200L

    data class Config(
        val enabled: Boolean = false,
        val token: String = "",
        val clientId: String = DEFAULT_APP_ID,
        val showServer: Boolean = true,
        val showCountry: Boolean = true,
        val showProtocol: Boolean = true,
        val showTimer: Boolean = true,
        val showWhenDisconnected: Boolean = false,
        val autoReconnect: Boolean = true,
    )

    data class PresenceSnapshot(
        val state: String, // "connected" | "connecting" | "disconnected"
        val serverName: String = "",
        val countryCode: String? = null,
        val protocol: String = "",
        val mode: String = "",
        val startedAtMs: Long = 0L,
        val localProxyPort: Int? = null,
    )

    sealed interface RpcStatus {
        data object Disabled : RpcStatus
        data object Disconnected : RpcStatus
        data object NotConfigured : RpcStatus
        data object Connecting : RpcStatus
        data object Reconnecting : RpcStatus
        data class Connected(val username: String) : RpcStatus
        data class Error(val message: String, val code: String = "connection_failed") : RpcStatus
    }

    var liveStatus by mutableStateOf<RpcStatus>(RpcStatus.Disabled)
        private set

    var lastSyncedAtMs by mutableLongStateOf(0L)
        private set

    var actionBusy by mutableStateOf(false)
        private set

    private val running = AtomicBoolean(false)
    private val manuallyDisconnected = AtomicBoolean(false)
    private val sessionGen = AtomicInteger(0)
    private val seq = AtomicInteger(-1)
    private val socketRef = AtomicReference<SSLSocket?>(null)
    private val outLock = Any()
    private val lastSnapshot = AtomicReference(PresenceSnapshot("disconnected"))
    private val worker = Executors.newSingleThreadExecutor { r ->
        Thread(r, "oryvex-discord-rpc").apply { isDaemon = true }
    }
    private val scheduler: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "oryvex-discord-hb").apply { isDaemon = true }
    }
    private var heartbeatTask: ScheduledFuture<*>? = null
    private var reconnectTask: ScheduledFuture<*>? = null
    @Volatile private var appContext: Context? = null
    @Volatile private var retryCount = 0
    @Volatile private var lastActionAtMs = 0L
    @Volatile private var mirrorClientId: String? = null
    @Volatile private var mirrorLargeImage: String = DEFAULT_LARGE_IMAGE
    @Volatile private var mirrorLargeText: String = "OryvexVPN"

    private fun db(ctx: Context): OryvexDatabase {
        val database = OryvexDatabase.get(ctx)
        database.migrateSharedPrefsIfPresent(ctx, PREF, OryvexDatabase.NS_DISCORD)
        return database
    }

    fun loadConfig(ctx: Context): Config {
        val database = db(ctx)
        val ns = OryvexDatabase.NS_DISCORD
        val storedCid = database.getString(ns, "discord_client_id", "")?.trim().orEmpty()
        val cid = when {
            storedCid.matches(Regex("^\\d{17,20}$")) -> storedCid
            !mirrorClientId.isNullOrBlank() -> mirrorClientId!!
            else -> DEFAULT_APP_ID
        }
        return Config(
            enabled = database.getBoolean(ns, "discord_rpc", false),
            token = database.getString(ns, "discord_token", "")?.trim().orEmpty(),
            clientId = cid,
            showServer = database.getBoolean(ns, "discord_show_server", true),
            showCountry = database.getBoolean(ns, "discord_show_country", true),
            showProtocol = database.getBoolean(ns, "discord_show_protocol", true),
            showTimer = database.getBoolean(ns, "discord_show_timer", true),
            showWhenDisconnected = database.getBoolean(ns, "discord_show_idle", false),
            autoReconnect = database.getBoolean(ns, "discord_auto_reconnect", true),
        )
    }

    fun saveConfig(ctx: Context, cfg: Config, applyNow: Boolean = true) {
        val database = db(ctx)
        val ns = OryvexDatabase.NS_DISCORD
        database.putBoolean(ns, "discord_rpc", cfg.enabled)
        database.putString(ns, "discord_token", cfg.token.trim())
        database.putString(ns, "discord_client_id", cfg.clientId.trim())
        database.putBoolean(ns, "discord_show_server", cfg.showServer)
        database.putBoolean(ns, "discord_show_country", cfg.showCountry)
        database.putBoolean(ns, "discord_show_protocol", cfg.showProtocol)
        database.putBoolean(ns, "discord_show_timer", cfg.showTimer)
        database.putBoolean(ns, "discord_show_idle", cfg.showWhenDisconnected)
        database.putBoolean(ns, "discord_auto_reconnect", cfg.autoReconnect)
        appContext = ctx.applicationContext
        if (!applyNow) return
        if (!cfg.enabled) {
            stop()
        } else if (!manuallyDisconnected.get()) {
            if (running.get() && socketRef.get()?.isConnected == true) {
                worker.execute { runCatching { sendPresenceFrame(cfg, lastSnapshot.get()) } }
            } else {
                startIfNeeded(ctx, isReconnect = false)
            }
        }
    }

    fun syncMirrorConfig(ctx: Context) {
        appContext = ctx.applicationContext
        worker.execute {
            runCatching {
                val raw = MirrorClient.fetchText("discord-rpc.json", 8_000)
                val obj = JSONObject(raw)
                val cid = obj.optString("clientId").trim()
                if (cid.matches(Regex("^\\d{17,20}$"))) mirrorClientId = cid
                val img = obj.optString("largeImageKey").trim()
                if (img.startsWith("http")) mirrorLargeImage = img
                val txt = obj.optString("largeImageText").trim()
                if (txt.isNotEmpty()) mirrorLargeText = txt
            }
        }
    }

    /** Called by OryvexVpnService / AppModel whenever connection state, server, or exit country changes. */
    fun updatePresence(ctx: Context, snapshot: PresenceSnapshot) {
        appContext = ctx.applicationContext
        lastSnapshot.set(snapshot)
        val cfg = loadConfig(ctx)
        if (!cfg.enabled) {
            if (running.get()) stop()
            liveStatus = RpcStatus.Disabled
            return
        }
        if (manuallyDisconnected.get()) {
            liveStatus = RpcStatus.Disconnected
            return
        }
        if (cfg.token.isBlank()) {
            liveStatus = RpcStatus.NotConfigured
            return
        }
        if (running.get() && socketRef.get()?.isConnected == true) {
            worker.execute { runCatching { sendPresenceFrame(cfg, snapshot) } }
        } else {
            startIfNeeded(ctx, isReconnect = false)
        }
    }

    /** Explicitly disconnects the active Gateway session and clears Discord presence without disabling the master toggle. */
    fun disconnect(ctx: Context, onDone: (() -> Unit)? = null) {
        appContext = ctx.applicationContext
        val now = System.currentTimeMillis()
        if (actionBusy || now - lastActionAtMs < ACTION_COOLDOWN_MS) {
            onDone?.invoke()
            return
        }
        lastActionAtMs = now
        actionBusy = true
        manuallyDisconnected.set(true)
        worker.execute {
            try {
                stopInternal(nextStatus = if (loadConfig(ctx).enabled) RpcStatus.Disconnected else RpcStatus.Disabled)
            } finally {
                actionBusy = false
                onDone?.invoke()
            }
        }
    }

    /** Cleanly closes any existing WebSocket/timers and opens a brand-new Gateway connection, re-sending current VPN state. */
    fun reconnect(ctx: Context, onDone: ((RpcStatus) -> Unit)? = null) {
        appContext = ctx.applicationContext
        val cfg = loadConfig(ctx)
        if (!cfg.enabled) {
            liveStatus = RpcStatus.Disabled
            onDone?.invoke(RpcStatus.Disabled)
            return
        }
        if (cfg.token.isBlank()) {
            liveStatus = RpcStatus.NotConfigured
            onDone?.invoke(RpcStatus.NotConfigured)
            return
        }
        val now = System.currentTimeMillis()
        if (actionBusy || now - lastActionAtMs < ACTION_COOLDOWN_MS) {
            onDone?.invoke(liveStatus)
            return
        }
        lastActionAtMs = now
        actionBusy = true
        manuallyDisconnected.set(false)
        retryCount = 0
        stopInternal(nextStatus = RpcStatus.Reconnecting)
        startIfNeeded(ctx, isReconnect = true)
        scheduler.schedule({
            actionBusy = false
            onDone?.invoke(liveStatus)
        }, 2_200, TimeUnit.MILLISECONDS)
    }

    fun testConnection(ctx: Context, onResult: (RpcStatus) -> Unit) {
        appContext = ctx.applicationContext
        val cfg = loadConfig(ctx)
        if (!cfg.enabled) {
            liveStatus = RpcStatus.Disabled
            onResult(RpcStatus.Disabled)
            return
        }
        if (cfg.token.isBlank()) {
            liveStatus = RpcStatus.NotConfigured
            onResult(RpcStatus.NotConfigured)
            return
        }
        if (liveStatus is RpcStatus.Connected && socketRef.get()?.isConnected == true) {
            lastSyncedAtMs = System.currentTimeMillis()
            onResult(liveStatus)
            return
        }
        reconnect(ctx, onResult)
    }

    fun restart(ctx: Context) {
        appContext = ctx.applicationContext
        manuallyDisconnected.set(false)
        stopInternal(nextStatus = RpcStatus.Reconnecting)
        startIfNeeded(ctx, isReconnect = true)
    }

    /** Clean shutdown: clears presence on Discord, closes WebSocket, and cancels all background timers. */
    fun stop() {
        manuallyDisconnected.set(false)
        stopInternal(nextStatus = RpcStatus.Disabled)
    }

    private fun stopInternal(nextStatus: RpcStatus) {
        sessionGen.incrementAndGet()
        running.set(false)
        retryCount = 0
        runCatching { heartbeatTask?.cancel(true) }
        heartbeatTask = null
        runCatching { reconnectTask?.cancel(true) }
        reconnectTask = null
        val s = socketRef.getAndSet(null)
        if (s != null) {
            // Clear active presence on Discord before closing socket so no ghost status remains
            runCatching {
                if (!s.isClosed && s.isConnected) {
                    val clearFrame = JSONObject()
                        .put("op", 3)
                        .put(
                            "d",
                            JSONObject()
                                .put("since", JSONObject.NULL)
                                .put("activities", JSONArray())
                                .put("status", "online")
                                .put("afk", false),
                        )
                    sendWsText(s.outputStream, clearFrame.toString())
                    sendWsClose(s.outputStream)
                }
            }
            runCatching { s.close() }
        }
        liveStatus = nextStatus
    }

    private fun startIfNeeded(ctx: Context, isReconnect: Boolean) {
        val cfg = loadConfig(ctx)
        if (!cfg.enabled) {
            liveStatus = RpcStatus.Disabled
            return
        }
        if (manuallyDisconnected.get()) {
            liveStatus = RpcStatus.Disconnected
            return
        }
        if (cfg.token.isBlank()) {
            liveStatus = RpcStatus.NotConfigured
            return
        }
        if (!running.compareAndSet(false, true)) return
        val gen = sessionGen.incrementAndGet()
        liveStatus = if (isReconnect) RpcStatus.Reconnecting else RpcStatus.Connecting
        worker.execute { connectLoop(ctx.applicationContext, gen) }
    }

    private fun connectLoop(ctx: Context, gen: Int) {
        val cfg = loadConfig(ctx)
        if (!running.get() || gen != sessionGen.get() || !cfg.enabled || manuallyDisconnected.get() || cfg.token.isBlank()) {
            running.set(false)
            return
        }
        var ssl: SSLSocket? = null
        var authFailed = false
        try {
            val snap = lastSnapshot.get()
            ssl = openGatewaySocket(snap.localProxyPort)
            if (!running.get() || gen != sessionGen.get()) {
                runCatching { ssl.close() }
                return
            }
            socketRef.set(ssl)
            val input = BufferedInputStream(ssl.inputStream)
            val output = ssl.outputStream
            performWsHandshake(input, output)
            retryCount = 0
            seq.set(-1)

            while (running.get() && gen == sessionGen.get() && !ssl.isClosed) {
                val frame = readWsFrame(input) ?: break
                when (frame.opcode) {
                    0x1 -> handleGatewayPayload(cfg, frame.text(), output)
                    0x8 -> {
                        val closeCode = if (frame.payload.size >= 2) {
                            ((frame.payload[0].toInt() and 0xFF) shl 8) or (frame.payload[1].toInt() and 0xFF)
                        } else 1000
                        Log.w(TAG, "Discord Gateway closed connection (code=$closeCode)")
                        if (closeCode == 4004) {
                            authFailed = true
                            liveStatus = RpcStatus.Error("Invalid Discord token (4004)", code = "invalid_token")
                            running.set(false)
                        }
                        break
                    }
                    0x9 -> sendWsFrame(output, 0xA, frame.payload) // Pong
                }
            }
        } catch (t: Throwable) {
            if (running.get() && gen == sessionGen.get() && !manuallyDisconnected.get()) {
                val msg = t.message?.take(80) ?: t.javaClass.simpleName
                Log.w(TAG, "Discord RPC connection ended: $msg")
                liveStatus = RpcStatus.Error(msg, code = "network_error")
            }
        } finally {
            runCatching { heartbeatTask?.cancel(true) }
            heartbeatTask = null
            if (socketRef.get() === ssl) socketRef.set(null)
            runCatching { ssl?.close() }
            if (running.get() && gen == sessionGen.get()) {
                running.set(false)
                val latest = loadConfig(ctx)
                if (!authFailed && latest.enabled && !manuallyDisconnected.get()) {
                    if (latest.autoReconnect) {
                        scheduleReconnect(ctx)
                    } else if (liveStatus !is RpcStatus.Error) {
                        liveStatus = RpcStatus.Disconnected
                    }
                }
            }
        }
    }

    private fun scheduleReconnect(ctx: Context) {
        val cfg = loadConfig(ctx)
        if (!cfg.enabled || !cfg.autoReconnect || manuallyDisconnected.get() || cfg.token.isBlank()) return
        retryCount = (retryCount + 1).coerceAtMost(5)
        val delaySec = (5L * (1L shl (retryCount - 1))).coerceAtMost(90L)
        runCatching { reconnectTask?.cancel(false) }
        reconnectTask = scheduler.schedule({
            val latest = loadConfig(ctx)
            if (latest.enabled && latest.autoReconnect && !manuallyDisconnected.get() && latest.token.isNotBlank()) {
                startIfNeeded(ctx, isReconnect = true)
            }
        }, delaySec, TimeUnit.SECONDS)
    }

    private fun handleGatewayPayload(cfg: Config, text: String, output: OutputStream) {
        val msg = runCatching { JSONObject(text) }.getOrNull() ?: return
        if (!msg.isNull("s")) seq.set(msg.optInt("s", -1))
        when (msg.optInt("op", -1)) {
            10 -> { // Hello
                val intervalMs = msg.optJSONObject("d")?.optLong("heartbeat_interval", 41_250L) ?: 41_250L
                startHeartbeat(intervalMs.coerceIn(10_000L, 120_000L), output)
                sendIdentify(cfg, lastSnapshot.get(), output)
            }
            0 -> { // Dispatch
                val t = msg.optString("t")
                if (t == "READY") {
                    val user = msg.optJSONObject("d")?.optJSONObject("user")?.optString("username").orEmpty()
                    liveStatus = RpcStatus.Connected(user.ifBlank { "Discord" })
                    lastSyncedAtMs = System.currentTimeMillis()
                    sendPresenceFrame(cfg, lastSnapshot.get())
                }
            }
            1 -> sendHeartbeatNow(output)
            7, 9 -> { // Reconnect / Invalid Session
                runCatching { socketRef.get()?.close() }
            }
        }
    }

    private fun startHeartbeat(intervalMs: Long, output: OutputStream) {
        runCatching { heartbeatTask?.cancel(true) }
        heartbeatTask = scheduler.scheduleAtFixedRate({
            runCatching { sendHeartbeatNow(output) }.onFailure {
                runCatching { socketRef.get()?.close() }
            }
        }, intervalMs / 2, intervalMs, TimeUnit.MILLISECONDS)
    }

    private fun sendHeartbeatNow(output: OutputStream) {
        val s = seq.get()
        val payload = JSONObject().put("op", 1).put("d", if (s >= 0) s else JSONObject.NULL)
        sendWsText(output, payload.toString())
    }

    private fun sendIdentify(cfg: Config, snap: PresenceSnapshot, output: OutputStream) {
        val props = JSONObject()
            .put("os", "Android")
            .put("browser", "Discord Android")
            .put("device", "OryvexVPN")
        val d = JSONObject()
            .put("token", cfg.token)
            .put("intents", 0)
            .put("properties", props)
            .put("presence", buildPresenceObject(cfg, snap))
        val identify = JSONObject().put("op", 2).put("d", d)
        sendWsText(output, identify.toString())
    }

    private fun sendPresenceFrame(cfg: Config, snap: PresenceSnapshot) {
        val s = socketRef.get() ?: return
        if (s.isClosed || !s.isConnected) return
        val frame = JSONObject()
            .put("op", 3)
            .put("d", buildPresenceObject(cfg, snap))
        sendWsText(s.outputStream, frame.toString())
        lastSyncedAtMs = System.currentTimeMillis()
    }

    private fun buildPresenceObject(cfg: Config, snap: PresenceSnapshot): JSONObject {
        val activities = JSONArray()
        val shouldShow = when (snap.state) {
            "connected", "connecting" -> true
            else -> cfg.showWhenDisconnected
        }
        if (shouldShow) {
            val details = when (snap.state) {
                "connecting" -> if (cfg.showServer && snap.serverName.isNotBlank()) "Connecting to ${snap.serverName}" else "Connecting to OryvexVPN"
                "connected" -> if (cfg.showServer && snap.serverName.isNotBlank()) "Connected · ${snap.serverName}" else "Protected by OryvexVPN"
                else -> "Ready to connect"
            }
            val stateParts = mutableListOf<String>()
            if (cfg.showProtocol && snap.protocol.isNotBlank()) stateParts += snap.protocol
            if (cfg.showProtocol && snap.mode.isNotBlank() && snap.mode != snap.protocol) stateParts += snap.mode
            if (cfg.showCountry && !snap.countryCode.isNullOrBlank() && snap.state == "connected") {
                stateParts += "Exit: ${snap.countryCode.uppercase()}"
            }
            val stateLine = stateParts.joinToString(" • ").ifBlank {
                if (snap.state == "connected") "Encrypted Tunnel" else "OryvexVPN Android"
            }
            val act = JSONObject()
                .put("name", "OryvexVPN")
                .put("type", 0)
                .put("application_id", cfg.clientId)
                .put("details", details.take(128))
                .put("state", stateLine.take(128))
                .put(
                    "assets",
                    JSONObject()
                        .put("large_image", mirrorLargeImage)
                        .put("large_text", mirrorLargeText),
                )
            if (cfg.showTimer && snap.state == "connected" && snap.startedAtMs > 0L) {
                act.put("timestamps", JSONObject().put("start", snap.startedAtMs))
            }
            activities.put(act)
        }
        return JSONObject()
            .put("since", JSONObject.NULL)
            .put("activities", activities)
            .put("status", "online")
            .put("afk", false)
    }

    // ---------- Minimal RFC 6455 WebSocket over TLS (Direct or SOCKS5) ----------

    private fun openGatewaySocket(socksPort: Int?): SSLSocket {
        val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
        val host = "gateway.discord.gg"
        val port = 443
        val raw: Socket = if (socksPort != null && socksPort in 1..65535) {
            runCatching { dialViaSocks5(socksPort, host, port) }.getOrElse {
                Socket().apply { connect(InetSocketAddress(host, port), 10_000) }
            }
        } else {
            Socket().apply { connect(InetSocketAddress(host, port), 10_000) }
        }
        raw.soTimeout = 90_000
        val ssl = factory.createSocket(raw, host, port, true) as SSLSocket
        ssl.soTimeout = 90_000
        ssl.startHandshake()
        return ssl
    }

    private fun dialViaSocks5(socksPort: Int, targetHost: String, targetPort: Int): Socket {
        val s = Socket()
        s.connect(InetSocketAddress("127.0.0.1", socksPort), 4_000)
        s.soTimeout = 10_000
        val out = s.outputStream
        val inp = s.inputStream
        out.write(byteArrayOf(5, 1, 0))
        out.flush()
        if (inp.read() != 5 || inp.read() != 0) {
            s.close()
            throw IOException("SOCKS5 greeting failed")
        }
        val hb = targetHost.toByteArray(Charsets.UTF_8)
        val req = ByteArray(7 + hb.size)
        req[0] = 5; req[1] = 1; req[2] = 0; req[3] = 3; req[4] = hb.size.toByte()
        System.arraycopy(hb, 0, req, 5, hb.size)
        req[5 + hb.size] = ((targetPort ushr 8) and 0xFF).toByte()
        req[6 + hb.size] = (targetPort and 0xFF).toByte()
        out.write(req)
        out.flush()
        val head = ByteArray(4)
        readFully(inp, head)
        if (head[1].toInt() != 0) {
            s.close()
            throw IOException("SOCKS5 connect refused (${head[1]})")
        }
        val skip = when (head[3].toInt()) {
            1 -> 6
            4 -> 18
            3 -> inp.read().coerceAtLeast(0) + 2
            else -> 0
        }
        if (skip > 0) readFully(inp, ByteArray(skip))
        return s
    }

    private fun performWsHandshake(inp: InputStream, out: OutputStream) {
        val nonce = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val key = Base64.encodeToString(nonce, Base64.NO_WRAP)
        val req = buildString {
            append("GET /?v=10&encoding=json HTTP/1.1\r\n")
            append("Host: gateway.discord.gg\r\n")
            append("Upgrade: websocket\r\n")
            append("Connection: Upgrade\r\n")
            append("Sec-WebSocket-Key: $key\r\n")
            append("Sec-WebSocket-Version: 13\r\n")
            append("User-Agent: OryvexVPN-Android/1.0\r\n\r\n")
        }
        out.write(req.toByteArray(Charsets.US_ASCII))
        out.flush()
        val headerBuf = ByteArrayOutputStream()
        var state = 0
        while (state < 4) {
            val b = inp.read()
            if (b < 0) throw EOFException("WebSocket handshake closed")
            headerBuf.write(b)
            state = when {
                (state == 0 || state == 2) && b == '\r'.code -> state + 1
                (state == 1 || state == 3) && b == '\n'.code -> state + 1
                else -> 0
            }
            if (headerBuf.size() > 16384) throw IOException("Handshake header too large")
        }
        val statusLine = headerBuf.toString("US-ASCII").lineSequence().firstOrNull().orEmpty()
        if (!statusLine.contains("101")) throw IOException("WebSocket upgrade failed: $statusLine")
    }

    private class WsFrame(val opcode: Int, val payload: ByteArray) {
        fun text(): String = String(payload, Charsets.UTF_8)
    }

    private fun readWsFrame(inp: InputStream): WsFrame? {
        val b0 = inp.read()
        if (b0 < 0) return null
        val b1 = inp.read()
        if (b1 < 0) return null
        val opcode = b0 and 0x0F
        val masked = (b1 and 0x80) != 0
        var len = (b1 and 0x7F).toLong()
        if (len == 126L) {
            val ext = ByteArray(2)
            readFully(inp, ext)
            len = (((ext[0].toInt() and 0xFF) shl 8) or (ext[1].toInt() and 0xFF)).toLong()
        } else if (len == 127L) {
            val ext = ByteArray(8)
            readFully(inp, ext)
            len = 0L
            for (i in 0..7) len = (len shl 8) or (ext[i].toLong() and 0xFF)
        }
        if (len > 4 * 1024 * 1024) throw IOException("Frame too large: $len")
        val mask = if (masked) ByteArray(4).also { readFully(inp, it) } else null
        val payload = ByteArray(len.toInt())
        if (payload.isNotEmpty()) readFully(inp, payload)
        if (mask != null) {
            for (i in payload.indices) payload[i] = (payload[i].toInt() xor mask[i % 4].toInt()).toByte()
        }
        return WsFrame(opcode, payload)
    }

    private fun sendWsText(out: OutputStream, text: String) {
        sendWsFrame(out, 0x1, text.toByteArray(Charsets.UTF_8))
    }

    private fun sendWsClose(out: OutputStream) {
        sendWsFrame(out, 0x8, byteArrayOf(0x03, 0xE8.toByte()))
    }

    private fun sendWsFrame(out: OutputStream, opcode: Int, payload: ByteArray) {
        synchronized(outLock) {
            val mask = ByteArray(4).also { SecureRandom().nextBytes(it) }
            val buf = ByteArrayOutputStream(payload.size + 14)
            buf.write(0x80 or (opcode and 0x0F))
            when {
                payload.size <= 125 -> buf.write(0x80 or payload.size)
                payload.size <= 65535 -> {
                    buf.write(0x80 or 126)
                    buf.write((payload.size ushr 8) and 0xFF)
                    buf.write(payload.size and 0xFF)
                }
                else -> {
                    buf.write(0x80 or 127)
                    val l = payload.size.toLong()
                    for (i in 7 downTo 0) buf.write(((l ushr (i * 8)) and 0xFF).toInt())
                }
            }
            buf.write(mask)
            for (i in payload.indices) {
                buf.write((payload[i].toInt() xor mask[i % 4].toInt()) and 0xFF)
            }
            out.write(buf.toByteArray())
            out.flush()
        }
    }

    private fun readFully(inp: InputStream, buf: ByteArray) {
        var off = 0
        while (off < buf.size) {
            val n = inp.read(buf, off, buf.size - off)
            if (n < 0) throw EOFException("Unexpected EOF")
            off += n
        }
    }
}
