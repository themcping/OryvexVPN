package com.muvixo.oryvexvpn.ui

import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R

// Shapes, as in the Windows app: surfaces (cards) 16, things inside them 12, controls 10, badges and chips round.
val CardShape = RoundedCornerShape(16.dp)
val ItemShape = RoundedCornerShape(12.dp)
val ControlShape = RoundedCornerShape(10.dp)

/** A surface: the card color with a thin light border. */
@Composable
fun OryvexCard(modifier: Modifier = Modifier, padding: PaddingValues = PaddingValues(16.dp), onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = CardShape,
        color = Oryvex.card,
        border = BorderStroke(1.dp, Oryvex.border),
    ) {
        Column(Modifier.then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(padding), content = content)
    }
}

/** Every page's header, in the same place: a blue tile with the page's icon, its title, and its actions. */
@Composable
fun AppHeader(title: String, tile: @Composable () -> Unit, modifier: Modifier = Modifier, actions: @Composable RowScope.() -> Unit = {}) {
    Row(modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically) {
        tile()
        Spacer(Modifier.width(10.dp))
        Text(title, style = HeaderTitle, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        // The last icon's own padding lines its glyph up with the edge of the cards.
        Row(Modifier.offset(x = headerEdge()), verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

private val HeaderTitle @Composable get() = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp, lineHeight = 28.sp)

@Composable
private fun headerEdge(): Dp = if (LocalLayoutDirection.current == LayoutDirection.Rtl) (-10).dp else 10.dp

/** The tile at the start of a header. */
@Composable
fun HeaderTile(icon: ImageVector) {
    Box(Modifier.size(36.dp).clip(ControlShape).background(Oryvex.primary), contentAlignment = Alignment.Center) {
        Icon(icon, null, Modifier.size(24.dp), tint = Oryvex.primaryForeground)
    }
}

/** An icon in a header: always the same size and color. */
@Composable
fun HeaderAction(icon: ImageVector, contentDescription: String, onClick: () -> Unit, enabled: Boolean = true) =
    IconAction(icon, contentDescription, onClick, tint = Oryvex.foreground, enabled = enabled)

/** A filter or source above a list: a pill in a row tall enough for a finger. */
@Composable
fun ChipTab(label: String, count: Int?, on: Boolean, onClick: () -> Unit) {
    Box(
        Modifier
            .height(52.dp)
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            Modifier
                .height(38.dp)
                .clip(CircleShape)
                .background(if (on) Oryvex.primary.copy(alpha = 0.2f) else Oryvex.card)
                .border(1.dp, if (on) Oryvex.brand.copy(alpha = 0.45f) else Oryvex.border, CircleShape)
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val ink = if (on) Oryvex.brand else Oryvex.mutedForeground
            Text(label, style = MaterialTheme.typography.labelLarge, color = ink, maxLines = 1)
            if (count != null) {
                Spacer(Modifier.width(6.dp))
                Text(com.muvixo.oryvexvpn.PersianDigits.format(count), style = MaterialTheme.typography.labelMedium, color = ink.copy(alpha = 0.75f))
            }
        }
    }
}

/** The moving light of a skeleton, while a list or a ping is being loaded. */
@Composable
fun shimmer(base: Color = Oryvex.muted, light: Color = Color(0xFF343434)): Brush {
    val x = rememberInfiniteTransition(label = "shimmer").animateFloat(-400f, 800f, infiniteRepeatable(tween(1100, easing = androidx.compose.animation.core.LinearEasing)), label = "shimmer").value
    return Brush.linearGradient(listOf(base, light, base), start = Offset(x, 0f), end = Offset(x + 400f, 0f))
}

/** A small button filled with the muted color, or the logo blue for the page's main action. */
@Composable
fun FillButton(text: String, icon: ImageVector?, onClick: () -> Unit, modifier: Modifier = Modifier, primary: Boolean = false, enabled: Boolean = true) =
    ButtonBase(text, icon, onClick, modifier, enabled, if (primary) Oryvex.primary else Oryvex.muted, if (primary) Oryvex.primaryForeground else Oryvex.foreground, null, 48.dp, ItemShape)

/** Mirrors a drawing left to right. */
fun Modifier.mirrored(): Modifier = this.scale(scaleX = -1f, scaleY = 1f)

/** An icon that points somewhere (arrows, chevrons): mirrored when the screen reads right to left. */
@Composable
fun DirectionalIcon(icon: ImageVector, contentDescription: String?, modifier: Modifier = Modifier, tint: Color = Oryvex.mutedForeground) {
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Icon(icon, contentDescription, modifier.scale(scaleX = if (rtl) -1f else 1f, scaleY = 1f), tint = tint)
}

enum class Tone(val text: Color, val fill: Color, val line: Color) {
    Neutral(Oryvex.mutedForeground, Color(0x0DFFFFFF), Oryvex.input),
    Success(Oryvex.success, Oryvex.success.copy(alpha = 0.1f), Oryvex.success.copy(alpha = 0.3f)),
    Warning(Oryvex.warning, Oryvex.warning.copy(alpha = 0.1f), Oryvex.warning.copy(alpha = 0.3f)),
    Danger(Oryvex.destructive, Oryvex.destructive.copy(alpha = 0.1f), Oryvex.destructive.copy(alpha = 0.3f)),
    Brand(Oryvex.brand, Oryvex.brand.copy(alpha = 0.1f), Oryvex.brand.copy(alpha = 0.3f)),
}

/** A small rounded label: a protocol, "Xray", a delay. */
@Composable
fun Badge(text: String, tone: Tone = Tone.Neutral, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier
            .clip(CircleShape)
            .background(tone.fill)
            .border(1.dp, tone.line, CircleShape)
            .padding(horizontal = 8.dp, vertical = 2.dp),
        style = MaterialTheme.typography.labelSmall,
        color = tone.text,
        maxLines = 1,
    )
}

/** How a delay reads: green when quick, yellow when slow, red when it didn't answer. */
@Composable
fun DelayBadge(delay: Int?) {
    when {
        delay == null -> Unit
        delay <= 0 -> Badge(stringResource(R.string.delay_failed), Tone.Danger)
        delay >= 800 -> Badge(PersianDigits.format(stringResource(R.string.delay_ms, delay)), Tone.Danger)
        delay >= 300 -> Badge(PersianDigits.format(stringResource(R.string.delay_ms, delay)), Tone.Warning)
        else -> Badge(PersianDigits.format(stringResource(R.string.delay_ms, delay)), Tone.Success)
    }
}

@Composable
private fun ButtonBase(
    text: String,
    icon: ImageVector?,
    onClick: () -> Unit,
    modifier: Modifier,
    enabled: Boolean,
    fill: Color,
    ink: Color,
    border: Color?,
    height: Dp,
    shape: androidx.compose.ui.graphics.Shape = ControlShape,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Row(
        modifier
            .height(height)
            .scale(if (pressed) 0.98f else 1f)
            .clip(shape)
            .background(fill)
            .then(if (border != null) Modifier.border(1.dp, border, shape) else Modifier)
            .clickable(interactionSource = interaction, indication = null, enabled = enabled, onClick = onClick)
            .alpha(if (enabled) 1f else 0.5f)
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (icon != null) {
            Icon(icon, null, Modifier.size(16.dp), tint = ink)
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold), color = ink, maxLines = 1)
    }
}

