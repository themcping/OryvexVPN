package com.muvixo.oryvexvpn

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * 2-layer log translator for Android:
 *  1) Instant offline regex/dictionary translation for common VPN/core log lines.
 *  2) Async multi-API free online fallback (Google GTX -> MyMemory -> Lingva) with caching.
 */
object LogTranslator {
    private val cache = ConcurrentHashMap<String, String>()
    private const val MAX_CACHE = 600

    private data class Rule(val regex: Regex, val fa: (MatchResult) -> String, val ru: (MatchResult) -> String, val zh: (MatchResult) -> String)

    private val rules: List<Rule> = listOf(
        Rule(
            Regex("inbound connection from (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال ورودی از ${it.groupValues[1]}" },
            { "Входящее подключение от ${it.groupValues[1]}" },
            { "入站连接来自 ${it.groupValues[1]}" },
        ),
        Rule(
            Regex("inbound connection to (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال ورودی به ${it.groupValues[1]}" },
            { "Входящее подключение к ${it.groupValues[1]}" },
            { "入站连接目标 ${it.groupValues[1]}" },
        ),
        Rule(
            Regex("outbound connection to (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال خروجی به ${it.groupValues[1]}" },
            { "Исходящее подключение к ${it.groupValues[1]}" },
            { "出站连接至 ${it.groupValues[1]}" },
        ),
        Rule(
            Regex("Real connectivity verified on attempt (\\d+)/(\\d+)\\s*\\((\\d+)\\s*ms\\)", RegexOption.IGNORE_CASE),
            { "اتصال واقعی اینترنت در تلاش ${PersianDigits.format(it.groupValues[1], true)}/${PersianDigits.format(it.groupValues[2], true)} تایید شد (${PersianDigits.format(it.groupValues[3], true)} میلی‌ثانیه)" },
            { "Реальное подключение подтверждено с попытки ${it.groupValues[1]}/${it.groupValues[2]} (${it.groupValues[3]} мс)" },
            { "第 ${it.groupValues[1]}/${it.groupValues[2]} 次验证真实连通性成功（${it.groupValues[3]} 毫秒）" },
        ),
        Rule(
            Regex("wg candidate ok\\s+(?:endpoint=)?(\\S+:\\d+)", RegexOption.IGNORE_CASE),
            { "اندپوینت سالم WARP پیدا شد: ${it.groupValues[1]}" },
            { "Найден рабочий эндпоинт WARP: ${it.groupValues[1]}" },
            { "发现可用 WARP 端点：${it.groupValues[1]}" },
        ),
        Rule(
            Regex("using cloudflare edge (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال به لبه کلودفلر ${it.groupValues[1]}" },
            { "Подключение к узлу Cloudflare ${it.groupValues[1]}" },
            { "正在使用 Cloudflare 边缘节点 ${it.groupValues[1]}" },
        ),
        Rule(
            Regex("TLS handshake:\\s*context canceled", RegexOption.IGNORE_CASE),
            { "دست‌دهی TLS لغو شد (قطع موقت مسیر)" },
            { "TLS-рукопожатие отменено" },
            { "TLS 握手已取消" },
        ),
        Rule(
            Regex("connection reset by peer", RegexOption.IGNORE_CASE),
            { "اتصال توسط سرور مقابل ریست شد" },
            { "Соединение сброшено удалённой стороной" },
            { "连接被对端重置" },
        ),
        Rule(
            Regex("connection refused", RegexOption.IGNORE_CASE),
            { "اتصال رد شد (پورت بسته است)" },
            { "В подключении отказано" },
            { "连接被拒绝" },
        ),
        Rule(
            Regex("i/o timeout|context deadline exceeded", RegexOption.IGNORE_CASE),
            { "زمان انتظار اتصال به پایان رسید (Timeout)" },
            { "Превышено время ожидания подключения" },
            { "连接超时" },
        ),
        Rule(
            Regex("no such host", RegexOption.IGNORE_CASE),
            { "نام دامنه پیدا نشد (خطای DNS)" },
            { "Хост не найден (ошибка DNS)" },
            { "找不到主机（DNS 错误）" },
        ),
        Rule(
            Regex("operation was canceled", RegexOption.IGNORE_CASE),
            { "عملیات اتصال لغو شد" },
            { "Операция отменена" },
            { "操作已取消" },
        ),
        Rule(
            Regex("already_running", RegexOption.IGNORE_CASE),
            { "هسته از قبل در حال اجرا است" },
            { "Ядро уже запущено" },
            { "核心已在运行" },
        ),
    )

