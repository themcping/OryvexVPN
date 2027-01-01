package com.muvixo.oryvexvpn

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.URL
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import javax.net.ssl.HttpsURLConnection

/** An open tunnel: its local SOCKS port, what runs it, and how to end it. */
class Opened(val port: Int, private val process: Process? = null, private val check: (() -> Boolean)? = null, private val close: () -> Unit) {
    val alive get() = check?.invoke() ?: (process == null || Programs.exitCode(process) == null)

    fun stop() = runCatching { close() }.let {}
}

/** Running OryvexVPN's helper programs, the same on every Android version it supports. */
object Programs {
    fun exitCode(p: Process): Int? = try {
        p.exitValue()
    } catch (_: IllegalThreadStateException) {
        null
    }

    fun freePort(): Int = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { it.localPort }

    /** Waits up to `ms`, in short steps, until `over`. */
    fun pause(ms: Long, over: () -> Boolean) {
        val until = System.nanoTime() + ms * 1_000_000
        while (!over() && System.nanoTime() < until) Thread.sleep(100)
    }
}

/** A bridge of Tor's that answered a test, and how quickly. */
data class TorBridge(val line: String, val ms: Int)

/** A location a network offers: its own code, and the country it is in when the code says. */
data class FreePlace(val code: String, val country: String?, val name: String)

/**
 * VeePN's free locations, VPN Gate's volunteer servers, and Tor: networks that
 * each end as a local SOCKS5 port, for sing-box to use or for another tunnel to run inside or
 * around (see Tunnels). As on Windows (src/main/ways.ts). The first three run in OryvexVPN's own
 * libfree.so (native/free); Tor is the Tor Project's own program with its lyrebird for bridges.
 * None is made, sponsored or endorsed by the companies and the projects behind those networks.
 */
class FreeWays(private val context: Context, private val note: (String) -> Unit) {
    // Lantern repeats the same error every few seconds while its servers are out of reach; in the Logs page
    // (its last 800 lines) that pushed out everything else. Each message goes in once, at most 15 a run.
    private val lanternSeen = HashSet<String>()
    private fun noteLantern(line: String) {
        val key = line.replace(Regex("time=\"[^\"]*\""), "").replace(Regex("\\[(ipv4|ipv6|domain)]|\\d+(\\.\\d+)?(ms|s)\\b"), "").trim()
        synchronized(lanternSeen) {
            if (lanternSeen.size >= 15 || !lanternSeen.add(key)) return
            if (lanternSeen.size == 15) return note("[lantern] ${line.take(300)} (more of Lantern's messages left out)")
        }
        note("[lantern] ${line.take(300)}")
    }
    private val libs = File(context.applicationInfo.nativeLibraryDir)
    private val exe = File(libs, "libfree.so")
    private val torExe = File(libs, "libtor.so")
    private val lyrebird = File(libs, "liblyrebird.so")
    private val lanternExe = File(libs, "liblantern.so")
    private val dir = File(context.filesDir, "free")
    private val torDir = File(dir, "tor")
    private val running = CopyOnWriteArraySet<Process>()

    data class Options(
        /** The local SOCKS port of the tunnel it runs inside; null uses the phone's own line. */
        val through: Int? = null,
        /** What that tunnel is, for a data folder of its own. */
        val inside: String? = null,
        /** Set for a Tor that only carries a sign-in: it keeps its files apart, since another Tor may be running. */
        val apart: String? = null,
        val progress: (Int, String) -> Unit = { _, _ -> },
        val cancelled: () -> Boolean,
        val allowWarpFallback: Boolean = false,
    )

    /** The network's own API didn't answer, so there was no server to try. */
    private class SignInFailed(message: String) : IOException(message)

    fun installed(kind: WayKind): Boolean = isInstalled(context, kind)

    /** Ends every program started here. */
    fun stop() {
        for (p in running) p.destroy()
        running.clear()
    }

    private fun run(args: List<String>, env: Map<String, String> = emptyMap(), onLine: (String) -> Unit): Process {
        dir.mkdirs()
        val builder = ProcessBuilder(args).directory(dir).redirectErrorStream(true)
        // Go looks for certificates in Linux folders; Android keeps them here.
        CaCerts.apply(context, builder.environment())
        builder.environment()["HOME"] = dir.path
        builder.environment()["TMPDIR"] = context.cacheDir.path
        builder.environment().putAll(env)
        val p = builder.start()
        running += p
        Thread {
            runCatching { p.inputStream.bufferedReader().useLines { lines -> lines.forEach { if (it.isNotBlank()) onLine(it.trim()) } } }
            running -= p
        }.apply { isDaemon = true }.start()
        return p
    }

    private fun end(p: Process) {
        p.destroy()
        running -= p
    }

    /** libfree.so prints one JSON event a line. */
    private fun runFree(args: List<String>, tag: String, onEvent: (JSONObject) -> Unit): Process {
        if (!exe.exists()) throw IOException("this build has no libfree.so")
        val cap = com.muvixo.oryvexvpn.ui.OryvexPrefs.getInt(context, "tunnel_concurrency", 6).coerceIn(2, 16)
        return run(listOf(exe.path) + args, env = mapOf("ORYVEX_TUNNEL_CONCURRENCY" to cap.toString(), "GODEBUG" to "netdns=go")) { line ->
            val e = runCatching { JSONObject(line) }.getOrNull() ?: return@run note("[$tag] $line")
            if (e.optString("type") == "log") note("[$tag] ${e.optString("text")}")
            onEvent(e)
        }
    }

    // ---------- VeePN, 1VPN and VPN Gate ----------

    private fun placesFile(kind: WayKind) = File(dir, "oryvex-places-${kind.id}.json")

    /** The locations a network offered last; empty until it has been asked once. */
    fun knownPlaces(kind: WayKind): List<FreePlace> {
        val cached = runCatching { readPlaces(JSONArray(placesFile(kind).readText())) }.getOrDefault(emptyList())
        if (cached.isNotEmpty() || kind != WayKind.Tor) return cached
        return runCatching {
            val raw = context.assets.open("tor/tor-countries.json").bufferedReader().use { it.readText() }
            val root = JSONObject(raw)
            val arr = root.optJSONArray("places") ?: root.optJSONArray("countries") ?: return@runCatching emptyList()
            readPlaces(arr)
        }.getOrDefault(emptyList())
    }

    private fun readPlaces(a: JSONArray): List<FreePlace> = (0 until a.length()).map { a.getJSONObject(it) }.map {
        FreePlace(it.getString("code"), it.optString("country").ifEmpty { null }?.uppercase(), it.optString("name"))
    }

    private fun keepPlaces(kind: WayKind, e: JSONObject) {
        val a = e.optJSONArray("locations")?.takeIf { it.length() > 0 } ?: return
        runCatching { placesFile(kind).writeText(a.toString()) }
    }

