package com.muvixo.oryvexvpn

import com.muvixo.oryvexvpn.tor.TlsRecordSplitter
import com.muvixo.oryvexvpn.tor.TorBridgeRefresh
import com.muvixo.oryvexvpn.tor.TorBridgeScoreStore
import com.muvixo.oryvexvpn.tor.TorWavePlan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TorEngineTest {

    @Test
    fun parseJsonAndTextPreservesAmpCacheAndDeduplicates() {
        val json = """
            {
              "settings": [
                {
                  "bridges": {
                    "type": "webtunnel",
                    "source": "oryvex-curated",
                    "bridge_strings": [
                      "webtunnel [2001:db8::1]:443 AE436F0E55D0F2010A6BBDAA75F5FA3F01F11808 url=https://a.example/x ver=0.0.5",
                      "webtunnel [2001:db8::2]:443 ae436f0e55d0f2010a6bbdaa75f5fa3f01f11808 url=https://b.example/y ver=0.0.5"
                    ]
                  }
                },
                {
                  "bridges": {
                    "type": "snowflake",
                    "source": "oryvex-curated",
                    "bridge_strings": [
                      "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org front=www.phpmyadmin.net utls-imitate=hellorandomizedalpn",
                      "${TorBridgeRefresh.SNOWFLAKE_AMP_FALLBACK}"
                    ]
                  }
                }
              ]
            }
        """.trimIndent()

        val parsed = TorBridgeRefresh.parseJson(json)
        assertEquals(1, parsed.webtunnel.size)
        assertEquals(2, parsed.snowflake.size)
        assertTrue(parsed.snowflake.any { "fronts=www.phpmyadmin.net" in it })
        assertTrue(parsed.snowflake.any { "ampcache=https://cdn.ampproject.org/" in it && "front=www.google.com" in it })

        val txt = """
            # OryvexVPN curated Tor bridges
            obfs4 45.86.86.229:8443 BA082BE2F93F034C56BBAFC4B07778A153718724 cert=ABC iat-mode=0 # trailing comment
        """.trimIndent()
        val parsedTxt = TorBridgeRefresh.parseText(txt)
        assertEquals(1, parsedTxt.obfs4.size)
        assertFalse(parsedTxt.obfs4[0].contains("#"))
    }

    @Test
    fun wavePlanSelectsMixedTransportsAndRespectsCooldown() {
        val tmp = File.createTempFile("oryvex-tor-scores", ".json").apply { deleteOnExit() }
        val store = TorBridgeScoreStore(tmp)
        val wt = (1..20).map { i ->
            val fp = "%040x".format(i)
            "webtunnel [2001:db8::$i]:443 $fp url=https://wt$i.example/p ver=0.0.5"
        }
        val obfs = (1..8).map { i ->
            val fp = "%040x".format(100 + i)
            "obfs4 1.2.3.$i:443 $fp cert=CERT$i iat-mode=0"
        }
        val sf = listOf(
            "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org fronts=www.phpmyadmin.net",
            TorBridgeRefresh.SNOWFLAKE_AMP_FALLBACK,
        )
        val now = 1_000_000L
        // 2 consecutive failures put wt[0] into 30-min cooldown
        store.recordFailure("isp1", wt[0], now)
        assertFalse(store.isInCooldown("isp1", wt[0], now))
        store.recordFailure("isp1", wt[0], now)
        assertTrue(store.isInCooldown("isp1", wt[0], now))

        val waves = TorWavePlan.buildWaves(TorBridgeRefresh.Pool(wt, obfs, sf), store, "isp1", nowMs = now)
        assertEquals(5, waves.size)
        assertEquals(8, waves[0].webtunnel.size)
        assertEquals(3, waves[0].obfs4.size)
        assertEquals(2, waves[0].snowflake.size)
        assertFalse(wt[0] in waves[0].webtunnel)
    }

    @Test
    fun tlsRecordSplitterFragmentsClientHello() {
        val body = ByteArray(100) { (it and 0xFF).toByte() }
        val record = byteArrayOf(0x16, 0x03, 0x01, 0x00, 100) + body
        val frags = TlsRecordSplitter.splitClientHello(record, chunkSize = 20)
        assertEquals(5, frags.size)
        for (f in frags) {
            assertEquals(0x16.toByte(), f[0])
            assertEquals(25, f.size)
        }
    }

    @Test
    fun endpointCacheStoreRanksAndPrunes() {
        val tmp = File.createTempFile("oryvex-ep-cache", ".json").apply { deleteOnExit() }
        val cache = EndpointCacheStore(tmp)
        cache.recordSuccess("mci", "162.159.192.1:2408", "H2V4", 95)
        cache.recordSuccess("mci", "188.114.96.1:2408", "H3", 45)
        val best = cache.bestFor("mci")
        assertEquals(2, best.size)
        assertEquals("188.114.96.1:2408", best[0].endpoint)
        assertEquals(5, OryvexDirectEngine.xhopeEndpoints("162.159.192.1:2408").size)
    }
}
