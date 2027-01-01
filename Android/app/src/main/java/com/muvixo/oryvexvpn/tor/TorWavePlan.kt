package com.muvixo.oryvexvpn.tor

/**
 * Multi-wave mixed-transport Tor bridge planner (Waves 1..5).
 * Each wave races 8–16 WebTunnel + 3–4 obfs4 + 2 Snowflake bridges in parallel.
 * Responsive bridges from earlier waves are retained while fresh candidates join subsequent waves.
 */
object TorWavePlan {

    data class Wave(
        val waveNumber: Int,
        val webtunnel: List<String>,
        val obfs4: List<String>,
        val snowflake: List<String>,
    ) {
        val bridges: List<String> get() = webtunnel + obfs4 + snowflake
    }

    private data class Quota(val wt: Int, val obfs4: Int, val sf: Int)

    private val WAVE_QUOTAS = listOf(
        Quota(wt = 8, obfs4 = 3, sf = 2),   // Wave 1: fast proven winners
        Quota(wt = 10, obfs4 = 3, sf = 2),  // Wave 2: expanded mix
        Quota(wt = 12, obfs4 = 4, sf = 2),  // Wave 3: broader WebTunnel + obfs4
        Quota(wt = 14, obfs4 = 4, sf = 2),  // Wave 4: deep sweep
        Quota(wt = 16, obfs4 = 4, sf = 2),  // Wave 5: maximum parallel wave
    )

    fun buildWaves(
        pool: TorBridgeRefresh.Pool,
        scoreStore: TorBridgeScoreStore? = null,
        networkKey: String = "default",
        responsiveKeep: Set<String> = emptySet(),
        nowMs: Long = System.currentTimeMillis(),
    ): List<Wave> {
        val wtRanked = scoreStore?.rank(networkKey, pool.webtunnel, nowMs) ?: pool.webtunnel
        val obfsRanked = scoreStore?.rank(networkKey, pool.obfs4, nowMs) ?: pool.obfs4
        val sfRanked = scoreStore?.rank(networkKey, pool.snowflake, nowMs) ?: pool.snowflake

        val waves = mutableListOf<Wave>()
        var wtOffset = 0
        var obfsOffset = 0
        var sfOffset = 0

        for ((idx, q) in WAVE_QUOTAS.withIndex()) {
            val wtKeep = wtRanked.filter { it in responsiveKeep }
            val obfsKeep = obfsRanked.filter { it in responsiveKeep }
            val sfKeep = sfRanked.filter { it in responsiveKeep }

            val wtFresh = sliceWrap(wtRanked.filter { it !in responsiveKeep }, wtOffset, (q.wt - wtKeep.size).coerceAtLeast(0))
            val obfsFresh = sliceWrap(obfsRanked.filter { it !in responsiveKeep }, obfsOffset, (q.obfs4 - obfsKeep.size).coerceAtLeast(0))
            val sfFresh = sliceWrap(sfRanked.filter { it !in responsiveKeep }, sfOffset, (q.sf - sfKeep.size).coerceAtLeast(0))

            wtOffset += wtFresh.size
            obfsOffset += obfsFresh.size
            sfOffset += sfFresh.size

            val wave = Wave(
                waveNumber = idx + 1,
                webtunnel = (wtKeep + wtFresh).distinct().take(q.wt),
                obfs4 = (obfsKeep + obfsFresh).distinct().take(q.obfs4),
                snowflake = (sfKeep + sfFresh).distinct().take(q.sf),
            )
            if (wave.bridges.isNotEmpty()) waves += wave
        }
        return waves
    }

    private fun sliceWrap(list: List<String>, offset: Int, count: Int): List<String> {
        if (list.isEmpty() || count <= 0) return emptyList()
        val take = minOf(count, list.size)
        val out = ArrayList<String>(take)
        for (i in 0 until take) {
            out += list[(offset + i) % list.size]
        }
        return out
    }
}