    private fun fetchMirrorPlaces(kind: WayKind): List<FreePlace> {
        val file = when (kind) {
            WayKind.Lantern -> "lantern-countries.json"
            WayKind.VeePN -> "veepn-servers.json"
            WayKind.OneVPN -> "onevpn-servers.json"
            WayKind.VpnGate -> "vpngate-places.json"
            WayKind.Tor -> "tor-countries.json"
            else -> return emptyList()
        }
        val urls = MirrorClient.urlsFor(file)
        for (url in urls) {
            val parsed = runCatching {
                val conn = (java.net.URL(url).openConnection() as java.net.HttpURLConnection).apply {
                    connectTimeout = 7000
                    readTimeout = 7000
                }
                if (conn.responseCode !in 200..299) return@runCatching emptyList()
                val text = conn.inputStream.bufferedReader().use { it.readText() }
                val root = JSONObject(text)
                val arr = root.optJSONArray("places")?.takeIf { it.length() > 0 }
                    ?: root.optJSONArray("countries")?.takeIf { it.length() > 0 }
                    ?: return@runCatching emptyList()
                val list = readPlaces(arr)
                if (list.isNotEmpty()) {
                    runCatching { placesFile(kind).writeText(arr.toString()) }
                }
                list
            }.getOrDefault(emptyList())
            if (parsed.isNotEmpty()) return parsed
        }
        return emptyList()
    }

    /** Asks a network for its locations, preferring OryvexVPN Mirror first so it never hangs on blocked APIs. */
    fun findPlaces(kind: WayKind): List<FreePlace> {
        knownPlaces(kind).takeIf { it.isNotEmpty() }?.let { return it }
        fetchMirrorPlaces(kind).takeIf { it.isNotEmpty() }?.let { return it }
        if (kind == WayKind.Tor) return emptyList()
        if (!installed(kind)) return emptyList()
        if (kind == WayKind.Lantern) return findLanternPlaces()
        if (kind == WayKind.Proton) return runCatching { Proton.places(context) }.getOrElse { note("Proton VPN: no countries (${it.message})"); emptyList() }
        val p = runFree(listOf(kind.id, "--locations", "--dir", dir.path), kind.id) { if (it.optString("type") == "locations") keepPlaces(kind, it) }
        Programs.pause(PLACES_MS) { Programs.exitCode(p) != null }
        // Its last line may still be on its way to the file.
        Programs.pause(500) { knownPlaces(kind).isNotEmpty() }
        end(p)
        return knownPlaces(kind)
    }

    /**
     * `patient` (see native/free): the network is asked again for a while when it has no server to give.
     * Without it that counts as signing in not working from here, and Tor is tried for it. As on Windows (ways.ts).
     */
    /** Spins up a fast local WARP SOCKS5 helper so blocked APIs (VeePN/1VPN/Lantern/Proton) can sign in or tunnel through it. */
    private fun openWarpBootstrap(label: String, cancelled: () -> Boolean): Opened? {
        if (!WarpRunner.isAvailable(context) || cancelled()) return null
        val warp = WarpRunner(context, File(context.filesDir, "warp-bootstrap.log"))
        return try {
            val outer = warp.openApart(cancelled)
            Opened(outer.port, null) {
                runCatching { outer.stop() }
                runCatching { warp.stop() }
            }
        } catch (e: Exception) {
            runCatching { warp.stop() }
            if (cancelled()) throw IOException("cancelled")
            note("$label: local WARP bootstrap unavailable (${e.message})")
            null
        }
    }

    fun openNetwork(kind: WayKind, location: String, o: Options): Opened {
        val canBootstrap = o.through == null && (WarpRunner.isAvailable(context) || installed(WayKind.Tor))
        try {
            return startNetwork(kind, location, o, null, patient = !canBootstrap)
        } catch (e: IOException) {
            if (o.cancelled()) throw e
            if (o.through != null || !canBootstrap) throw e
            val isSignIn = e is SignInFailed
            val targetLoc = location
            // 1. Lightweight API sign-in bootstrap via local WARP (--api-proxy only; the tunnel itself stays direct unless allowWarpFallback is true).
            if ((isSignIn || o.allowWarpFallback) && WarpRunner.isAvailable(context)) {
                note("${kind.label}: direct ${if (isSignIn) "sign-in" else "connection"} failed (${e.message}); bootstrapping API via local WARP")
                val warp = openWarpBootstrap(kind.label, o.cancelled)
                if (warp != null) {
                    if (isSignIn) {
                        try {
                            val direct = startNetwork(kind, targetLoc, o, warp.port, patient = true)
                            warp.stop()
                            return direct
                        } catch (directErr: IOException) {
                            if (o.cancelled() || !o.allowWarpFallback) {
                                warp.stop()
                                throw directErr
                            }
                            note("${kind.label}: direct servers unreachable after WARP sign-in (${directErr.message}); tunneling ${kind.label} through WARP")
                        }
                    }
                    if (o.allowWarpFallback) {
                        return try {
                            val inner = startNetwork(kind, targetLoc, o.copy(through = warp.port, inside = "warp-fallback"), null, patient = true)
                            Opened(inner.port, check = { inner.alive && warp.alive }) {
                                runCatching { inner.stop() }
                                runCatching { warp.stop() }
                            }
                        } catch (innerErr: IOException) {
                            warp.stop()
                            if (o.cancelled() || !isSignIn || !installed(WayKind.Tor)) throw innerErr
                            note("${kind.label}: WARP bootstrap failed (${innerErr.message}); trying Tor sign-in")
                            openNetworkViaTor(kind, targetLoc, o)
                        }
                    }
                    warp.stop()
                }
            }
            // 2. Fallback to Tor API sign-in (--api-proxy only) if WARP wasn't available.
            if (isSignIn && installed(WayKind.Tor)) {
                note("${kind.label}: signing in from this network gives no server (${e.message}), so OryvexVPN signs in through Tor")
                return openNetworkViaTor(kind, targetLoc, o)
            }
            throw e
        }
    }

    private fun openNetworkViaTor(kind: WayKind, location: String, o: Options): Opened {
        if (!o.cancelled()) o.progress(R.string.progress_sign_in_tor, kind.label)
        val tor = try {
            openTor("", Options(apart = "sign-in-${kind.id}", cancelled = o.cancelled))
        } catch (why: IOException) {
            if (o.cancelled()) throw why
            note("${kind.label}: Tor didn't open either (${why.message}), so OryvexVPN goes on asking from here")
            null
        }
        return if (tor == null) {
            startNetwork(kind, location, o, null, patient = true)
        } else {
            try {
                startNetwork(kind, location, o, tor.port, patient = true)
            } finally {
                tor.stop()
            }
        }
    }

