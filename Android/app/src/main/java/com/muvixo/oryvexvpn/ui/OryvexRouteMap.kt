package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R
import kotlin.math.pow

/**
 * OryvexVPN Live Route Map: a sleek, flat Slate-Dark tactical world radar with smooth 60fps
 * Bezier tunnel arc, traveling light-pulse packet, dual sonar rings, and multi-hop support.
 * Mirrors Windows/src/renderer/src/components/OryvexRouteMap.tsx 100%.
 */
@Composable
fun OryvexRouteMap(
    connected: Boolean,
    connecting: Boolean,
    exitCountry: String?,
    exitCity: String?,
    delayMs: Int?,
    isWarp: Boolean,
    isMultiHop: Boolean,
    relayCountry: String? = null,
    height: Dp = 136.dp,
    modifier: Modifier = Modifier,
) {
    if (height < 56.dp) return
    val theme = OryvexThemes.byId(OryvexPrefs.currentThemeId)
    val emerald = Color(0xFF10B981)
    val emeraldHi = Color(0xFF34D399)
    val accent = when {
        connected -> emerald
        connecting -> theme.primary
        else -> Color(0xFF64748B)
    }
    val accentHi = when {
        connected -> emeraldHi
        connecting -> theme.hi
        else -> Color(0xFF94A3B8)
    }

    val infinite = rememberInfiniteTransition(label = "oryvex_map")
    val pulse by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(2200, easing = LinearEasing), RepeatMode.Restart),
        label = "sonar",
    )
    val packet by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1800, easing = LinearEasing), RepeatMode.Restart),
        label = "packet",
    )

    val originCoord = MapGeo.coordOf("IR")
    val exitCode = exitCountry?.uppercase()?.takeIf { it.length == 2 }
    val targetCoord = when {
        exitCode != null -> MapGeo.coordOf(exitCode)
        connecting -> MapGeo.coordOf("DE")
        else -> null
    }
    val relayCoord = if (isMultiHop && !relayCountry.isNullOrBlank()) MapGeo.coordOf(relayCountry.uppercase()) else null

    val modeLabel = when {
        isWarp -> stringResource(R.string.map_warp_tunnel)
        isMultiHop -> stringResource(R.string.map_multihop_tunnel)
        else -> stringResource(R.string.map_direct_tunnel)
    }
    val statusLabel = when {
        connected -> stringResource(R.string.map_live_route)
        connecting -> stringResource(R.string.map_connecting)
        else -> stringResource(R.string.map_ready)
    }

    Box(
        modifier
            .fillMaxWidth()
            .height(height)
            .background(Color(0xFF090D16)),
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height

            fun project(lat: Float, lon: Float): Offset {
                val x = ((lon + 180f) / 360f) * w
                val y = ((82f - lat) / 142f) * h
                return Offset(x.coerceIn(6f, w - 6f), y.coerceIn(6f, h - 6f))
            }

            // Subtle tactical lat/lon coordinate grid
            val gridColor = Color(0xFF1E293B).copy(alpha = 0.45f)
            val dashGrid = PathEffect.dashPathEffect(floatArrayOf(4f, 6f), 0f)
            for (i in 1..4) {
                val y = h * (i / 5f)
                drawLine(gridColor, Offset(0f, y), Offset(w, y), strokeWidth = 1f, pathEffect = dashGrid)
            }
            for (i in 1..7) {
                val x = w * (i / 8f)
                drawLine(gridColor, Offset(x, 0f), Offset(x, h), strokeWidth = 1f, pathEffect = dashGrid)
            }

            // Crisp vector continents
            val landFill = Color(0xFF162033)
            val landStroke = Color(0xFF263650)
            for (poly in MapGeo.CONTINENTS) {
                val path = Path()
                poly.forEachIndexed { idx, (lat, lon) ->
                    val pt = project(lat, lon)
                    if (idx == 0) path.moveTo(pt.x, pt.y) else path.lineTo(pt.x, pt.y)
                }
                path.close()
                drawPath(path, color = landFill, style = Fill)
                drawPath(path, color = landStroke, style = Stroke(width = 1f))
            }

            val pOrigin = project(originCoord.first, originCoord.second)

            // Draw route arc(s) when connecting or connected
            if (targetCoord != null) {
                val pTarget = project(targetCoord.first, targetCoord.second)

                fun drawCurvedLeg(from: Offset, to: Offset, color: Color, hiColor: Color, progressT: Float, dashed: Boolean) {
                    val midX = (from.x + to.x) * 0.5f
                    val dist = kotlin.math.hypot(to.x - from.x, to.y - from.y)
                    val lift = (dist * 0.28f).coerceIn(14f, h * 0.42f)
                    val ctrl = Offset(midX, minOf(from.y, to.y) - lift)

                    val arcPath = Path().apply {
                        moveTo(from.x, from.y)
                        quadraticTo(ctrl.x, ctrl.y, to.x, to.y)
                    }
                    // Soft halo under arc
                    drawPath(
                        arcPath,
                        color = color.copy(alpha = 0.24f),
                        style = Stroke(width = 5.5f, cap = StrokeCap.Round),
                    )
                    // Core crisp arc
                    drawPath(
                        arcPath,
                        brush = Brush.linearGradient(listOf(theme.primary, color), start = from, end = to),
                        style = Stroke(
                            width = 2.2f,
                            cap = StrokeCap.Round,
                            pathEffect = if (dashed) PathEffect.dashPathEffect(floatArrayOf(10f, 8f), -progressT * 36f) else null,
                        ),
                    )
                    // Smooth 60fps traveling light-pulse packet along quadratic Bezier
                    val oneMinus = 1f - progressT
                    val px = oneMinus.pow(2) * from.x + 2f * oneMinus * progressT * ctrl.x + progressT.pow(2) * to.x
                    val py = oneMinus.pow(2) * from.y + 2f * oneMinus * progressT * ctrl.y + progressT.pow(2) * to.y
                    drawCircle(color = hiColor.copy(alpha = 0.35f), radius = 6.5f, center = Offset(px, py))
                    drawCircle(color = Color.White, radius = 2.7f, center = Offset(px, py))
                }

                if (relayCoord != null && connected) {
                    val pRelay = project(relayCoord.first, relayCoord.second)
                    drawCurvedLeg(pOrigin, pRelay, theme.primary, theme.hi, packet, dashed = false)
                    drawCurvedLeg(pRelay, pTarget, emerald, emeraldHi, (packet + 0.5f) % 1f, dashed = false)
                    drawCircle(color = theme.primary, radius = 4f, center = pRelay)
                    drawCircle(color = Color.White, radius = 1.8f, center = pRelay)
                } else {
                    drawCurvedLeg(pOrigin, pTarget, accent, accentHi, packet, dashed = connecting && !connected)
                }

                // Dual expanding sonar rings at active exit pin
                val r1 = 5f + pulse * 18f
                val a1 = (1f - pulse) * 0.65f
                drawCircle(color = accent.copy(alpha = a1), radius = r1, center = pTarget, style = Stroke(width = 1.6f))
                val p2 = (pulse + 0.5f) % 1f
                val r2 = 5f + p2 * 18f
                val a2 = (1f - p2) * 0.45f
                drawCircle(color = accentHi.copy(alpha = a2), radius = r2, center = pTarget, style = Stroke(width = 1.2f))

                // Active exit pin
                drawCircle(color = accent, radius = 5.2f, center = pTarget)
                drawCircle(color = Color.White, radius = 2.2f, center = pTarget)
            }

            // Origin pin (user device)
            drawCircle(color = theme.primary.copy(alpha = 0.3f), radius = 7f, center = pOrigin)
            drawCircle(color = theme.hi, radius = 3.5f, center = pOrigin)
            drawCircle(color = Color.White, radius = 1.4f, center = pOrigin)
        }

        // Top HUD row: Live status pill + Tunnel mode pill
        Row(
            Modifier
                .fillMaxWidth()
                .align(Alignment.TopCenter)
                .padding(horizontal = 10.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                Modifier
                    .clip(CircleShape)
                    .background(Color(0xFF0B0F17).copy(alpha = 0.85f))
                    .border(1.dp, accent.copy(alpha = 0.4f), CircleShape)
                    .padding(horizontal = 8.dp, vertical = 3.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Box(Modifier.size(6.dp).clip(CircleShape).background(accentHi))
                Text(
                    statusLabel,
                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp, fontWeight = FontWeight.SemiBold),
                    color = accentHi,
                    maxLines = 1,
                )
            }
            if (connected || connecting) {
                Row(
                    Modifier
                        .clip(CircleShape)
                        .background(Color(0xFF0B0F17).copy(alpha = 0.85f))
                        .border(1.dp, Color(0xFF243247), CircleShape)
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        modeLabel,
                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                        color = Color(0xFFCBD5E1),
                        maxLines = 1,
                    )
                }
            }
        }

        // Bottom HUD pill: Exit country flag + name + ping when connected
        if (connected && exitCode != null) {
            Row(
                Modifier
                    .align(Alignment.BottomStart)
                    .padding(horizontal = 10.dp, vertical = 8.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFF0B0F17).copy(alpha = 0.88f))
                    .border(1.dp, emerald.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                    .padding(horizontal = 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                FlagIcon(exitCode, width = 18.dp)
                val place = buildString {
                    append(countryName(exitCode))
                    if (!exitCity.isNullOrBlank()) {
                        append(" · ")
                        append(exitCity)
                    }
                }
                Text(
                    place,
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold, fontSize = 11.sp),
                    color = Color(0xFFF1F5F9),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (delayMs != null && delayMs > 0) {
                    Text(
                        PersianDigits.format(stringResource(R.string.delay_ms, delayMs)),
                        style = MaterialTheme.typography.labelSmall.copy(fontFamily = GeistMono, fontSize = 10.5.sp),
                        color = delayColor(delayMs),
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

/** Shared compact vector landmasses & 70+ country coordinates (mirrors Windows OryvexRouteMap.tsx). */
private object MapGeo {
    val CONTINENTS: List<List<Pair<Float, Float>>> = listOf(
        // North America
        listOf(70f to -165f, 70f to -130f, 62f to -95f, 55f to -60f, 44f to -64f, 30f to -81f, 25f to -80f, 20f to -87f, 10f to -84f, 16f to -96f, 24f to -108f, 33f to -118f, 49f to -125f, 60f to -148f),
        // Greenland
        listOf(81f to -50f, 81f to -18f, 68f to -22f, 60f to -44f, 72f to -56f),
        // South America
        listOf(11f to -75f, 10f to -62f, 0f to -50f, -6f to -35f, -22f to -41f, -35f to -54f, -54f to -68f, -45f to -75f, -18f to -71f, -5f to -81f),
        // Europe
        listOf(70f to 28f, 68f to 16f, 59f to 5f, 54f to 8f, 48f to -4f, 37f to -9f, 36f to -5f, 43f to 5f, 41f to 15f, 38f to 24f, 42f to 29f, 46f to 38f, 58f to 42f, 68f to 42f),
        // UK & Ireland
        listOf(58f to -5f, 57f to -2f, 51f to 1f, 50f to -5f, 54f to -8f),
        // Africa
        listOf(36f to -6f, 37f to 10f, 31f to 32f, 12f to 44f, 11f to 51f, -5f to 40f, -26f to 33f, -34f to 20f, -18f to 12f, 4f to 9f, 5f to -8f, 15f to -17f, 28f to -13f),
        // Asia
        listOf(68f to 42f, 72f to 80f, 71f to 135f, 66f to 170f, 54f to 160f, 42f to 132f, 32f to 122f, 21f to 108f, 10f to 106f, 1f to 104f, 15f to 97f, 22f to 88f, 8f to 77f, 24f to 67f, 26f to 56f, 15f to 44f, 30f to 35f, 37f to 27f, 42f to 40f, 55f to 42f),
        // Japan
        listOf(44f to 144f, 36f to 141f, 32f to 131f, 38f to 139f),
        // Australia
        listOf(-12f to 131f, -11f to 142f, -26f to 153f, -38f to 147f, -35f to 116f, -22f to 114f),
    )

    private val COORDS: Map<String, Pair<Float, Float>> = mapOf(
        "IR" to (35.7f to 51.4f), "DE" to (50.1f to 8.7f), "NL" to (52.4f to 4.9f),
        "US" to (39.0f to -98.0f), "GB" to (51.5f to -0.1f), "FR" to (48.9f to 2.4f),
        "FI" to (60.2f to 24.9f), "SE" to (59.3f to 18.1f), "CH" to (47.4f to 8.5f),
        "AT" to (48.2f to 16.4f), "PL" to (52.2f to 21.0f), "IT" to (41.9f to 12.5f),
        "ES" to (40.4f to -3.7f), "CA" to (45.4f to -75.7f), "TR" to (41.0f to 29.0f),
        "AE" to (25.2f to 55.3f), "SG" to (1.3f to 103.8f), "JP" to (35.7f to 139.7f),
        "KR" to (37.6f to 127.0f), "AU" to (-33.9f to 151.2f), "BR" to (-23.5f to -46.6f),
        "IN" to (28.6f to 77.2f), "RU" to (55.8f to 37.6f), "UA" to (50.4f to 30.5f),
        "RO" to (44.4f to 26.1f), "BG" to (42.7f to 23.3f), "CZ" to (50.1f to 14.4f),
        "HU" to (47.5f to 19.0f), "NO" to (59.9f to 10.8f), "DK" to (55.7f to 12.6f),
        "BE" to (50.8f to 4.4f), "IE" to (53.3f to -6.3f), "PT" to (38.7f to -9.1f),
        "GR" to (38.0f to 23.7f), "HK" to (22.3f to 114.2f), "TW" to (25.0f to 121.5f),
        "MX" to (19.4f to -99.1f), "ZA" to (-26.2f to 28.0f), "LV" to (56.9f to 24.1f),
        "LT" to (54.7f to 25.3f), "EE" to (59.4f to 24.7f), "IS" to (64.1f to -21.9f),
        "LU" to (49.6f to 6.1f), "MD" to (47.0f to 28.9f), "RS" to (44.8f to 20.5f),
        "HR" to (45.8f to 16.0f), "SK" to (48.1f to 17.1f), "SI" to (46.1f to 14.5f),
        "AL" to (41.3f to 19.8f), "AM" to (40.2f to 44.5f), "AZ" to (40.4f to 49.9f),
        "GE" to (41.7f to 44.8f), "KZ" to (51.2f to 71.4f), "IL" to (32.1f to 34.8f),
        "QA" to (25.3f to 51.5f), "SA" to (24.7f to 46.7f), "TH" to (13.8f to 100.5f),
        "VN" to (21.0f to 105.8f), "ID" to (-6.2f to 106.8f), "MY" to (3.1f to 101.7f),
        "PH" to (14.6f to 121.0f), "NZ" to (-36.8f to 174.8f), "AR" to (-34.6f to -58.4f),
        "CL" to (-33.4f to -70.7f), "CO" to (4.7f to -74.1f), "PE" to (-12.0f to -77.0f),
        "CY" to (35.2f to 33.4f), "MT" to (35.9f to 14.5f), "BY" to (53.9f to 27.6f),
    )

    fun coordOf(code: String): Pair<Float, Float> = COORDS[code.uppercase()] ?: (50.1f to 8.7f)
}
