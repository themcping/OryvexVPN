package com.muvixo.oryvexvpn

import org.json.JSONObject
import java.net.URLDecoder

/**
 * Resolves a server's ISO-3166 alpha-2 country code immediately upon fetch/parse from:
 *  1) Flag emoji ("🇩🇪 Germany"),
 *  2) Country or city names in English, Persian, Russian, or Simplified Chinese,
 *  3) Standalone uppercase 2-letter ISO codes ("DE-1", "NL | Reality"),
 *  4) URI fragment / VMess remark (`ps`) / hostname ccTLD fallback (e.g. `.de`, `.nl`).
 * Once connected, the verified exit country (`server.exit`) takes precedence.
 */
object Regions {
    private val NAMES: List<Pair<String, String>> = listOf(
        "DE" to "germany|deutschland|frankfurt|berlin|falkenstein|nuremberg|nürnberg|munich|münchen|آلمان|فرانکفورت|برلین|германия|франкфурт|德国|法兰克福",
        "NL" to "netherlands|holland|amsterdam|rotterdam|هلند|آمستردام|нидерланды|амстердам|荷兰|阿姆斯特丹",
        "FI" to "finland|helsinki|فنلاند|هلسینکی|финляндия|хельсинки|芬兰|赫尔辛基",
        "FR" to "france|paris|marseille|strasbourg|فرانسه|پاریس|франция|париж|法国|巴黎",
        "GB" to "united kingdom|england|london|britain|manchester|انگلیس|انگلستان|لندن|بریتانیا|великобритания|лондон|英国|伦敦",
        "US" to "united states|usa|america|new york|los angeles|chicago|dallas|miami|seattle|san jose|ashburn|atlanta|phoenix|silicon valley|آمریکا|امریکا|نیویورک|سیاستل|сша|нью-йорк|美国|洛杉矶|纽约|西雅图",
        "CA" to "canada|toronto|montreal|vancouver|کانادا|تورنتو|مونترال|канада|торонто|加拿大|多伦多",
        "TR" to "turkey|türkiye|turkiye|istanbul|ankara|izmir|ترکیه|استانبول|турция|стамбул|土耳其|伊斯坦布尔",
        "SE" to "sweden|stockholm|سوئد|استکهلم|швеция|стокгольм|瑞典|斯德哥尔摩",
        "CH" to "switzerland|zurich|zürich|geneva|سوئیس|زوریخ|швейцария|цюрих|瑞士|苏黎世",
        "AT" to "austria|vienna|wien|اتریش|وین|австрия|вена|奥地利|维也纳",
        "PL" to "poland|warsaw|لهستان|ورشو|польша|варшава|波兰|华沙",
        "SG" to "singapore|سنگاپور|сингапур|新加坡",
        "JP" to "japan|tokyo|osaka|ژاپن|توکیو|япония|токио|日本|东京|大阪",
        "HK" to "hong kong|hongkong|هنگ‌کنگ|هنگ کنگ|гонконг|香港",
        "TW" to "taiwan|taipei|تایوان|тайвань|台湾|台北",
        "AE" to "united arab emirates|uae|dubai|امارات|دبی|دوبی|оаэ|дубай|阿联酋|迪拜",
        "IT" to "italy|milan|milano|rome|ایتالیا|میلان|италия|милан|意大利|米兰",
        "ES" to "spain|madrid|barcelona|اسپانیا|مادرید|испания|мадрид|西班牙|马德里",
        "NO" to "norway|oslo|نروژ|اسلو|норвегия|осло|挪威|奥斯陆",
        "DK" to "denmark|copenhagen|دانمارک|کپنهاگ|дания|копенгаген|丹麦|哥本哈根",
        "AU" to "australia|sydney|melbourne|استرالیا|سیدنی|австралия|сидней|澳大利亚|悉尼",
        "KR" to "korea|seoul|کره|سئول|корея|сеул|韩国|首尔",
        "IN" to "india|mumbai|bangalore|delhi|هند|بمبئی|индия|мумбаи|印度|孟买",
        "BR" to "brazil|sao paulo|são paulo|برزیل|бразилия|巴西",
        "RU" to "russia|moscow|saint petersburg|روسیه|مسکو|россия|москва|俄罗斯|莫斯科",
        "UA" to "ukraine|kyiv|kiev|اوکراین|украина|乌克兰",
        "RO" to "romania|bucharest|رومانی|румыния|罗马尼亚",
        "BG" to "bulgaria|sofia|بلغارستان|болгария|保加利亚",
        "CZ" to "czech|prague|چک|پراگ|чехия|прага|捷克|布拉格",
        "HU" to "hungary|budapest|مجارستان|венгрия|匈牙利",
        "IE" to "ireland|dublin|ایرلند|دوبلین|ирландия|дублин|爱尔兰|都柏林",
        "BE" to "belgium|brussels|بلژیک|بروکسل|бельгия|брюссель|比利时|布鲁塞尔",
        "PT" to "portugal|lisbon|پرتغال|лиссабон|португалия|葡萄牙",
        "GR" to "greece|athens|یونان|آتن|греция|афины|希腊|雅典",
        "EE" to "estonia|tallinn|استونی|эстония|爱沙尼亚",
        "LV" to "latvia|riga|لتونی|латвия|拉脱维亚",
        "LT" to "lithuania|vilnius|لیتوانی|литва|立陶宛",
        "SK" to "slovakia|bratislava|اسلواکی|словакия|斯洛伐克",
        "HR" to "croatia|zagreb|کرواسی|хорватия|克罗地亚",
        "RS" to "serbia|belgrade|صربستان|сербия|塞尔维亚",
        "AL" to "albania|tirana|آلبانی|албания|阿尔巴尼亚",
        "MD" to "moldova|chisinau|مولداوی|молдова|摩尔多瓦",
        "NZ" to "new zealand|auckland|نیوزیلند|новая зеландия|新西兰",
        "MX" to "mexico|مکزیک|мексика|墨西哥",
        "CL" to "chile|santiago|شیلی|чили|智利",
        "CO" to "colombia|bogota|کلمبیا|колумбия|哥伦比亚",
        "PE" to "peru|lima|پرو|перу|秘鲁",
        "ID" to "indonesia|jakarta|اندونزی|индонезия|印度尼西亚",
        "MY" to "malaysia|kuala lumpur|مالزی|малайзия|马来西亚",
        "TH" to "thailand|bangkok|تایلند|таиланд|泰国|曼谷",
        "PH" to "philippines|manila|فیلیپین|филиппины|菲律宾",
        "IL" to "israel|tel aviv|اسرائیل|израиль|以色列",
        "ZA" to "south africa|johannesburg|آفریقای جنوبی|юар|南非",
        "AM" to "armenia|yerevan|ارمنستان|армения|亚美尼亚",
        "GE" to "georgia|tbilisi|گرجستان|грузия|格鲁吉亚",
        "KZ" to "kazakhstan|almaty|قزاقستان|казахстан|哈萨克斯坦",
        "LU" to "luxembourg|لوکزامبورگ|люксембург|卢森堡",
        "IS" to "iceland|reykjavik|ایسلند|исландия|冰岛",
    )