    private fun startNetwork(kind: WayKind, location: String, o: Options, signInThrough: Int?, patient: Boolean): Opened {
        val port = Programs.freePort()
        val args = buildList {
            addAll(listOf(kind.id, "--bind", "127.0.0.1:$port", "--dir", dir.path))
            if (location.isNotEmpty()) addAll(listOf("--region", location))
            o.through?.let { addAll(listOf("--upstream", "127.0.0.1:$it")) }
            if (patient) add("--patient")
            signInThrough?.let { addAll(listOf("--api-proxy", "127.0.0.1:$it")) }
        }
        val said = LinkedBlockingQueue<Any>()
        val p = runFree(args, kind.id) { e ->
            when (e.optString("type")) {
                "locations" -> keepPlaces(kind, e)
                "ready" -> said.offer(true)
                "error" -> said.offer(if (e.optBoolean("signIn")) SignInFailed(e.optString("text")) else IOException(e.optString("text")))
            }
        }
        val until = System.currentTimeMillis() + READY_MS
        while (true) {
            val answer = said.poll(150, TimeUnit.MILLISECONDS)
            if (answer == true) return Opened(port, p) { end(p) }
            val ended = Programs.exitCode(p) != null
            if (answer == null && !ended && !o.cancelled() && System.currentTimeMillis() < until) continue
            // Its reason may come just after it ended.
            val why = answer as? IOException ?: (if (ended) said.poll(500, TimeUnit.MILLISECONDS) as? IOException else null)
            end(p)
            throw why ?: IOException(if (o.cancelled()) "cancelled" else if (ended) "${kind.label} stopped" else "${kind.label} did not connect within ${READY_MS / 1000} s")
        }
    }

    // ---------- Lantern ----------

    private val lanternDir get() = File(dir, "lantern")

    /** "BRIDGE-LANTERN PLACES [...]": Lantern's countries, kept as the other networks' are. */
    private fun lanternPlaces(line: String): Boolean {
        val json = line.removePrefix("ORYVEX-LANTERN PLACES ").takeIf { it != line } ?: line.removePrefix("BRIDGE-LANTERN PLACES ").takeIf { it != line } ?: return false
        runCatching { keepPlaces(WayKind.Lantern, JSONObject().put("locations", JSONArray(json))) }
        return true
    }

    /**
     * One Lantern at a time: its settings and its device id live in one folder, which two cores
     * shouldn't share. Null when another one is still running.
     */
    private fun runLantern(args: List<String>, onLine: (String) -> Unit): Process? = synchronized(LANTERN_LOCK) {
        val listing = "--list" in args
        lantern?.takeIf { Programs.exitCode(it) == null }?.let { running ->
            // A connection doesn't wait for, or fail on, a run that only asks for the countries (Windows
            // never makes it wait either): that one ends. Another connection's Lantern stays.
            if (listing || !lanternListing) return null
            end(running)
            runCatching { running.waitFor(2, TimeUnit.SECONDS) }
        }
        lanternDir.mkdirs()
        run(listOf(lanternExe.path) + args + listOf("--data", lanternDir.path) + realNetwork(), onLine = onLine).also {
            lantern = it
            lanternListing = listing
        }
    }

