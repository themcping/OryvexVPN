package com.muvixo.oryvexvpn

import android.os.Handler
import android.os.Looper
import java.util.concurrent.CopyOnWriteArraySet

/** The connection's state, shared between the VPN service, UI, and Quick Settings tile. */
object VpnState {
    enum class Status { Stopped, Starting, Running, Stopping }

    /**
     * How to reach the running sing-box, and which outbound tag each server id has in its config.
     * Through a free way, `hops` are the tunnels really opened (outer first), `relayed` says the
     * outer one only carries the other there, `failed` are the relays that didn't answer before it
     * (null is the phone's own line), and `note` is something the dashboard should say about it.
     * `since` is when it came up: the screens may open long after.
     */
    class Session(
        val clash: LocalAccess,
        val proxy: LocalAccess,
        val tags: Map<String, String>,
        val hops: List<Hop> = emptyList(),
        val relayed: Boolean = false,
        val failed: List<Ways.Past> = emptyList(),
        val note: Int? = null,
        val since: Long = System.currentTimeMillis(),
        val initialDelayMs: Int = 0,
        val initialExitCountry: String? = null,
    ) {
        fun idOf(tag: String): String? =
            if (tag == AUTO) AUTO
            else tags.entries.firstOrNull { it.value == tag }?.key
                ?: tags.entries.firstOrNull { BoxConfig.isWarpTag(tag) && BoxConfig.isWarpTag(it.value) }?.key
    }

    private val main = Handler(Looper.getMainLooper())
    private val listeners = CopyOnWriteArraySet<() -> Unit>()

    @Volatile
    var status = Status.Stopped
        private set

    @Volatile
    var error: String? = null
        private set

    @Volatile
    var session: Session? = null

    /** While connecting: what OryvexVPN is doing now (a string resource). */
    @Volatile
    var progress: Int? = null
        private set

    /** What fills in `progress`, and the path being tried, when it is a free way. */
    @Volatile
    var progressArgs: List<String> = emptyList()
        private set

    /** Live dynamic scan stage text shown under the Connect button (e.g., WARP endpoint scan progress). */
    @Volatile
    var progressDetail: String? = null
        private set

    @Volatile
    var trying: List<Hop>? = null
        private set

    fun progress(res: Int?, args: List<String> = emptyList(), hops: List<Hop>? = null) {
        // Ignore stale or late progress callbacks once the VPN is no longer starting (mirrors Windows core.ts).
        if (status != Status.Starting) return
        progress = res
        progressArgs = args
        progressDetail = null
        if (hops != null) trying = hops
        main.post {
            listeners.forEach { runCatching { it() } }
        }
    }

    fun progressDetail(detail: String?) {
        if (status != Status.Starting) return
        progressDetail = detail
        main.post {
            listeners.forEach { runCatching { it() } }
        }
    }

    fun addListener(listener: () -> Unit) {
        listeners += listener
    }

    fun removeListener(listener: () -> Unit) {
        listeners -= listener
    }

    fun set(status: Status, error: String? = null) {
        // Update volatile fields synchronously to prevent rapid double-tap / service start race conditions.
        this.status = status
        this.error = error
        if (status != Status.Starting) {
            progress = null
            progressArgs = emptyList()
            progressDetail = null
            trying = null
        }
        main.post {
            listeners.forEach { runCatching { it() } }
        }
    }
}