    private val CODES = NAMES.map { it.first }.toSet() + setOf("UK")
    private val WORDS = NAMES.map { (code, words) ->
        val tokens = words.split('|')
        val cjk = tokens.filter { tok -> tok.any { ch -> ch in '\u4E00'..'\u9FFF' } }
        val nonCjk = tokens.filterNot { tok -> tok.any { ch -> ch in '\u4E00'..'\u9FFF' } }
        val parts = buildList {
            if (nonCjk.isNotEmpty()) add("(^|[^\\p{L}])(${nonCjk.joinToString("|")})($|[^\\p{L}])")
            if (cjk.isNotEmpty()) add("(${cjk.joinToString("|")})")
        }
        code to Regex("(?i)" + parts.joinToString("|"))
    }
    private val TLD_CODES = setOf(
        "DE", "NL", "FI", "FR", "UK", "GB", "US", "CA", "TR", "SE", "CH", "AT", "PL", "SG", "JP",
        "HK", "TW", "AE", "IT", "ES", "NO", "DK", "AU", "KR", "IN", "BR", "RU", "UA", "RO", "BG",
        "CZ", "HU", "IE", "BE", "PT", "GR", "EE", "LV", "LT", "SK", "HR", "RS", "AL", "MD", "NZ",
        "MX", "CL", "CO", "PE", "ID", "MY", "TH", "PH", "IL", "ZA", "AM", "GE", "KZ", "LU", "IS",
    )