    /**
     * The phone's real network (Wi-Fi or mobile data) for Lantern's core: Android doesn't let its
     * sing-box look it up (netlink), so Bridge tells it. Bridge is left out of its own VPN, so the
     * active network is the real one; when it isn't, the first network with internet that isn't a VPN.
     */
    private fun realNetwork(): List<String> = runCatching {
        val connectivity = context.getSystemService(ConnectivityManager::class.java)
        fun real(n: android.net.Network) = connectivity.getNetworkCapabilities(n)?.let {
            it.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && !it.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
        } == true
        @Suppress("DEPRECATION")
        val network = connectivity.activeNetwork?.takeIf { real(it) } ?: connectivity.allNetworks.firstOrNull { real(it) } ?: return emptyList()
        val name = connectivity.getLinkProperties(network)?.interfaceName ?: return emptyList()
        val index = runCatching { NetworkInterface.getByName(name)?.index }.getOrNull() ?: 0
        val caps = connectivity.getNetworkCapabilities(network)
        val type = when {
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true -> "cellular"
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) == true -> "ethernet"
            else -> "wifi"
        }
        listOf("--iface", name, "--iface-index", "$index", "--iface-type", type)
    }.getOrDefault(emptyList())

    private fun findLanternPlaces(): List<FreePlace> {
        val p = runLantern(listOf("--list", "--timeout", "90s")) { line -> if (!lanternPlaces(line) && Regex("could not|level=(WARN|ERROR)").containsMatchIn(line)) noteLantern(line) } ?: return knownPlaces(WayKind.Lantern)
        Programs.pause(LANTERN_PLACES_MS) { Programs.exitCode(p) != null }
        Programs.pause(500) { knownPlaces(WayKind.Lantern).isNotEmpty() }
        end(p)
        return knownPlaces(WayKind.Lantern)
    }

    /**
     * Lantern's own client core (radiance) as a local SOCKS/HTTP proxy: it fetches its servers through
     * its own ways past filtering. Inside a relay (`o.through`), its servers are dialled through that
     * relay's local SOCKS port (--through; OryvexVPN's small hook inside radiance), and that run keeps its
     * files apart from the one without a relay. As on Windows (openLantern).
     */
    private fun forgetBrokenLanternServers() {
        for (name in listOf("servers.json", "servers-detours.json", "debug-box-options.json")) {
            val f = File(lanternDir, name)
            runCatching {
                if (f.exists() && f.readText().contains("bridge-upstream")) {
                    f.delete()
                    note("Lantern: dropped stale $name containing bridge-upstream")
                }
            }
        }
    }

    fun openLantern(location: String, o: Options): Opened {
        if (o.through != null || !o.allowWarpFallback) return startLanternOnce(location, o)
        return try {
            startLanternOnce(location, o)
        } catch (e: IOException) {
            val msg = e.message.orEmpty()
            if (o.cancelled() || msg.contains("has no active server in") || !WarpRunner.isAvailable(context)) throw e
            note("Lantern: direct connection failed ($msg); bootstrapping Lantern through local WARP fallback")
            val warp = openWarpBootstrap("Lantern", o.cancelled) ?: throw e
            try {
                val inner = startLanternOnce(location, o.copy(through = warp.port, inside = "warp-fallback"))
                Opened(inner.port, check = { inner.alive && warp.alive }) {
                    runCatching { inner.stop() }
                    runCatching { warp.stop() }
                }
            } catch (innerErr: IOException) {
                warp.stop()
                throw innerErr
            }
        }
    }

    private fun startLanternOnce(location: String, o: Options): Opened {
        val loc = Ways.normalizeLocation(WayKind.Lantern, location)
        forgetBrokenLanternServers()
        val port = Programs.freePort()
        note("Lantern: connecting${if (loc.isNotEmpty()) ", leaving from $loc" else ""}${o.through?.let { " through local SOCKS $it" } ?: ""}")
        val ready = AtomicBoolean(false)
        val problem = AtomicReference("")
        // Its last lines, and a Go crash's first line, for when it stops without saying why.
        val tail = ArrayDeque<String>()
        val crash = AtomicReference("")
        val args = listOf("--port", "$port", "--timeout", "${LANTERN_READY_MS / 1000}s") + (if (loc.isNotEmpty()) listOf("--country", loc) else emptyList()) +
            (o.through?.let { listOf("--through", "127.0.0.1:$it") } ?: emptyList())
        val p = runLantern(args) { line ->
            if (line.isNotBlank() && !line.startsWith("ORYVEX-LANTERN ") && !line.startsWith("BRIDGE-LANTERN ")) synchronized(tail) {
                tail.addLast(line.trim())
                while (tail.size > LANTERN_TAIL) tail.removeFirst()
            }
            if (crash.get().isEmpty() && LANTERN_CRASH.containsMatchIn(line)) crash.set(line.trim())
            when {
                lanternPlaces(line) -> {}
                line.startsWith("ORYVEX-LANTERN CAP ") || line.startsWith("BRIDGE-LANTERN CAP ") -> runCatching {
                    val c = JSONObject(line.removePrefix("ORYVEX-LANTERN CAP ").removePrefix("BRIDGE-LANTERN CAP "))
                    val u = c.optJSONObject("usage")
                    fun mb(key: String) = ((u?.optString(key)?.toDoubleOrNull() ?: 0.0) / 1e6).toLong()
                    if (c.optBoolean("enabled") && u != null) note("Lantern: ${mb("bytesUsed")} of ${mb("bytesAllotted")} MB used; the free allowance renews ${u.optString("allotmentEndTime").ifEmpty { "later" }}")
                }
                line.startsWith("ORYVEX-LANTERN READY") || line.startsWith("BRIDGE-LANTERN READY") -> {
                    ready.set(true)
                    note("Lantern: connected (local proxy $port)")
                }
                else -> {
                    if (Regex("could not|error|failed", RegexOption.IGNORE_CASE).containsMatchIn(line)) problem.set(line)
                    if (Regex("could not|level=(WARN|ERROR)").containsMatchIn(line)) noteLantern(line)
                }
            }
        } ?: throw IOException("Lantern is already open for another connection; it runs one at a time")
        val until = System.currentTimeMillis() + LANTERN_READY_MS + 10_000
        var verifyUntil = 0L
        while (System.currentTimeMillis() < until && !o.cancelled() && Programs.exitCode(p) == null) {
            if (ready.get()) {
                val now = System.currentTimeMillis()
                if (verifyUntil == 0L) {
                    verifyUntil = minOf(until, now + 18_000L)
                    note("Lantern: verifying local proxy $port…")
                }
                if (now >= verifyUntil) {
                    note("Lantern: local proxy $port came up but did not pass traffic within 18s")
                    break
                }
                val pingMs = minOf(6_000L, (verifyUntil - now).coerceAtLeast(1_000L)).toInt()
                if (Net.pingThroughSocks(port, pingMs)) {
                    if (loc.isNotEmpty()) {
                        val actual = Net.countryThroughSocks(port, 5_000)?.uppercase()
                        if (actual != null && actual != loc.uppercase()) {
                            end(p)
                            throw IOException("Lantern has no active server in $loc right now (routed via $actual). Pick another country or Fastest.")
                        }
                    }
                    return Opened(port, p) { end(p) }
                }
            }
            Thread.sleep(250)
        }
        val code = Programs.exitCode(p)
        end(p)
        if (o.cancelled()) throw IOException("cancelled")
        if (code != null) Thread.sleep(300) // its last lines may still be on their way
        val last = synchronized(tail) { tail.toList() }
        if (code != null && last.isNotEmpty()) note("Lantern stopped (exit $code); its last lines:\n${last.joinToString("\n") { "  " + it.take(300) }}")
        throw IOException(
            when {
                code != null -> {
                    val why = crash.get().ifEmpty { problem.get() }.ifEmpty { last.lastOrNull().orEmpty() }
                    "Lantern stopped (${if (why.isNotEmpty()) "${why.take(300)}; " else ""}exit $code)"
                }
                ready.get() -> "Lantern connected, but nothing passed through it"
                else -> "Lantern did not connect within ${LANTERN_READY_MS / 1000} s"
            },
        )
    }

    // ---------- Proton VPN ----------

    /**
     * Proton VPN with the user's own account (see Proton): Proton's WireGuard servers in OryvexVPN's own
     * network stack, as a local SOCKS port. WireGuard is UDP, so through another way (`o.through`) it
     * only goes inside one that carries UDP (Ways.CARRIES_UDP, or one of the user's own servers); then
     * WireGuard and Proton's API both go through it.
     */
    fun openProton(location: String, o: Options): Opened {
        if (Proton.user(context) == null) throw IOException("Sign in to Proton VPN first, on the Servers page")
        if (o.through != null) return startProton(location, o, null, o.through)
        // With this phone's key and the saved server list, Proton's site isn't needed: WireGuard goes straight.
        if (!Proton.needsApi(context)) {
            try {
                return startProton(location, o, null)
            } catch (e: IOException) {
                if (o.cancelled() || !Proton.unreachable(e.message.orEmpty())) throw e
            }
        }
        // Proton's site is filtered here: prefer fast local WARP bootstrap first, then Proton.apiRoute.
        val route = (if (o.allowWarpFallback) openWarpBootstrap("Proton VPN", o.cancelled) else null) ?: Proton.apiRoute(context, o.cancelled)
        if (route == null) return startProton(location, o, null)
        return try {
            val direct = startProton(location, o, route)
            route.stop()
            direct
        } catch (e: IOException) {
            val msg = e.message.orEmpty()
            if (o.cancelled() || !o.allowWarpFallback || msg.contains("has no active server in")) {
                route.stop()
                throw e
            }
            note("Proton VPN: direct WireGuard failed ($msg); tunneling Proton VPN through local WARP")
            try {
                val inner = startProton(location, o, null, through = route.port)
                Opened(inner.port, check = { inner.alive && route.alive }) {
                    runCatching { inner.stop() }
                    runCatching { route.stop() }
                }
            } catch (innerErr: IOException) {
                route.stop()
                throw innerErr
            }
        }
    }

    private fun startProton(location: String, o: Options, route: Opened?, through: Int? = null): Opened {
        val loc = Ways.normalizeLocation(WayKind.Proton, location)
        val port = Programs.freePort()
        note("Proton VPN: connecting${if (loc.isNotEmpty()) ", leaving from $loc" else ""}${through?.let { " through local SOCKS $it" } ?: ""}")
        val ready = AtomicBoolean(false)
        val problem = AtomicReference("")
        val args = listOf(Proton.exe(context).path, "connect", "--port", "$port", "--data", Proton.dir(context).path) + (if (loc.isNotEmpty()) listOf("--country", loc) else emptyList()) + Proton.proxyArgs(route) +
            (through?.let { listOf("--relay", "127.0.0.1:$it") } ?: emptyList())
        val p = run(args) { line ->
            val t = line.removePrefix("ORYVEX-PROTON ").removePrefix("BRIDGE-PROTON ")
            when {
                t.startsWith("READY") -> {
                    ready.set(true)
                    note("Proton VPN: connected (local SOCKS $port)")
                }
                t.startsWith("SERVER ") -> note("Proton VPN: server ${t.removePrefix("SERVER ")}")
                t.startsWith("ERROR ") -> {
                    problem.set(t.removePrefix("ERROR "))
                    note("[proton] $t")
                }
                else -> note("[proton] ${t.take(300)}")
            }
        }
        val until = System.currentTimeMillis() + PROTON_READY_MS
        while (System.currentTimeMillis() < until && !o.cancelled() && Programs.exitCode(p) == null) {
            if (ready.get() && Net.pingThroughSocks(port, 10_000)) {
                if (loc.isNotEmpty()) {
                    val actual = Net.countryThroughSocks(port, 6_000)?.uppercase()
                    if (actual != null && actual != loc.uppercase()) {
                        end(p)
                        throw IOException("Proton VPN has no active server in $loc right now (routed via $actual). Pick another country or Fastest.")
                    }
                }
                return Opened(port, p) { end(p) }
            }
            Thread.sleep(250)
        }
        val ended = Programs.exitCode(p) != null
        // Its reason may come just after it ended.
        if (ended) Programs.pause(300) { problem.get().isNotEmpty() }
        end(p)
        if (o.cancelled()) throw IOException("cancelled")
        throw IOException(
            when {
                problem.get().isNotEmpty() -> "Proton VPN: ${problem.get().take(200)}"
                ended -> "Proton VPN stopped"
                ready.get() -> "Proton VPN connected, but nothing passed through it"
                else -> "Proton VPN did not connect within ${PROTON_READY_MS / 1000} s"
            },
        )
    }

    // ---------- Tor ----------

    /** Straight to Tor, over obfs4 and webtunnel bridges that answered, and over its two ways that look like other traffic; `startsAt` is when each begins if none is known to work here. */
    private enum class TorWay(val startsAt: Long) { Direct(0), Bridges(2_000), Snowflake(10_000), Meek(25_000) }

    private val stateFile get() = File(torDir, "oryvex-state.json")

    private fun state(): JSONObject = runCatching { JSONObject(stateFile.readText()) }.getOrDefault(JSONObject())

    private fun saveState(change: JSONObject.() -> Unit): Unit = synchronized(STATE_LOCK) {
        torDir.mkdirs()
        runCatching { stateFile.writeText(state().apply(change).toString()) }
    }

    private fun lines(key: String): List<String> = state().optJSONArray(key)?.let { a -> (0 until a.length()).map { a.getString(it) } }.orEmpty()

    private val ownFile get() = File(torDir, "own-bridges.txt")

    /** The user's own bridges. */
    val ownBridges: List<String> get() = runCatching { Tor.bridgeLines(ownFile.readText()) }.getOrDefault(emptyList())

    fun setOwnBridges(text: String): List<String> {
        val lines = Tor.bridgeLines(text)
        torDir.mkdirs()
        ownFile.writeText(lines.joinToString("\n"))
        saveState {
            remove("last")
            if (lines.isNotEmpty()) put("last", TorWay.Bridges.name)
        }
        return lines
    }

    /** The bridges the Tor Project ships with its programs. */
    private fun shipped(kind: String): List<String> = runCatching {
        val all = context.assets.open("tor/pt_config.json").use { JSONObject(it.readBytes().toString(Charsets.UTF_8)) }.getJSONObject("bridges").getJSONArray(kind)
        Tor.bridgeLines((0 until all.length()).joinToString("\n") { all.getString(it) })
    }.getOrDefault(emptyList())

    /** Asks the Tor Project's own service which bridges it suggests for Iran, at most once a day. */
    private fun refreshBridges() {
        if (System.currentTimeMillis() - state().optLong("fetchedAt") < BRIDGES_FRESH_MS) return
        // Blocked on many networks in Iran: the bridges that ship with Tor are still there.
        runCatching {
            val c = URL(BRIDGES_URL).openConnection() as HttpsURLConnection
            try {
                c.connectTimeout = 8_000
                c.readTimeout = 8_000
                c.requestMethod = "POST"
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/vnd.api+json")
                c.outputStream.use { it.write("""{"country":"ir","transports":["obfs4","webtunnel","snowflake"]}""".toByteArray()) }
                val found = Tor.suggested(c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) })
                if (found.isEmpty()) return
                note("Tor: the Tor Project suggested ${found.size} bridge(s) for Iran")
                saveState { put("fetched", JSONArray(found)).put("fetchedAt", System.currentTimeMillis()) }
            } finally {
                c.disconnect()
            }
        }
    }

    /**
     * Tests the user's own bridges (or, without any, the suggested and shipped ones) with each
     * bridge's real handshake and returns the ones that answered, fastest first. Null when the test
     * itself couldn't run here: that says nothing about the bridges.
     */
    fun testBridges(cancelled: () -> Boolean = { false }): List<TorBridge>? {
        val all = bridgesToTest()
        if (all.isEmpty()) return emptyList()
        torDir.mkdirs()
        val file = File(torDir, "to-test-${System.nanoTime()}.txt")
        file.writeText(all.joinToString("\n"))
        val found = java.util.Collections.synchronizedList(mutableListOf<TorBridge>())
        return try {
            val p = runFree(listOf("bridges", "--lyrebird", lyrebird.path, "--file", file.path, "--dir", torDir.path, "--want", "$BRIDGES_WANTED"), "tor") { e ->
                if (e.optString("type") == "bridge" && e.optString("text").isNotEmpty()) found += TorBridge(e.getString("text"), e.optInt("ms"))
            }
            Programs.pause(BRIDGE_TEST_MS) { cancelled() || Programs.exitCode(p) != null }
            val code = Programs.exitCode(p)
            end(p)
            Thread.sleep(100)
            found.toList().ifEmpty { if (code != null && code != 0) null else emptyList() }
        } catch (_: IOException) {
            null
        } finally {
            file.delete()
        }
    }

    private val torScoreStore by lazy {
        com.muvixo.oryvexvpn.tor.TorBridgeScoreStore(File(torDir, "bridge-scores.json"))
    }

    private fun smartPool(): com.muvixo.oryvexvpn.tor.TorBridgeRefresh.Pool {
        val allowNet = Store(context).torAutoRefreshBridges
        val curated = com.muvixo.oryvexvpn.tor.TorBridgeRefresh.loadBestPool(context, allowNetwork = allowNet)
        val own = com.muvixo.oryvexvpn.tor.TorBridgeRefresh.parseText(ownBridges.joinToString("\n"))
        val shippedPool = com.muvixo.oryvexvpn.tor.TorBridgeRefresh.parseText(
            (shipped("webtunnel") + shipped("obfs4") + shipped("snowflake")).joinToString("\n")
        )
        return com.muvixo.oryvexvpn.tor.TorBridgeRefresh.merge(own, curated, shippedPool)
    }

    private fun bridgesToTest(): List<String> {
        val pool = smartPool()
        val netKey = NetworkCode.of(context) ?: "default"
        val rankedWt = torScoreStore.rank(netKey, pool.webtunnel)
        val rankedObfs = torScoreStore.rank(netKey, pool.obfs4)
        return (rankedWt.take(16) + rankedObfs.take(6)).distinct()
    }

    private fun linesFor(way: TorWay, cancelled: () -> Boolean): List<String> {
        val pool = smartPool()
        val netKey = NetworkCode.of(context) ?: "default"
        return when (way) {
            TorWay.Direct -> emptyList()
            TorWay.Snowflake -> {
                val list = torScoreStore.rank(netKey, pool.snowflake)
                list.ifEmpty { listOf(com.muvixo.oryvexvpn.tor.TorBridgeRefresh.SNOWFLAKE_AMP_FALLBACK) }.take(2)
            }
            TorWay.Meek -> (ownBridges + shipped("meek")).filter { it.startsWith("meek_lite ") }.take(1)
            TorWay.Bridges -> {
                val waves = com.muvixo.oryvexvpn.tor.TorWavePlan.buildWaves(pool, torScoreStore, netKey)
                val wave1 = waves.firstOrNull()?.bridges.orEmpty()
                if (wave1.isNotEmpty()) wave1 else (testBridges(cancelled)?.map { it.line }?.take(BRIDGES_WANTED) ?: bridgesToTest().take(BRIDGES_UNTESTED))
            }
        }
    }

    /**
     * Opens Tor. Straight to it, over bridges, over snowflake and over meek are tried side by side,
     * starting with what worked last; the first that really carries traffic stays. Inside another
     * tunnel it goes straight.
     */
    fun openTor(country: String, o: Options): Opened {
        if (!installed(WayKind.Tor)) throw IOException("this build has no Tor")
        if (o.through != null) return startTor(TorWay.Direct, country, o, TOR_INSIDE_MS)
        val last = runCatching { TorWay.valueOf(state().optString("last")) }.getOrNull()
        if (!o.cancelled()) {
            VpnState.progressDetail(context.getString(R.string.progress_tor_prescan_racing))
        }
        val results = LinkedBlockingQueue<Any>()
        val won = java.util.concurrent.atomic.AtomicBoolean()
        val failed = java.util.concurrent.atomic.AtomicInteger()
        val over = { won.get() || o.cancelled() }
        val until = System.currentTimeMillis() + TOR_READY_MS
        for (way in TorWay.entries) {
            Thread {
                val baseDelay = when (way) {
                    TorWay.Direct, TorWay.Bridges -> 0L
                    TorWay.Snowflake -> 2_500L
                    TorWay.Meek -> 9_000L
                }
                val wait = if (last == null || way == last) baseDelay else minOf(4_000L, TOR_LAST_ALONE_MS) + baseDelay
                // Doesn't wait once one of them is out.
                Programs.pause(wait) { over() || failed.get() > 0 }
                try {
                    if (over()) throw IOException("not needed")
                    val mine = Options(through = null, inside = null, apart = o.apart, progress = o.progress, cancelled = { over() }, allowWarpFallback = o.allowWarpFallback)
                    val opened = if (way == TorWay.Bridges) {
                        startTorBridgeWaves(country, mine, until)
                    } else {
                        startTor(way, country, mine, until - System.currentTimeMillis())
                    }
                    if (won.compareAndSet(false, true)) {
                        saveState { put("last", way.name) }
                        results.offer(opened)
                    } else {
                        opened.stop()
                    }
                } catch (e: Exception) {
                    failed.incrementAndGet()
                    results.offer("${way.name.lowercase()}: ${e.message}")
                }
            }.apply { isDaemon = true }.start()
        }
        val reasons = mutableListOf<String>()
        while (reasons.size < TorWay.entries.size) {
            if (o.cancelled()) {
                won.set(true)
                throw IOException("cancelled")
            }
            when (val r = results.poll(200, TimeUnit.MILLISECONDS)) {
                is Opened -> return r
                is String -> reasons += r
            }
        }
        // Automatic WARP fallback bootstrap only when explicitly permitted (Pro/Auto relay).
        if (!o.cancelled() && o.allowWarpFallback && WarpRunner.isAvailable(context)) {
            note("Tor: direct & bridge transports failed; bootstrapping Tor automatically through local WARP SOCKS5 fallback")
            val warp = WarpRunner(context, File(context.filesDir, "warp-tor-fallback.log"))
            try {
                val outer = warp.openApart(o.cancelled)
                try {
                    val viaOpts = Options(through = outer.port, inside = "warp-fallback", apart = o.apart, progress = o.progress, cancelled = o.cancelled)
                    val inner = startTor(TorWay.Direct, country, viaOpts, TOR_INSIDE_MS)
                    note("Tor: bootstrapped cleanly through WARP fallback (SOCKS ${inner.port})")
                    return Opened(inner.port, check = { inner.alive && outer.alive }) {
                        inner.stop()
                        outer.stop()
                    }
                } catch (e: Exception) {
                    outer.stop()
                    reasons += "warp-fallback: ${e.message}"
                }
            } catch (e: Exception) {
                warp.stop()
                reasons += "warp-fallback: ${e.message}"
            }
        }
        throw IOException("Tor could not connect on this network (${reasons.joinToString("; ")})")
    }

    /**
     * Multi-wave bridge racing on Android:
     * 1. Parallel reachability pre-scan of WebTunnel/obfs4 candidates (3.5s cap)
     * 2. Per-network score ranking + 30-min cooldown via TorBridgeScoreStore
     * 3. Sequential Waves 1..5 with mixed transports (WebTunnel + obfs4 + Snowflake AMP-cache)
     * 4. Automatic TLS ClientHello fragmentation via TorFragmentProxy when WebTunnel is present
     */
    private fun startTorBridgeWaves(country: String, o: Options, deadline: Long): Opened {
        val pool = smartPool()
        val netKey = NetworkCode.of(context) ?: "default"
        val scanTargets = pool.webtunnel + pool.obfs4
        if (scanTargets.isNotEmpty() && !o.cancelled()) {
            val probeCount = minOf(com.muvixo.oryvexvpn.tor.TorBridgePreScan.MAX_PROBE, scanTargets.size)
            VpnState.progressDetail(context.getString(R.string.progress_tor_prescan_bridges, PersianDigits.format("$probeCount")))
            val live = com.muvixo.oryvexvpn.tor.TorBridgePreScan.scan(scanTargets, o.cancelled)
            if (o.cancelled()) throw IOException("cancelled")
            if (live.isNotEmpty()) {
                val sorted = live.entries.sortedBy { it.value }
                note("Tor: pre-scan found ${live.size}/$probeCount reachable bridge(s) (best ${sorted.first().value}ms)")
                sorted.take(8).forEach { (line, ms) -> torScoreStore.recordSuccess(netKey, line, ms) }
            }
        }
        if (o.cancelled()) throw IOException("cancelled")
        val waves = com.muvixo.oryvexvpn.tor.TorWavePlan.buildWaves(pool, torScoreStore, netKey).filter { it.bridges.isNotEmpty() }
        if (waves.isEmpty()) return startTor(TorWay.Bridges, country, o, (deadline - System.currentTimeMillis()).coerceAtLeast(15_000L))
        var lastError: Exception? = null
        for ((idx, wave) in waves.withIndex()) {
            if (o.cancelled() || System.currentTimeMillis() >= deadline) break
            val remaining = deadline - System.currentTimeMillis()
            val waveBudget = if (idx == waves.lastIndex) remaining else minOf(remaining, if (idx == 0) 16_000L else 18_000L)
            if (waveBudget < 8_000L) break
            note("Tor: wave ${wave.waveNumber}/${waves.size} — racing ${wave.bridges.size} bridge(s) (WebTunnel=${wave.webtunnel.size}, obfs4=${wave.obfs4.size}, Snowflake=${wave.snowflake.size})")
            VpnState.progressDetail(context.getString(R.string.progress_tor_wave, PersianDigits.format("${wave.waveNumber}"), PersianDigits.format("${waves.size}"), PersianDigits.format("${wave.bridges.size}")))
            try {
                return startTor(TorWay.Bridges, country, o, waveBudget, explicitBridges = wave.bridges, waveNumber = wave.waveNumber)
            } catch (e: Exception) {
                lastError = e
                if (!o.cancelled()) {
                    note("Tor: wave ${wave.waveNumber}/${waves.size} did not bootstrap (${e.message})")
                }
            }
        }
        throw lastError ?: IOException("no bridge wave bootstrapped")
    }

    private fun startTor(way: TorWay, country: String, o: Options, timeoutMs: Long, explicitBridges: List<String>? = null, waveNumber: Int? = null): Opened {
        val bridges = explicitBridges ?: linesFor(way, o.cancelled)
        if (o.cancelled()) throw IOException("cancelled")
        if (way != TorWay.Direct && bridges.isEmpty()) throw IOException("no bridge answered")
        val port = Programs.freePort()
        // One folder belongs to one running Tor.
        val data = File(if (o.apart != null) File(torDir, o.apart) else torDir, if (o.through != null) "inside-${o.inside ?: "tunnel"}" else way.name.lowercase())
        data.mkdirs()
        data.setReadable(false, false)
        data.setReadable(true, true)
        val store = Store(context)
        val netKey = NetworkCode.of(context) ?: "default"
        var fragProxy: com.muvixo.oryvexvpn.tor.TorFragmentProxy? = null
        val effectiveThrough = if (o.through == null && way == TorWay.Bridges && store.torTlsFragmentEnabled && bridges.any { it.startsWith("webtunnel ") }) {
            runCatching {
                com.muvixo.oryvexvpn.tor.TorFragmentProxy().also { it.start(); fragProxy = it }.port
            }.getOrNull()
        } else {
            o.through
        }
        val file = File(data, "oryvex.torrc")
        file.writeText(Tor.torrc(port, data.path, geoip()?.path, country, effectiveThrough, bridges, lyrebird.path, android.os.Process.myPid()))
        val how = when {
            o.through != null -> "inside the tunnel"
            way == TorWay.Direct -> "straight"
            way == TorWay.Bridges -> "over ${bridges.size} bridge(s)"
            else -> "over ${way.name.lowercase()}"
        }
        val wayLabel = when {
            o.through != null -> "via ${o.inside ?: "relay"}"
            way == TorWay.Direct -> "Direct"
            way == TorWay.Bridges -> if (waveNumber != null) "Wave $waveNumber" else "Bridges (${bridges.size})"
            else -> way.name
        }
        note("Tor: connecting $how${if (country.isNotEmpty()) ", leaving from $country" else ""}")
        if (!o.cancelled()) VpnState.progressDetail("Tor ($wayLabel): connecting…")
        var percent = 0
        var problem = ""
        val tag = "tor ${way.name.lowercase()}"
        val p = run(listOf(torExe.path, "-f", file.path, "--defaults-torrc", "none-here", "--ignore-missing-torrc"), mapOf("LD_LIBRARY_PATH" to libs.path)) { line ->
            val text = line.replace(Regex("^\\w{3} \\d+ [\\d:.]+ "), "")
            val btMatch = Regex("Bootstrapped (\\d+)%(?: \\([^)]+\\):\\s*(.+))?").find(text)
            val at = btMatch?.groupValues?.get(1)?.toIntOrNull()
            if (at != null) {
                percent = at
                val stage = btMatch.groupValues.getOrNull(2)?.trim().orEmpty()
                if (!o.cancelled()) {
                    o.progress(R.string.progress_tor, "$at")
                    VpnState.progressDetail(if (stage.isNotEmpty()) "Tor ($wayLabel): $at% — $stage" else "Tor ($wayLabel): $at%")
                }
                if (at % 25 == 0 || at == 15) note("[$tag] ${text.replace(Regex("^\\[\\w+\\] "), "")}")
            } else if (text.startsWith("[warn]") || text.startsWith("[err]")) {
                problem = text.replace(Regex("^\\[\\w+\\] "), "")
                note("[$tag] $problem")
            }
        }
        val t0 = System.currentTimeMillis()
        val until = t0 + timeoutMs
        while (System.currentTimeMillis() < until && !o.cancelled() && Programs.exitCode(p) == null) {
            if (percent == 100 && Net.pingThroughSocks(port, 10_000)) {
                val rtt = (System.currentTimeMillis() - t0).toInt().coerceAtLeast(50)
                bridges.take(4).forEach { torScoreStore.recordSuccess(netKey, it, rtt) }
                return Opened(port, p) {
                    end(p)
                    runCatching { fragProxy?.close() }
                }
            }
            Thread.sleep(250)
        }
        if (!o.cancelled()) {
            bridges.take(4).forEach { torScoreStore.recordFailure(netKey, it) }
        }
        val ended = Programs.exitCode(p) != null
        end(p)
        runCatching { fragProxy?.close() }
        throw IOException(if (o.cancelled()) "cancelled" else if (ended) "stopped${if (problem.isNotEmpty()) " (${problem.take(160)})" else ""}" else "stuck at $percent%")
    }

    /** Which country each relay is in, for choosing where to leave from; copied out of the APK once a version. */
    private fun geoip(): File? = synchronized(STATE_LOCK) {
        val file = File(torDir, "geoip-${BuildConfig.VERSION_CODE}")
        if (file.length() > 0) return file
        runCatching {
            torDir.mkdirs()
            torDir.listFiles { f -> f.name.startsWith("geoip-") }?.forEach { it.delete() }
            val part = File(torDir, "part-geoip")
            context.assets.open("tor/geoip").use { input -> part.outputStream().use { input.copyTo(it) } }
            part.renameTo(file)
        }.onFailure { Log.w("OryvexVPN", "geoip", it) }
        file.takeIf { it.length() > 0 }
    }

    companion object {
        private val STATE_LOCK = Any()
        private val LANTERN_LOCK = Any()

        /** The Lantern core running now, if any (see runLantern). */
        @Volatile
        private var lantern: Process? = null
        /** Whether that one only asks for Lantern's countries (--list). */
        private var lanternListing = false
        private const val READY_MS = 75_000L
        private const val PLACES_MS = 25_000L

        /** Lantern fetches its servers first, which can take a while on a filtered line. */
        private const val LANTERN_READY_MS = 120_000L
        /** How many of Lantern's last lines go to the log when it stops. */
        private const val LANTERN_TAIL = 6
        /** A Go crash's first line: what killed it. */
        private val LANTERN_CRASH = Regex("^(panic:|fatal error:|runtime: |SIGSEGV|signal )")
        private const val PROTON_READY_MS = 130_000L
        private const val LANTERN_PLACES_MS = 95_000L

        /** Tor with its own start, and inside another tunnel. */
        private const val TOR_READY_MS = 150_000L
        private const val TOR_INSIDE_MS = 90_000L

        /** How long the way into Tor that worked last is tried alone. */
        private const val TOR_LAST_ALONE_MS = 12_000L
        private const val BRIDGES_WANTED = 5
        private const val BRIDGES_UNTESTED = 12
        private const val BRIDGE_TEST_MS = 45_000L
        private const val BRIDGES_FRESH_MS = 24 * 3_600_000L
        private const val BRIDGES_URL = "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/tor-bridges.json"

        fun isInstalled(context: Context, kind: WayKind): Boolean {
            val libs = context.applicationInfo.nativeLibraryDir
            return when (kind) {
                WayKind.VeePN, WayKind.OneVPN, WayKind.VpnGate -> File(libs, "libfree.so").exists()
                WayKind.Tor -> File(libs, "libtor.so").exists()
                WayKind.Lantern -> File(libs, "liblantern.so").exists()
                WayKind.Proton -> File(libs, "libproton.so").exists()
                WayKind.Warp -> WarpRunner.isAvailable(context)
                WayKind.Psiphon -> WarpRunner.isAvailable(context) && File(libs, "libpsiphon.so").exists()
                WayKind.Firefox -> FoxCore.isAvailable(context)
                WayKind.OryDrive -> File(libs, "liborydrive.so").exists()
                WayKind.Nimbex -> File(libs, "libnimbex.so").exists()
            }
        }
    }
}

