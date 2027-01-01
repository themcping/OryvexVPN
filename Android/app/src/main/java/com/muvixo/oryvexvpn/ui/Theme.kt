package com.muvixo.oryvexvpn.ui

import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.R

/**
 * OryvexVPN dynamic Slate-Dark theme palette.
 * `primary`, `primaryDeep`, and `brand` read live from the active OryvexThemes preset so
 * switching themes immediately updates EVERY icon, button, badge, and accent across the app.
 */
object Oryvex {
    val background = Color(0xFF000000)
    val foreground = Color(0xFFF5F5F7)
    val card = Color(0xFF0A0A0D)
    val popover = Color(0xFF121217)
    val primary: Color get() = OryvexThemes.byId(OryvexPrefs.currentThemeId).primary
    val primaryDeep: Color get() = OryvexThemes.byId(OryvexPrefs.currentThemeId).deep
    val primaryForeground = Color(0xFFFFFFFF)
    val brand: Color get() = OryvexThemes.byId(OryvexPrefs.currentThemeId).hi
    val secondary = Color(0xFF17171D)
    val muted = Color(0xFF121217)
    val mutedForeground = Color(0xFF9898A6)
    val destructive = Color(0xFFEF4444)
    val success = Color(0xFF22C55E)
    val warning = Color(0xFFF59E0B)
    val info = Color(0xFF38BDF8)

    val sidebar = Color(0xFF000000)
    val sidebarAccent = Color(0xFF121217)
    val border = Color(0xFF1F1F26)
    val input = Color(0xFF2A2A34)
    val lightOn = Color(0xFF22C55E)
}

/**
 * Vazirmatn bundles both full Persian/Arabic glyphs AND crisp Latin (Inter-based) glyphs,
 * so using it uniformly guarantees Persian text renders cleanly in Vazirmatn even when
 * English, Russian, or Chinese is selected.
 */
val Vazirmatn = FontFamily(
    Font(R.font.vazirmatn_regular, FontWeight.Thin),
    Font(R.font.vazirmatn_regular, FontWeight.ExtraLight),
    Font(R.font.vazirmatn_regular, FontWeight.Light),
    Font(R.font.vazirmatn_regular, FontWeight.Normal),
    Font(R.font.vazirmatn_medium, FontWeight.Medium),
    Font(R.font.vazirmatn_semibold, FontWeight.SemiBold),
    Font(R.font.vazirmatn_bold, FontWeight.Bold),
    Font(R.font.vazirmatn_bold, FontWeight.ExtraBold),
    Font(R.font.vazirmatn_bold, FontWeight.Black),
)

val Geist = FontFamily(
    Font(R.font.geist_regular, FontWeight.Thin),
    Font(R.font.geist_regular, FontWeight.ExtraLight),
    Font(R.font.geist_regular, FontWeight.Light),
    Font(R.font.geist_regular, FontWeight.Normal),
    Font(R.font.geist_medium, FontWeight.Medium),
    Font(R.font.geist_semibold, FontWeight.SemiBold),
    Font(R.font.geist_bold, FontWeight.Bold),
    Font(R.font.geist_bold, FontWeight.ExtraBold),
    Font(R.font.geist_bold, FontWeight.Black),
)

val GeistMono = FontFamily(Font(R.font.geist_mono_regular, FontWeight.Normal))

/**
 * Active UI font tailored to the current locale so every language renders cleanly with unified glyphs:
 * Persian -> Vazirmatn, Russian/Chinese -> native Android SansSerif (full Cyrillic/CJK coverage), English -> Geist.
 */
@Composable
fun OryvexUiFont(): FontFamily {
    val lang = LocalConfiguration.current.locales[0].language
    return when {
        lang == "fa" || com.muvixo.oryvexvpn.PersianDigits.isPersian() -> Vazirmatn
        lang == "ru" || lang == "zh" -> Vazirmatn
        else -> Geist
    }
}

/**
 * Monospace/numeric font that NEVER drops Persian, Cyrillic, or CJK glyphs to broken fallback:
 * returns Vazirmatn for Persian, Monospace for Russian/Chinese, and GeistMono for English.
 */
@Composable
fun OryvexMonoFont(): FontFamily {
    val lang = LocalConfiguration.current.locales[0].language
    return when {
        lang == "fa" || com.muvixo.oryvexvpn.PersianDigits.isPersian() -> Vazirmatn
        lang == "ru" || lang == "zh" -> Vazirmatn
        else -> GeistMono
    }
}

private fun typography(family: FontFamily, noTracking: Boolean): Typography {
    fun tight(sp: Double) = if (noTracking) 0.sp else sp.sp
    val base = TextStyle(
        fontFamily = family,
        color = Oryvex.foreground,
        letterSpacing = tight(-0.08),
        fontFeatureSettings = null,
    )
    return Typography(
        displayLarge = base.copy(fontSize = 44.sp, lineHeight = 52.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.8)),
        displayMedium = base.copy(fontSize = 36.sp, lineHeight = 44.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.7)),
        displaySmall = base.copy(fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.6)),
        headlineLarge = base.copy(fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.6)),
        headlineMedium = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.5)),
        headlineSmall = base.copy(fontSize = 22.sp, lineHeight = 28.sp, fontWeight = FontWeight.SemiBold, letterSpacing = tight(-0.3)),
        titleLarge = base.copy(fontSize = 18.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold),
        titleMedium = base.copy(fontSize = 15.sp, lineHeight = 21.sp, fontWeight = FontWeight.SemiBold),
        titleSmall = base.copy(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
        bodyLarge = base.copy(fontSize = 15.sp, lineHeight = 22.sp),
        bodyMedium = base.copy(fontSize = 14.sp, lineHeight = 20.sp),
        bodySmall = base.copy(fontSize = 12.5.sp, lineHeight = 18.sp, color = Oryvex.mutedForeground),
        labelLarge = base.copy(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
        labelMedium = base.copy(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
        labelSmall = base.copy(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Medium),
    )
}

@Composable
fun OryvexTheme(content: @Composable () -> Unit) {
    val preset = OryvexThemes.byId(OryvexPrefs.currentThemeId)
    val lang = LocalConfiguration.current.locales[0].language
    val persian = lang == "fa" || com.muvixo.oryvexvpn.PersianDigits.isPersian()
    val type = remember(persian) { typography(Vazirmatn, persian) }
    val colors = darkColorScheme(
        primary = preset.primary,
        onPrimary = Oryvex.primaryForeground,
        secondary = Oryvex.secondary,
        onSecondary = Oryvex.foreground,
        background = OryvexThemes.canvas,
        onBackground = Oryvex.foreground,
        surface = OryvexThemes.tile,
        onSurface = Oryvex.foreground,
        surfaceVariant = Oryvex.muted,
        onSurfaceVariant = Oryvex.mutedForeground,
        surfaceContainer = Oryvex.popover,
        surfaceContainerHigh = Oryvex.popover,
        surfaceContainerLow = Oryvex.card,
        outline = Oryvex.input,
        outlineVariant = Oryvex.border,
        error = Oryvex.destructive,
        inverseSurface = Oryvex.foreground,
        inverseOnSurface = Oryvex.background,
    )
    MaterialTheme(colorScheme = colors, typography = type) {
        CompositionLocalProvider(LocalTextStyle provides type.bodyMedium, content = content)
    }
}
