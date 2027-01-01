package com.muvixo.oryvexvpn

import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.os.LocaleList
import androidx.appcompat.app.AppCompatDelegate
import java.util.Locale

/**
 * App-locale-aware digit, unit, and Context formatter for Android UI and background services.
 * Strictly honors the user's selected in-app language (via AppCompatDelegate.getApplicationLocales)
 * instead of blindly reading OS Locale.getDefault(), preventing Persian digits from leaking into
 * English/Latin UI or vice versa on all Android versions.
 */
object PersianDigits {
    private val FA_DIGITS = charArrayOf('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹')

    /** Resolves the active in-app Locale, preferring AppCompatDelegate per-app locales over OS default. */
    fun appLocale(context: Context? = null): Locale {
        val appLocales = runCatching { AppCompatDelegate.getApplicationLocales() }.getOrNull()
        if (appLocales != null && !appLocales.isEmpty) {
            appLocales[0]?.let { return it }
        }
        val cfgLocale = context?.resources?.configuration?.let { cfg ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                cfg.locales.takeIf { !it.isEmpty }?.get(0)
            } else {
                @Suppress("DEPRECATION")
                cfg.locale
            }
        }
        return cfgLocale ?: Locale.getDefault()
    }

    /** Returns a Context wrapped with the active in-app Locale so Services/Runners inherit the selected language. */
    fun localizedContext(base: Context): Context {
        val locale = appLocale(base)
        val cfg = Configuration(base.resources.configuration)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            cfg.setLocales(LocaleList(locale))
        } else {
            @Suppress("DEPRECATION")
            cfg.setLocale(locale)
        }
        cfg.setLayoutDirection(locale)
        return base.createConfigurationContext(cfg)
    }

    fun isPersian(context: Context? = null): Boolean =
        appLocale(context).language.equals("fa", ignoreCase = true)

    fun isRtl(context: Context? = null): Boolean {
        val lang = appLocale(context).language.lowercase(Locale.US)
        return lang == "fa" || lang == "ar" || lang == "he" || lang == "ur"
    }

    /** Converts digits to Persian when app language is Persian, or strictly ASCII 0-9 for Latin/other locales. */
    fun format(value: Any, forceFa: Boolean = isPersian()): String {
        val raw = value.toString()
        val sb = StringBuilder(raw.length)
        if (forceFa) {
            for (c in raw) {
                when (c) {
                    in '0'..'9' -> sb.append(FA_DIGITS[c - '0'])
                    in '\u0660'..'\u0669' -> sb.append(FA_DIGITS[c - '\u0660'])
                    else -> sb.append(c)
                }
            }
        } else {
            for (c in raw) {
                when (c) {
                    in '\u06F0'..'\u06F9' -> sb.append(('0'.code + (c.code - 0x06F0)).toChar())
                    in '\u0660'..'\u0669' -> sb.append(('0'.code + (c.code - 0x0660)).toChar())
                    else -> sb.append(c)
                }
            }
        }
        return sb.toString()
    }

    fun format(context: Context, value: Any): String = format(value, isPersian(context))

    fun formatMs(ms: Int, forceFa: Boolean = isPersian()): String {
        val lang = appLocale().language.lowercase(Locale.US)
        return when {
            forceFa || lang == "fa" -> "${format(ms, true)} میلی‌ثانیه"
            lang == "ru" -> "${format(ms, false)} мс"
            lang == "zh" -> "${format(ms, false)} 毫毫秒"
            else -> "${format(ms, false)}ms"
        }
    }

    fun formatMs(context: Context, ms: Int): String {
        val lang = appLocale(context).language.lowercase(Locale.US)
        return when (lang) {
            "fa" -> "${format(ms, true)} میلی‌ثانیه"
            "ru" -> "${format(ms, false)} мс"
            "zh" -> "${format(ms, false)} 毫毫秒"
            else -> "${format(ms, false)}ms"
        }
    }
}
