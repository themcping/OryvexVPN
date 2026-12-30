package com.muvixo.oryvexvpn

import java.util.Locale

/** Localized digit & unit formatter for Android UI (pings, timers, speeds, counters). */
object PersianDigits {
    private val FA_DIGITS = charArrayOf('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹')

    fun isPersian(): Boolean = Locale.getDefault().language.equals("fa", ignoreCase = true)

    fun format(value: Any, forceFa: Boolean = isPersian()): String {
        val raw = value.toString()
        if (!forceFa) return raw
        val sb = StringBuilder(raw.length)
        for (c in raw) {
            if (c in '0'..'9') sb.append(FA_DIGITS[c - '0']) else sb.append(c)
        }
        return sb.toString()
    }

    fun formatMs(ms: Int, forceFa: Boolean = isPersian()): String {
        val lang = Locale.getDefault().language.lowercase(Locale.US)
        return when {
            forceFa || lang == "fa" -> "${format(ms, true)} میلی‌ثانیه"
            lang == "ru" -> "$ms мс"
            lang == "zh" -> "$ms 毫秒"
            else -> "${ms}ms"
        }
    }
}