    fun guess(name: String): String? {
        if (name.isBlank()) return null
        flagIn(name)?.let { return it }
        WORDS.firstOrNull { it.second.containsMatchIn(name) }?.let { return it.first }
        // A capital two-letter code on its own: "DE-1", "NL | Reality", "[US]".
        Regex("(^|[^A-Za-z])([A-Z]{2})($|[^A-Za-z])")
            .findAll(name)
            .map { it.groupValues[2] }
            .firstOrNull { it in CODES }
            ?.let { return if (it == "UK") "GB" else it }
        return null
    }

    /**
     * Resolves country directly from a raw proxy share link (remark `#fragment`, VMess JSON `ps`,
     * or hostname ccTLD) so public configs show their country & flag immediately before connecting.
     */
    fun guessFromLink(link: String): String? {
        val trimmed = link.trim()
        if (trimmed.isEmpty()) return null
        if (trimmed.startsWith("vmess://", ignoreCase = true)) {
            runCatching {
                val raw = Base64Text.decode(trimmed.substring("vmess://".length).substringBefore('#'))
                val obj = JSONObject(raw)
                val ps = obj.optString("ps")
                guess(ps)?.let { return it }
                val add = obj.optString("add")
                guessFromHost(add)?.let { return it }
            }
        }
        val hashIdx = trimmed.indexOf('#')
        if (hashIdx >= 0 && hashIdx + 1 < trimmed.length) {
            val frag = trimmed.substring(hashIdx + 1)
            val decoded = runCatching { URLDecoder.decode(frag, "UTF-8") }.getOrDefault(frag)
            guess(decoded)?.let { return it }
        }
        // Hostname ccTLD or embedded country token fallback (e.g. de1.example.com, node.nl)
        val afterScheme = trimmed.substringAfter("://", "").substringBefore('#').substringBefore('?')
        val hostPart = afterScheme.substringAfterLast('@').substringBefore('/').substringBefore(':')
        return guessFromHost(hostPart)
    }

    fun guessFromHost(host: String): String? {
        val clean = host.trim().trim('[', ']').lowercase()
        if (clean.isEmpty() || Regex("^[0-9.:]+$").matches(clean)) return null
        val tld = clean.substringAfterLast('.', "").uppercase()
        if (tld in TLD_CODES) return if (tld == "UK") "GB" else tld
        // Common server prefix patterns like de1.domain.com, nl-02.domain.com
        val firstLabel = clean.substringBefore('.')
        val prefix = Regex("^([a-z]{2})(?:[-_]?\\d+)$").find(firstLabel)?.groupValues?.get(1)?.uppercase()
        if (prefix != null && prefix in CODES) return if (prefix == "UK") "GB" else prefix
        return null
    }

    /** The first flag emoji: two regional indicator letters. */
    private fun flagIn(name: String): String? {
        val points = name.codePoints().toArray()
        for (i in 0 until points.size - 1) {
            val a = points[i] - 0x1F1E6
            val b = points[i + 1] - 0x1F1E6
            // Iran's flag is never shown, so it says nothing here either.
            if (a in 0..25 && b in 0..25) return "${'A' + a}${'A' + b}".takeIf { it != "IR" }
        }
        return null
    }
}
