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
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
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
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * OryvexVPN Live Route Map (Android): fully responsive aspect-fit Slate-Dark world radar
 * with smooth unclipped Bezier tunnel arc, comet packet trail, dual sonar rings,
 * on-map country pin badges, and multi-hop support.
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
    height: Dp = 148.dp,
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
        animationSpec = infiniteRepeatable(tween(2300, easing = LinearEasing), RepeatMode.Restart),
        label = "sonar",
    )
    val packet by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1900, easing = LinearEasing), RepeatMode.Restart),
        label = "packet",
    )

    val originCoord = MapGeo.coordOf("IR")
    val exitCode = exitCountry?.uppercase()?.takeIf { it.length == 2 }
    val targetCoord = when {
        exitCode != null -> MapGeo.coordOf(exitCode)
        connecting -> MapGeo.coordOf("DE")
        else -> null
    }
    val relayCode = if (isMultiHop && !relayCountry.isNullOrBlank() && relayCountry.trim().length == 2) {
        relayCountry.trim().uppercase()
    } else {
        null
    }
    val relayCoord = relayCode?.let { MapGeo.coordOf(it) }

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

    val density = LocalDensity.current

    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .height(height)
            .background(Color(0xFF050507)),
    ) {
        val wPx = with(density) { maxWidth.toPx() }.coerceAtLeast(1f)
        val hPx = with(density) { maxHeight.toPx() }.coerceAtLeast(1f)

        // Uniform aspect-fit projection (800 x 320 world canvas) so continents never stretch or crop
        val baseW = 800f
        val baseH = 320f
        val padX = 22f
        val topSafe = 40f
        val bottomSafe = 24f
        val scale = minOf(wPx / baseW, hPx / baseH)
        val mapW = baseW * scale
        val mapH = baseH * scale
        val offX = (wPx - mapW) * 0.5f
        val offY = (hPx - mapH) * 0.5f

        fun project(lat: Float, lon: Float): Offset {
            val ux = (padX + ((lon + 175f) / 355f) * (baseW - padX * 2)).coerceIn(padX, baseW - padX)
            val uy = (topSafe + ((80f - lat) / 138f) * (baseH - topSafe - bottomSafe)).coerceIn(topSafe, baseH - bottomSafe)
            return Offset(offX + ux * scale, offY + uy * scale)
        }

        val pOrigin = project(originCoord.first, originCoord.second)
        val pTarget = targetCoord?.let { project(it.first, it.second) }
        val pRelay = relayCoord?.let { project(it.first, it.second) }

        Canvas(Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height

            // Subtle lat/lon coordinate grid
            val gridColor = Color(0xFF1F1F26).copy(alpha = 0.42f)
            val dashGrid = PathEffect.dashPathEffect(floatArrayOf(3f, 7f), 0f)
            for (i in 1..4) {
                val y = h * (i / 5f)
                drawLine(gridColor, Offset(0f, y), Offset(w, y), strokeWidth = 1f, pathEffect = dashGrid)
            }
            for (i in 1..7) {
                val x = w * (i / 8f)
                drawLine(gridColor, Offset(x, 0f), Offset(x, h), strokeWidth = 1f, pathEffect = dashGrid)
            }

            // Smooth higher-detail vector continents
            val landBrush = Brush.verticalGradient(listOf(Color(0xFF1A263C), Color(0xFF131D30)))
            val landStroke = Color(0xFF283A57)
            for (poly in MapGeo.CONTINENTS) {
                val path = Path()
                poly.forEachIndexed { idx, (lat, lon) ->
                    val pt = project(lat, lon)
                    if (idx == 0) path.moveTo(pt.x, pt.y) else path.lineTo(pt.x, pt.y)
                }
                path.close()
                drawPath(path, brush = landBrush, style = Fill)
                drawPath(path, color = landStroke, style = Stroke(width = 1.1f, join = StrokeJoin.Round))
            }

            // Ambient radial highlight around active exit country
            if (pTarget != null) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(accent.copy(alpha = 0.34f), Color.Transparent),
                        center = pTarget,
                        radius = 44f * scale.coerceAtLeast(0.55f),
                    ),
                    radius = 44f * scale.coerceAtLeast(0.55f),
                    center = pTarget,
                )
            }

            // Smooth unclipped Bezier route arc(s) + comet pulse
            if (pTarget != null) {
                fun drawCurvedLeg(from: Offset, to: Offset, color: Color, hiColor: Color, progressT: Float, dashed: Boolean) {
                    val midX = (from.x + to.x) * 0.5f
                    val dist = kotlin.math.hypot(to.x - from.x, to.y - from.y)
                    val desiredLift = (dist * 0.22f).coerceIn(18f, 84f * scale.coerceAtLeast(0.55f))
                    // Clamp true quadratic Bezier apex strictly below top HUD safe zone
                    val minPeakY = offY + (topSafe - 2f) * scale
                    val minCtrlY = 2f * minPeakY - 0.5f * (from.y + to.y)
                    val ctrlY = maxOf(minCtrlY, minOf(from.y, to.y) - desiredLift)
                    val ctrl = Offset(midX, ctrlY)

                    val arcPath = Path().apply {
                        moveTo(from.x, from.y)
                        quadraticTo(ctrl.x, ctrl.y, to.x, to.y)
                    }
                    // Soft ambient halo
                    drawPath(
                        arcPath,
                        color = color.copy(alpha = 0.22f),
                        style = Stroke(width = 7f, cap = StrokeCap.Round),
                    )
                    // Core crisp gradient arc
                    drawPath(
                        arcPath,
                        brush = Brush.linearGradient(listOf(theme.hi, hiColor, color), start = from, end = to),
                        style = Stroke(
                            width = 2.5f,
                            cap = StrokeCap.Round,
                            pathEffect = if (dashed) PathEffect.dashPathEffect(floatArrayOf(10f, 8f), -progressT * 36f) else null,
                        ),
                    )
                    // Flowing animated energy dashes along the live route arc
                    drawPath(
                        arcPath,
                        color = Color.White.copy(alpha = if (dashed) 0.34f else 0.44f),
                        style = Stroke(
                            width = 1.5f,
                            cap = StrokeCap.Round,
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(7f, 14f), -progressT * 42f),
                        ),
                    )
                    // Smooth 60fps traveling comet + trailing spark
                    fun ptAt(t: Float): Offset {
                        val u = 1f - t
                        return Offset(
                            u.pow(2) * from.x + 2f * u * t * ctrl.x + t.pow(2) * to.x,
                            u.pow(2) * from.y + 2f * u * t * ctrl.y + t.pow(2) * to.y,
                        )
                    }
                    val head = ptAt(progressT)
                    val tail = ptAt((progressT - 0.055f + 1f) % 1f)
                    drawCircle(color = hiColor.copy(alpha = 0.55f), radius = 1.9f, center = tail)
                    drawCircle(color = hiColor.copy(alpha = 0.34f), radius = 6.8f, center = head)
                    drawCircle(color = Color.White, radius = 2.9f, center = head)
                }

                if (pRelay != null && connected) {
                    drawCurvedLeg(pOrigin, pRelay, theme.primary, theme.hi, packet, dashed = false)
                    drawCurvedLeg(pRelay, pTarget, emerald, emeraldHi, (packet + 0.5f) % 1f, dashed = false)
                    drawCircle(color = theme.primary, radius = 4.6f, center = pRelay)
                    drawCircle(color = Color.White, radius = 2.0f, center = pRelay)
                } else {
                    drawCurvedLeg(pOrigin, pTarget, accent, accentHi, packet, dashed = connecting && !connected)
                }

                // Dual smooth expanding sonar rings at active exit pin
                val r1 = 5f + pulse * 19f
                val a1 = (1f - pulse) * 0.68f
                drawCircle(color = accent.copy(alpha = a1), radius = r1, center = pTarget, style = Stroke(width = 1.6f))
                val p2 = (pulse + 0.5f) % 1f
                val r2 = 5f + p2 * 19f
                val a2 = (1f - p2) * 0.46f
                drawCircle(color = accentHi.copy(alpha = a2), radius = r2, center = pTarget, style = Stroke(width = 1.2f))

                // Active exit pin
                drawCircle(color = accent, radius = 5.4f, center = pTarget)
                drawCircle(color = Color.White, radius = 2.3f, center = pTarget)
            }

            // Origin pin (user device)
            drawCircle(color = theme.primary.copy(alpha = 0.28f), radius = 7.8f, center = pOrigin)
            drawCircle(color = theme.hi, radius = 3.8f, center = pOrigin)
            drawCircle(color = Color.White, radius = 1.6f, center = pOrigin)
        }

        // On-map compact country pin badge for Exit Country (native Compose text = full Vazirmatn/RTL)
        if (pTarget != null && exitCode != null && height >= 104.dp) {
            val tagText = countryName(exitCode)
            val estW = with(density) { (tagText.length * 6.5f + 18f).coerceIn(38f, 108f).dp.toPx() }
            val tagH = with(density) { 18.dp.toPx() }
            val margin = with(density) { 8.dp.toPx() }
            val topBound = with(density) { 30.dp.toPx() }
            val bottomBound = hPx - with(density) { 38.dp.toPx() }
            val pinX = (pTarget.x - estW * 0.5f).coerceIn(margin, (wPx - estW - margin).coerceAtLeast(margin))
            val preferBelow = pTarget.y < hPx * 0.46f
            val rawY = if (preferBelow) pTarget.y + with(density) { 9.dp.toPx() } else pTarget.y - tagH - with(density) { 9.dp.toPx() }
            val pinY = rawY.coerceIn(topBound, bottomBound.coerceAtLeast(topBound))

            Box(
                Modifier
                    .offset { IntOffset(pinX.roundToInt(), pinY.roundToInt()) }
                    .clip(RoundedCornerShape(6.dp))
                    .background(Color(0xFF09141C).copy(alpha = 0.9f))
                    .border(1.dp, accent.copy(alpha = 0.6f), RoundedCornerShape(6.dp))
                    .padding(horizontal = 6.dp, vertical = 1.5.dp),
            ) {
                Text(
                    text = tagText,
                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.5.sp, fontWeight = FontWeight.Bold),
                    color = Color(0xFFF8FAFC),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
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
                    .background(Color(0xFF000000).copy(alpha = 0.88f))
                    .border(1.dp, accent.copy(alpha = 0.45f), CircleShape)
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
                        .background(Color(0xFF000000).copy(alpha = 0.88f))
                        .border(1.dp, Color(0xFF1F1F26), CircleShape)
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

        // Bottom HUD pill: Exit country flag + name + rolling ping when connected or connecting
        if ((connected || connecting) && exitCode != null) {
            Row(
                Modifier
                    .align(Alignment.BottomStart)
                    .padding(horizontal = 10.dp, vertical = 8.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFF000000).copy(alpha = 0.92f))
                    .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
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
                if (connected && delayMs != null && delayMs > 0) {
                    RollingNumberText(
                        text = PersianDigits.format(stringResource(R.string.delay_ms, delayMs)),
                        style = MaterialTheme.typography.labelSmall.copy(fontFamily = OryvexUiFont(), fontWeight = FontWeight.SemiBold, fontSize = 10.5.sp),
                        color = delayColor(delayMs),
                    )
                }
            }
        }
    }
}

