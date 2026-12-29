package com.muvixo.oryvexvpn.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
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
 * The Windows app's theme (src/renderer/src/styles.css): true neutral dark grays with the logo's
 * blue as the accent. `primary` is the logo blue, for fills with white text on them; on the dark
 * surfaces it is too dark for thin text and icons, so those use `brand`, the same hue lightened.
 */
object Oryvex {
    val background = Color(0xFF0B0F17)
    val foreground = Color(0xFFF1F5F9)
    val card = Color(0xFF111827)
    val popover = Color(0xFF162033)
    val primary = Color(0xFF2563EB)
    val primaryDeep = Color(0xFF1D4ED8)
    val primaryForeground = Color(0xFFFFFFFF)
    val brand = Color(0xFF60A5FA)
    val secondary = Color(0xFF1E293B)
    val muted = Color(0xFF162033)
    val mutedForeground = Color(0xFF94A3B8)
    val destructive = Color(0xFFED4A49)
    val success = Color(0xFF54C57A)
    val warning = Color(0xFFF4B93C)
    val info = Color(0xFF35C5DB)

    /** The navigation bar, a step darker than the page, like the Windows sidebar. */
    val sidebar = Color(0xFF080B12)
    val sidebarAccent = Color(0xFF162033)

    /** Lines between and around surfaces: white at 9%. */
    val border = Color(0xFF1E293B)

    /** Inputs and the frames of controls: white at 13%. */
    val input = Color(0xFF334155)

    /** The connect key's light when connected. */
    val lightOn = Color(0xFF3CE074)
}

private val Geist = FontFamily(
    Font(R.font.geist_regular, FontWeight.Normal),
    Font(R.font.geist_medium, FontWeight.Medium),
    Font(R.font.geist_semibold, FontWeight.SemiBold),
    Font(R.font.geist_bold, FontWeight.Bold),
)

/** Geist has no Persian letters, so Persian gets Vazirmatn, which has Latin ones too. */
private val Vazirmatn = FontFamily(
    Font(R.font.vazirmatn_regular, FontWeight.Normal),
    Font(R.font.vazirmatn_medium, FontWeight.Medium),
    Font(R.font.vazirmatn_semibold, FontWeight.SemiBold),
    Font(R.font.vazirmatn_bold, FontWeight.Bold),
)

val GeistMono = FontFamily(Font(R.font.geist_mono_regular, FontWeight.Normal))

/** Tight letter spacing like the Windows app, for Latin only: in Persian it breaks the joined letters apart. */
private fun typography(family: FontFamily, persian: Boolean): Typography {
    fun tight(sp: Double) = if (persian) 0.sp else sp.sp
    val base = TextStyle(fontFamily = family, color = Oryvex.foreground, letterSpacing = tight(-0.08))
    return Typography(
        headlineLarge = base.copy(fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.6)),
        headlineMedium = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = tight(-0.5)),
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
    val persian = LocalConfiguration.current.locales[0].language == "fa"
    val type = remember(persian) { typography(if (persian) Vazirmatn else Geist, persian) }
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
    MaterialTheme(colorScheme = colors, typography = type, content = content)
}