    fun currentLang(): String {
        val l = Locale.getDefault().language.lowercase(Locale.US)
        return when {
            l == "fa" -> "fa"
            l == "ru" -> "ru"
            l.startsWith("zh") -> "zh"
            else -> "en"
        }
    }

    fun instant(line: String, lang: String = currentLang()): Pair<String, Boolean> {
        if (lang == "en" || line.isBlank()) return line to true
        val key = "$lang:$line"
        cache[key]?.let { return it to true }

        var out = line
        var matched = false
        for (rule in rules) {
            if (rule.regex.containsMatchIn(out)) {
                out = rule.regex.replace(out) { m ->
                    when (lang) {
                        "fa" -> rule.fa(m)
                        "ru" -> rule.ru(m)
                        "zh" -> rule.zh(m)
                        else -> m.value
                    }
                }
                matched = true
            }
        }
        if (matched) {
            if (cache.size >= MAX_CACHE) cache.clear()
            cache[key] = out
        }
        return out to matched
    }

    fun needsRemote(line: String, lang: String = currentLang()): Boolean {
        if (lang == "en") return false
        val stripped = line
            .replace(Regex("\\b\\d{4}[-/]\\d{2}[-/]\\d{2}\\b"), " ")
            .replace(Regex("\\b\\d{1,3}(?:\\.\\d{1,3}){3}(?::\\d+)?\\b"), " ")
            .replace(Regex("https?://\\S+", RegexOption.IGNORE_CASE), " ")
        return Regex("\\b[A-Za-z]{3,}\\b").findAll(stripped).count() >= 2
    }

    suspend fun translateRemote(line: String, lang: String = currentLang()): String = withContext(Dispatchers.IO) {
        if (lang == "en") return@withContext line
        val key = "$lang:$line"
        cache[key]?.let { return@withContext it }

        val tl = if (lang == "zh") "zh-CN" else lang
        val q = URLEncoder.encode(line.take(400), "UTF-8")

        val translated = tryGoogleGtx(tl, q)
            ?: tryMyMemory(tl, q)
            ?: tryLingva("https://lingva.ml/api/v1/en/$tl/$q")
            ?: tryLingva("https://lingva.lunar.icu/api/v1/en/$tl/$q")

        if (!translated.isNullOrBlank()) {
            val finalOut = if (lang == "fa") PersianDigits.format(translated, true) else translated
            if (cache.size >= MAX_CACHE) cache.clear()
            cache[key] = finalOut
            finalOut
        } else {
            line
        }
    }

    private fun httpGet(url: String): String? = runCatching {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 3500
            readTimeout = 4000
            requestMethod = "GET"
            setRequestProperty("User-Agent", "OryvexVPN/1.0")
        }
        try {
            if (conn.responseCode in 200..299) conn.inputStream.bufferedReader().use { it.readText() } else null
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun tryGoogleGtx(tl: String, q: String): String? {
        val body = httpGet("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=$tl&dt=t&q=$q") ?: return null
        return runCatching {
            val arr = JSONArray(body).getJSONArray(0)
            buildString {
                for (i in 0 until arr.length()) {
                    append(arr.getJSONArray(i).optString(0, ""))
                }
            }.trim().ifEmpty { null }
        }.getOrNull()
    }

    private fun tryMyMemory(tl: String, q: String): String? {
        val body = httpGet("https://api.mymemory.translated.net/get?q=$q&langpair=en|$tl") ?: return null
        return runCatching {
            val text = JSONObject(body).optJSONObject("responseData")?.optString("translatedText", "")?.trim().orEmpty()
            if (text.isNotEmpty() && !text.contains("MYMEMORY WARNING", ignoreCase = true)) text else null
        }.getOrNull()
    }

    private fun tryLingva(url: String): String? {
        val body = httpGet(url) ?: return null
        return runCatching {
            JSONObject(body).optString("translation", "").trim().ifEmpty { null }
        }.getOrNull()
    }
}