/** Tor's own configuration and bridge lines, without Android in them, so unit tests can check them. */
object Tor {
    private val LINE = Regex("^(obfs4|webtunnel|snowflake|meek_lite) (\\d{1,3}(\\.\\d{1,3}){3}|\\[[0-9a-fA-F:]+\\]):\\d{1,5}( [\\x21-\\x7e]+)+$")

    /** The bridge lines in `text` as Tor takes them; anything else (a setting, a comment) is dropped, since it goes into Tor's own configuration. */
    fun bridgeLines(text: String): List<String> = text.lines().map { it.trim().replace(Regex("^Bridge\\s+", RegexOption.IGNORE_CASE), "") }.filter { LINE.matches(it) }.distinct()

    /** The bridges in the answer of the Tor Project's service. */
    fun suggested(json: String): List<String> {
        val settings = JSONObject(json).optJSONArray("settings") ?: return emptyList()
        val all = (0 until settings.length()).mapNotNull { settings.getJSONObject(it).optJSONObject("bridges")?.optJSONArray("bridge_strings") }
        return bridgeLines(all.flatMap { a -> (0 until a.length()).map { a.getString(it) } }.joinToString("\n"))
    }

    private fun path(p: String) = "\"${p.replace("\"", "").replace('\\', '/')}\""

    /** Tor's settings for one way in. */
    fun torrc(port: Int, data: String, geoip: String?, country: String, through: Int?, bridges: List<String>, lyrebird: String, owner: Int): String = buildList {
        add("SocksPort 127.0.0.1:$port")
        add("DataDirectory ${path(data)}")
        geoip?.let { add("GeoIPFile ${path(it)}") }
        add("ClientOnly 1")
        add("AvoidDiskWrites 1")
        add("UseMicrodescriptors 1")
        add("ConfluxEnabled 1")
        add("CircuitBuildTimeout 15")
        add("LearnCircuitBuildTimeout 0")
        add("KeepalivePeriod 30")
        add("NumEntryGuards 2")
        // Ends by itself when OryvexVPN does.
        add("__OwningControllerProcess $owner")
        add("Log notice stdout")
        if (Regex("^[A-Za-z]{2}$").matches(country)) {
            add("ExitNodes {${country.lowercase()}}")
            add("StrictNodes 1")
        }
        // Tunnels that carry it may let only the web's ports out.
        if (through != null) {
            add("Socks5Proxy 127.0.0.1:$through")
            add("ReachableAddresses *:443,*:80,*:8443,*:8080")
        }
        if (bridges.isNotEmpty()) {
            add("UseBridges 1")
            add("ClientTransportPlugin obfs4,webtunnel,meek_lite,snowflake exec $lyrebird")
            bridges.forEach { add("Bridge $it") }
        }
        add("")
    }.joinToString("\n")
}