/** The main action: the logo blue. */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null, enabled: Boolean = true, height: Dp = 40.dp) =
    ButtonBase(text, icon, onClick, modifier, enabled, Oryvex.primary, Oryvex.primaryForeground, null, height)

/** A second action: a dark button with a frame. */
@Composable
fun OutlineButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null, enabled: Boolean = true, height: Dp = 40.dp) =
    ButtonBase(text, icon, onClick, modifier, enabled, Color(0x08FFFFFF), Oryvex.foreground, Oryvex.input, height)

/** An icon on its own: 48 dp to touch, whatever it looks like. */
@Composable
fun IconAction(icon: ImageVector, contentDescription: String, onClick: () -> Unit, modifier: Modifier = Modifier, tint: Color = Oryvex.mutedForeground, enabled: Boolean = true) {
    Box(
        modifier
            .size(48.dp)
            .clip(ItemShape)
            .clickable(enabled = enabled, onClick = onClick)
            .alpha(if (enabled) 1f else 0.4f),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription, Modifier.size(22.dp), tint = tint)
    }
}

@Composable
fun OryvexSwitch(checked: Boolean, onChange: ((Boolean) -> Unit)?, modifier: Modifier = Modifier) {
    Switch(
        checked = checked,
        onCheckedChange = onChange,
        modifier = modifier,
        colors = SwitchDefaults.colors(
            checkedThumbColor = Oryvex.primaryForeground,
            checkedTrackColor = Oryvex.primary,
            checkedBorderColor = Oryvex.primary,
            uncheckedThumbColor = Oryvex.mutedForeground,
            uncheckedTrackColor = Oryvex.muted,
            uncheckedBorderColor = Oryvex.input,
        ),
    )
}