/** Shared higher-detail vector landmasses & 70+ country coordinates (mirrors Windows OryvexRouteMap.tsx). */
private object MapGeo {
    val CONTINENTS: List<List<Pair<Float, Float>>> = listOf(
        // North & Central America
        listOf(
            71f to -162f, 70f to -142f, 68f to -124f, 64f to -96f, 60f to -78f, 54f to -58f, 46f to -60f, 42f to -70f,
            35f to -75f, 25f to -80f, 30f to -85f, 28f to -96f, 21f to -97f, 21f to -87f, 15f to -84f, 9f to -80f,
            8f to -83f, 14f to -92f, 19f to -104f, 24f to -108f, 32f to -117f, 40f to -124f, 49f to -125f, 58f to -136f,
            61f to -150f, 56f to -162f, 65f to -166f,
        ),
        // Greenland
        listOf(82f to -48f, 82f to -20f, 74f to -18f, 66f to -34f, 60f to -44f, 66f to -53f, 75f to -58f),
        // South America
        listOf(
            11f to -75f, 10f to -62f, 5f to -52f, 0f to -49f, -6f to -35f, -15f to -39f, -23f to -43f, -34f to -53f,
            -42f to -64f, -54f to -68f, -53f to -74f, -40f to -74f, -22f to -71f, -14f to -76f, -4f to -81f, 4f to -78f,
        ),
        // Western, Central & Southern Europe
        listOf(
            54f to 8f, 54f to 14f, 55f to 21f, 59f to 24f, 60f to 30f, 55f to 38f, 47f to 39f, 44f to 29f, 41f to 29f,
            38f to 24f, 40f to 19f, 45f to 14f, 40f to 18f, 38f to 15f, 44f to 9f, 43f to 3f, 36f to -5f, 37f to -9f,
            43f to -9f, 44f to -2f, 48f to -5f, 51f to 2f, 53f to 5f,
        ),
        // Scandinavia
        listOf(70f to 28f, 69f to 18f, 63f to 7f, 59f to 5f, 56f to 10f, 56f to 16f, 60f to 19f, 65f to 22f, 65f to 26f, 61f to 29f, 68f to 30f),
        // UK & Ireland
        listOf(58f to -5f, 57f to -2f, 53f to 1f, 50f to -5f, 52f to -5f, 54f to -3f, 55f to -6f),
        listOf(55f to -8f, 53f to -6f, 51f to -10f, 54f to -10f),
        // Africa
        listOf(
            36f to -6f, 37f to 10f, 33f to 12f, 31f to 20f, 31f to 32f, 22f to 37f, 12f to 44f, 11f to 51f, 2f to 45f,
            -6f to 39f, -16f to 40f, -26f to 33f, -34f to 20f, -28f to 15f, -17f to 12f, -5f to 12f, 4f to 9f, 5f to -4f,
            7f to -12f, 15f to -17f, 24f to -16f, 31f to -10f,
        ),
        // Madagascar
        listOf(-12f to 49f, -17f to 50f, -25f to 47f, -25f to 44f, -16f to 45f),
        // Asia & Middle East
        listOf(
            68f to 32f, 70f to 60f, 73f to 85f, 73f to 120f, 70f to 155f, 66f to 174f, 60f to 165f, 52f to 141f,
            42f to 131f, 35f to 129f, 38f to 124f, 32f to 121f, 22f to 114f, 20f to 106f, 10f to 106f, 12f to 101f,
            2f to 103f, 8f to 98f, 16f to 97f, 22f to 91f, 21f to 87f, 8f to 77f, 15f to 74f, 23f to 68f, 25f to 62f,
            26f to 56f, 29f to 49f, 24f to 52f, 22f to 59f, 13f to 45f, 20f to 40f, 30f to 34f, 36f to 36f, 37f to 27f,
            41f to 29f, 42f to 41f, 47f to 40f, 56f to 38f,
        ),
        // Japan
        listOf(45f to 143f, 41f to 141f, 36f to 140f, 33f to 130f, 36f to 136f, 42f to 140f),
        // Indonesia
        listOf(5f to 95f, -6f to 106f, -8f to 115f, -6f to 105f, 1f to 101f),
        listOf(6f to 116f, 1f to 118f, -3f to 115f, -2f to 110f, 2f to 110f),
        // Australia
        listOf(-12f to 131f, -11f to 142f, -20f to 149f, -28f to 153f, -37f to 149f, -38f to 141f, -34f to 135f, -34f to 115f, -22f to 114f, -16f to 123f),
        // New Zealand
        listOf(-35f to 173f, -38f to 178f, -46f to 168f, -43f to 170f),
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
