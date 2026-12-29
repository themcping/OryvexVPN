package io.github.m4hdisa.bridge

import java.util.Locale

/** Localized Persian digit formatter for Android UI (pings, timers, speeds, counters). */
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

    fun formatMs(ms: Int, forceFa: Boolean = isPersian()): String =
        if (forceFa) "${format(ms, true)} میلی‌ثانیه" else "${ms}ms"
}