/** Choices side by side, the chosen one raised. */
@Composable
fun <T> Segmented(options: List<Triple<T, String, ImageVector>>, selected: T, onSelect: (T) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .clip(ItemShape)
            .background(Oryvex.muted)
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        for ((value, label, icon) in options) {
            val on = value == selected
            val ink = if (on) Oryvex.foreground else Oryvex.mutedForeground
            Row(
                Modifier
                    .weight(1f)
                    .height(48.dp)
                    .clip(ControlShape)
                    .background(if (on) Oryvex.sidebarAccent else Color.Transparent)
                    .clickable { onSelect(value) },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(icon, null, Modifier.size(18.dp), tint = ink)
                Spacer(Modifier.width(7.dp))
                Text(label, style = MaterialTheme.typography.labelLarge, color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** A round marker for a list where one thing is chosen. */
@Composable
fun RadioMark(on: Boolean, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(20.dp)
            .clip(CircleShape)
            .border(1.5.dp, if (on) Oryvex.brand else Oryvex.input, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        if (on) Box(Modifier.size(10.dp).clip(CircleShape).background(Oryvex.brand))
    }
}

/** A small round light: green connected, blue connecting, gray off. */
@Composable
fun StatusDot(color: Color, modifier: Modifier = Modifier, pulse: Boolean = false) {
    val alpha = if (pulse) {
        val t = rememberInfiniteTransition(label = "dot")
        t.animateFloat(0.35f, 1f, infiniteRepeatable(tween(700), RepeatMode.Reverse), label = "dot").value
    } else {
        1f
    }
    Box(modifier.size(8.dp).alpha(alpha).clip(CircleShape).background(color))
}

/** A row inside a card: an icon, a title with a line under it, and something on the other side. */
@Composable
fun SettingRow(icon: ImageVector?, title: String, subtitle: String?, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, trailing: (@Composable RowScope.() -> Unit)? = null) {
    Row(
        modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.clip(ItemShape).clickable(onClick = onClick) else Modifier)
            .heightIn(min = 56.dp)
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, null, Modifier.size(18.dp), tint = Oryvex.mutedForeground)
            Spacer(Modifier.width(12.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall)
        }
        if (trailing != null) {
            Spacer(Modifier.width(12.dp))
            trailing()
        }
    }
}

enum class KeyState { Off, Busy, On }

/**
 * OryvexVPN Flagship Squircle Shield Connect Button:
 * Sculpted soft-squircle core inside a translucent outer frame with a smooth rounded-rect
 * perimeter beam while connecting, emerald gradient when connected, and ZERO click effects
 * (no press scale jump, no click ripple).
 */
@Composable
fun ConnectKey(
    state: KeyState,
    label: String,
    contentDescription: String,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    side: Dp = 200.dp,
    icon: ImageVector = Icons.Power,
    note: (@Composable () -> String)? = null,
) {
    val k = (side.value / 196f).coerceIn(0.68f, 1.12f)
    val on = state == KeyState.On
    val busy = state == KeyState.Busy
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()

    val emerald = Color(0xFF10B981)
    val emeraldDeep = Color(0xFF059669)
    val emeraldDark = Color(0xFF065F46)
    val emeraldHi = Color(0xFF34D399)
    val emeraldLight = Color(0xFFA7F3D0)

    // Tactile 60FPS GPU spring press scale
    val pressScale by animateFloatAsState(
        targetValue = if (pressed && enabled) 0.955f else 1f,
        animationSpec = spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMediumLow),
        label = "pressScale",
    )

    val trackBg by animateColorAsState(
        targetValue = when {
            on -> emerald.copy(alpha = 0.08f)
            busy -> Oryvex.primary.copy(alpha = 0.06f)
            else -> Color.White.copy(alpha = 0.025f)
        },
        animationSpec = tween(260, easing = FastOutSlowInEasing),
        label = "trackBg",
    )
    val trackBorder by animateColorAsState(
        targetValue = when {
            on -> emeraldHi.copy(alpha = 0.42f)
            busy -> Oryvex.brand.copy(alpha = 0.30f)
            else -> Color.White.copy(alpha = 0.10f)
        },
        animationSpec = tween(260, easing = FastOutSlowInEasing),
        label = "trackBorder",
    )
    val coreBorder by animateColorAsState(
        targetValue = when {
            on -> emeraldLight.copy(alpha = 0.72f)
            busy -> Oryvex.brand.copy(alpha = 0.70f)
            else -> Color.White.copy(alpha = 0.15f)
        },
        animationSpec = tween(260, easing = FastOutSlowInEasing),
        label = "coreBorder",
    )
    val coreTop by animateColorAsState(
        targetValue = when {
            on -> emeraldHi
            busy -> Color(0xFF1B2946)
            else -> Color(0xFF182032)
        },
        animationSpec = tween(280, easing = FastOutSlowInEasing),
        label = "coreTop",
    )
    val coreMid by animateColorAsState(
        targetValue = when {
            on -> emeraldDeep
            busy -> Color(0xFF0E1526)
            else -> Color(0xFF0C101A)
        },
        animationSpec = tween(280, easing = FastOutSlowInEasing),
        label = "coreMid",
    )
    val coreBot by animateColorAsState(
        targetValue = when {
            on -> emeraldDark
            busy -> Color(0xFF070A12)
            else -> Color(0xFF06080D)
        },
        animationSpec = tween(280, easing = FastOutSlowInEasing),
        label = "coreBot",
    )
    val statusColor by animateColorAsState(
        targetValue = when {
            on -> emeraldLight
            busy -> Oryvex.brand
            else -> Color(0xFFCBD5E1)
        },
        animationSpec = tween(240, easing = FastOutSlowInEasing),
        label = "statusColor",
    )
    val dotColor by animateColorAsState(
        targetValue = when {
            on -> emeraldHi
            busy -> Oryvex.brand
            else -> Color(0xFF64748B)
        },
        animationSpec = tween(240, easing = FastOutSlowInEasing),
        label = "dotColor",
    )
    val badgeBg by animateColorAsState(
        targetValue = when {
            on -> emerald.copy(alpha = 0.14f)
            busy -> Oryvex.primary.copy(alpha = 0.14f)
            else -> Color.White.copy(alpha = 0.045f)
        },
        animationSpec = tween(240, easing = FastOutSlowInEasing),
        label = "badgeBg",
    )
    val badgeBorder by animateColorAsState(
        targetValue = when {
            on -> emeraldHi.copy(alpha = 0.42f)
            busy -> Oryvex.brand.copy(alpha = 0.38f)
            else -> Color.White.copy(alpha = 0.10f)
        },
        animationSpec = tween(240, easing = FastOutSlowInEasing),
        label = "badgeBorder",
    )
    val brandColor = Oryvex.brand

    Column(
        modifier = modifier.padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy((14 * k).dp),
    ) {
        Box(
            Modifier.size(side),
            contentAlignment = Alignment.Center,
        ) {
            // 60FPS GPU-composited breathing ambient aura (only animates when On or Busy)
            if (on || busy) {
                val auraTransition = rememberInfiniteTransition(label = "orbitalAura")
                val auraScale by auraTransition.animateFloat(
                    initialValue = 0.96f,
                    targetValue = 1.06f,
                    animationSpec = infiniteRepeatable(tween(1500, easing = FastOutSlowInEasing), RepeatMode.Reverse),
                    label = "auraScale",
                )
                val auraAlpha by auraTransition.animateFloat(
                    initialValue = 0.55f,
                    targetValue = 0.95f,
                    animationSpec = infiniteRepeatable(tween(1500, easing = FastOutSlowInEasing), RepeatMode.Reverse),
                    label = "auraAlpha",
                )
                val auraColor = if (on) emerald else brandColor
                Box(
                    Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            scaleX = auraScale
                            scaleY = auraScale
                            alpha = auraAlpha
                        }
                        .background(
                            Brush.radialGradient(
                                listOf(auraColor.copy(alpha = 0.28f), auraColor.copy(alpha = 0.06f), Color.Transparent),
                            ),
                            CircleShape,
                        ),
                )
            }

            // Outer precision circular track
            Box(
                Modifier
                    .fillMaxSize()
                    .padding((8 * k).dp)
                    .clip(CircleShape)
                    .background(trackBg)
                    .border(width = 1.dp, color = trackBorder, shape = CircleShape),
            )

            // 60FPS GPU-composited dual counter-rotating orbital rings (ZERO PathMeasure CPU cost)
            if (busy) {
                val orbit = rememberInfiniteTransition(label = "orbitalSpin")
                val cwAngle by orbit.animateFloat(
                    initialValue = 0f,
                    targetValue = 360f,
                    animationSpec = infiniteRepeatable(tween(1300, easing = LinearEasing)),
                    label = "cwAngle",
                )
                val ccwAngle by orbit.animateFloat(
                    initialValue = 360f,
                    targetValue = 0f,
                    animationSpec = infiniteRepeatable(tween(2300, easing = LinearEasing)),
                    label = "ccwAngle",
                )
                val arcBrush = remember(brandColor) {
                    Brush.sweepGradient(
                        0.0f to Color.Transparent,
                        0.55f to Color.Transparent,
                        0.82f to brandColor.copy(alpha = 0.85f),
                        1.0f to Color.White.copy(alpha = 0.95f),
                    )
                }
                androidx.compose.foundation.Canvas(
                    Modifier
                        .fillMaxSize()
                        .padding((6 * k).dp)
                        .graphicsLayer { rotationZ = cwAngle },
                ) {
                    val strokeW = (2.8f * k).dp.toPx()
                    drawArc(
                        brush = arcBrush,
                        startAngle = 0f,
                        sweepAngle = 360f,
                        useCenter = false,
                        style = Stroke(width = strokeW, cap = StrokeCap.Round),
                    )
                }
                androidx.compose.foundation.Canvas(
                    Modifier
                        .fillMaxSize()
                        .padding((12 * k).dp)
                        .graphicsLayer { rotationZ = ccwAngle },
                ) {
                    val strokeW = (1.6f * k).dp.toPx()
                    drawArc(
                        color = brandColor.copy(alpha = 0.45f),
                        startAngle = 20f,
                        sweepAngle = 72f,
                        useCenter = false,
                        style = Stroke(width = strokeW, cap = StrokeCap.Round),
                    )
                    drawArc(
                        color = brandColor.copy(alpha = 0.28f),
                        startAngle = 190f,
                        sweepAngle = 36f,
                        useCenter = false,
                        style = Stroke(width = strokeW, cap = StrokeCap.Round),
                    )
                }
            } else if (on) {
                androidx.compose.foundation.Canvas(
                    Modifier
                        .fillMaxSize()
                        .padding((6 * k).dp),
                ) {
                    drawCircle(
                        color = emeraldHi.copy(alpha = 0.55f),
                        style = Stroke(width = (2.1f * k).dp.toPx()),
                    )
                }
            }

            // Sculpted obsidian-glass circular core with 60FPS GPU spring feedback
            Box(
                Modifier
                    .fillMaxSize()
                    .padding((20 * k).dp)
                    .graphicsLayer {
                        scaleX = pressScale
                        scaleY = pressScale
                        alpha = if (enabled) 1f else 0.5f
                    }
                    .clip(CircleShape)
                    .background(Brush.verticalGradient(listOf(coreTop, coreMid, coreBot)))
                    .border(width = 1.5.dp, color = coreBorder, shape = CircleShape)
                    .clickable(
                        interactionSource = interaction,
                        indication = null,
                        enabled = enabled,
                        onClick = onClick,
                    ),
                contentAlignment = Alignment.Center,
            ) {
                // Specular top glass highlight
                Box(
                    Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = (8 * k).dp, start = (22 * k).dp, end = (22 * k).dp)
                        .fillMaxWidth()
                        .height((26 * k).dp)
                        .clip(CircleShape)
                        .background(
                            Brush.verticalGradient(
                                listOf(Color.White.copy(alpha = if (on) 0.26f else 0.14f), Color.Transparent),
                            ),
                        ),
                )
                Column(
                    Modifier.padding((10 * k).dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    AnimatedContent(
                        targetState = state,
                        transitionSpec = {
                            (fadeIn(tween(180, easing = FastOutSlowInEasing)) +
                                scaleIn(initialScale = 0.88f, animationSpec = tween(200, easing = FastOutSlowInEasing))) togetherWith
                                (fadeOut(tween(120)) + scaleOut(targetScale = 0.88f, animationSpec = tween(120)))
                        },
                        label = "connectCoreIcon",
                    ) { st ->
                        val vec = when (st) {
                            KeyState.On -> Icons.ShieldCheck
                            KeyState.Busy -> Icons.Shield
                            KeyState.Off -> icon
                        }
                        val tint = when (st) {
                            KeyState.On -> Color.White
                            KeyState.Busy -> Oryvex.brand
                            KeyState.Off -> Oryvex.brand
                        }
                        Icon(
                            imageVector = vec,
                            contentDescription = contentDescription,
                            modifier = Modifier.size((42 * k).dp),
                            tint = tint,
                        )
                    }
                    Spacer(Modifier.height((8 * k).dp))
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontFamily = OryvexUiFont(),
                            fontWeight = FontWeight.Bold,
                            fontSize = (13.5f * k).sp,
                            lineHeight = (18 * k).sp,
                        ),
                        color = if (on) Color.White else Color(0xFFE2E8F0),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (note != null) {
                        Spacer(Modifier.height((2 * k).dp))
                        KeyNote(note, k, if (on) Color.White.copy(alpha = 0.92f) else Oryvex.mutedForeground)
                    }
                }
            }
        }

        // Crisp 4-language localized status pill
        Row(
            Modifier
                .defaultMinSize(minHeight = (32 * k).dp)
                .clip(CircleShape)
                .background(badgeBg)
                .border(width = 1.dp, color = badgeBorder, shape = CircleShape)
                .padding(horizontal = (16 * k).dp, vertical = (7 * k).dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy((7 * k).dp),
        ) {
            Box(Modifier.size((7 * k).dp).clip(CircleShape).background(dotColor))
            Text(
                text = stringResource(
                    when {
                        on -> R.string.status_protected
                        busy -> R.string.status_connecting_badge
                        else -> R.string.status_ready
                    },
                ),
                style = MaterialTheme.typography.labelSmall.copy(
                    fontFamily = OryvexUiFont(),
                    fontWeight = FontWeight.Bold,
                    fontSize = (11.5f * k).sp,
                    lineHeight = (19 * k).sp,
                ),
                color = statusColor,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

@Composable
private fun KeyNote(note: @Composable () -> String, k: Float, color: Color) {
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        Text(
            note(),
            style = MaterialTheme.typography.bodySmall.copy(
                fontFamily = OryvexUiFont(),
                fontWeight = FontWeight.SemiBold,
                fontSize = (13.5f * k).sp,
                lineHeight = (17 * k).sp,
            ),
            color = color,
            maxLines = 1,
        )
    }
}

/** A thin line of progress under the top of a page while something runs. */
@Composable
fun BusyBar(text: String, modifier: Modifier = Modifier) {
    val t = rememberInfiniteTransition(label = "busy").animateFloat(0f, 1f, infiniteRepeatable(tween(1100)), label = "busy").value
    Column(modifier.fillMaxWidth()) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(2.dp)
                .clip(CircleShape)
                .background(Oryvex.muted)
                .drawBehind {
                    val w = size.width * 0.3f
                    drawRect(Oryvex.brand, topLeft = Offset((size.width + w) * t - w, 0f), size = Size(w, size.height))
                },
        )
        Text(text, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
    }
}
