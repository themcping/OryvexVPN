package io.github.m4hdisa.bridge.ui

import androidx.compose.ui.graphics.Color

data class OryvexThemePreset(
    val id: String,
    val name: String,
    val nameFa: String,
    val primary: Color,
    val hi: Color,
    val deep: Color,
)

object OryvexThemes {
    val canvas = Color(0xFF08080A)
    val tile = Color(0xFF0D0D10)
    val tileHi = Color(0xFF141418)
    val border = Color(0xFF26272E)

    val all: List<OryvexThemePreset> = listOf(
        OryvexThemePreset("royal_blue", "Blue & Black", "آبی سلطنتی", Color(0xFF2563EB), Color(0xFF60A5FA), Color(0xFF1D4ED8)),
        OryvexThemePreset("emerald", "Green & Black", "زمردی", Color(0xFF10B981), Color(0xFF34D399), Color(0xFF047857)),
        OryvexThemePreset("cyan", "Cyan & Black", "فیروزه‌ای", Color(0xFF06B6D4), Color(0xFF22D3EE), Color(0xFF0E7490)),
        OryvexThemePreset("crimson", "Crimson & Black", "قرمز زرشکی", Color(0xFFEF4444), Color(0xFFF87171), Color(0xFFB91C1C)),
        OryvexThemePreset("amber", "Amber & Black", "کهربایی", Color(0xFFF59E0B), Color(0xFFFBBF24), Color(0xFFB45309)),
        OryvexThemePreset("rose", "Rose & Black", "رز صورتی", Color(0xFFF43F5E), Color(0xFFFB7185), Color(0xFFBE123C)),
        OryvexThemePreset("teal", "Teal & Black", "سبز آبی", Color(0xFF14B8A6), Color(0xFF2DD4BF), Color(0xFF0F766E)),
        OryvexThemePreset("indigo", "Indigo & Black", "نیلی", Color(0xFF6366F1), Color(0xFF818CF8), Color(0xFF4338CA)),
        OryvexThemePreset("orange", "Sunset & Black", "نارنجی غروب", Color(0xFFF97316), Color(0xFFFB923C), Color(0xFFC2410C)),
        OryvexThemePreset("lime", "Lime & Black", "لیمویی", Color(0xFF84CC16), Color(0xFFA3E635), Color(0xFF4D7C0F)),
        OryvexThemePreset("sky", "Arctic Sky & Black", "آسمانی یخی", Color(0xFF0EA5E9), Color(0xFF38BDF8), Color(0xFF0369A1)),
        OryvexThemePreset("magenta", "Magenta & Black", "سرخابی", Color(0xFFEC4899), Color(0xFFF472B6), Color(0xFFBE185D)),
        OryvexThemePreset("mint", "Mint & Black", "نعنایی", Color(0xFF34D399), Color(0xFF6EE7B7), Color(0xFF059669)),
        OryvexThemePreset("coral", "Coral & Black", "مرجانی", Color(0xFFFB7185), Color(0xFFFDA4AF), Color(0xFFE11D48)),
        OryvexThemePreset("cobalt", "Cobalt & Black", "کبالتی", Color(0xFF3B82F6), Color(0xFF93C5FD), Color(0xFF1E40AF)),
        OryvexThemePreset("gold", "Solar Gold & Black", "طلایی خورشیدی", Color(0xFFEAB308), Color(0xFFFACC15), Color(0xFFA16207)),
        OryvexThemePreset("jade", "Forest Jade & Black", "یشمی جنگلی", Color(0xFF22C55E), Color(0xFF4ADE80), Color(0xFF15803D)),
        OryvexThemePreset("steel", "Titanium & Black", "تیتانیوم", Color(0xFF94949E), Color(0xFFD4D4D8), Color(0xFF52525B)),
        OryvexThemePreset("violet", "Violet & Black", "بنفش", Color(0xFF8B5CF6), Color(0xFFA78BFA), Color(0xFF6D28D9)),
        OryvexThemePreset("lava", "Lava & Black", "گدازه", Color(0xFFEA580C), Color(0xFFF97316), Color(0xFF9A3412)),
    )

    fun byId(id: String?): OryvexThemePreset = all.firstOrNull { it.id == id } ?: all.first()
}
