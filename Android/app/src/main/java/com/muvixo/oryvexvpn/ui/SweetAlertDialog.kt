package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.muvixo.oryvexvpn.DiagnosticAlert
import com.muvixo.oryvexvpn.DiagnosticAlertActionId
import com.muvixo.oryvexvpn.DiagnosticAlertTone
import com.muvixo.oryvexvpn.PersianDigits
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Custom redesigned vector badge icon for OryvexVPN SweetAlerts & Toasts:
 * layered radial glow, subtle breathing halo, and crisp geometric stroke iconography.
 */
@Composable
fun SweetAlertBadgeIcon(
    tone: DiagnosticAlertTone,
    size: Dp = 44.dp,
    pulse: Boolean = true,
) {
    val accent = when (tone) {
        DiagnosticAlertTone.Error -> Color(0xFFEF4444)
        DiagnosticAlertTone.Warning -> Color(0xFFF59E0B)
        DiagnosticAlertTone.Success -> Color(0xFF22C55E)
        DiagnosticAlertTone.Info -> Oryvex.brand
    }
    val infinite = rememberInfiniteTransition(label = "sweetBadgePulse")
    val haloAlpha by infinite.animateFloat(
        initialValue = if (pulse) 0.14f else 0.18f,
        targetValue = if (pulse) 0.34f else 0.18f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "haloAlpha",
    )

    Box(
        modifier = Modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.32f))
            .background(
                Brush.radialGradient(
                    colors = listOf(accent.copy(alpha = 0.24f), accent.copy(alpha = 0.08f)),
                ),
            )
            .border(1.2.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(size * 0.32f)),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = this.size.width
            val h = this.size.height
            val cx = w / 2f
            val cy = h / 2f
            val r = minOf(w, h) * 0.36f
            val strokeW = (minOf(w, h) * 0.078f).coerceAtLeast(2.2f)

            // Soft inner halo ring
            drawCircle(
                color = accent.copy(alpha = haloAlpha),
                radius = r * 1.15f,
                center = Offset(cx, cy),
                style = Stroke(width = strokeW * 0.55f),
            )

            when (tone) {
                DiagnosticAlertTone.Success -> {
                    // Shield-ring + crisp checkmark
                    drawCircle(
                        color = accent,
                        radius = r * 0.92f,
                        center = Offset(cx, cy),
                        style = Stroke(width = strokeW * 0.78f),
                    )
                    val check = Path().apply {
                        moveTo(cx - r * 0.38f, cy + r * 0.02f)
                        lineTo(cx - r * 0.10f, cy + r * 0.32f)
                        lineTo(cx + r * 0.42f, cy - r * 0.26f)
                    }
                    drawPath(
                        path = check,
                        color = accent,
                        style = Stroke(width = strokeW, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                }

                DiagnosticAlertTone.Error -> {
                    // Crisp octagon/shield ring + balanced X
                    drawCircle(
                        color = accent,
                        radius = r * 0.92f,
                        center = Offset(cx, cy),
                        style = Stroke(width = strokeW * 0.78f),
                    )
                    val d = r * 0.34f
                    drawLine(
                        color = accent,
                        start = Offset(cx - d, cy - d),
                        end = Offset(cx + d, cy + d),
                        strokeWidth = strokeW,
                        cap = StrokeCap.Round,
                    )
                    drawLine(
                        color = accent,
                        start = Offset(cx + d, cy - d),
                        end = Offset(cx - d, cy + d),
                        strokeWidth = strokeW,
                        cap = StrokeCap.Round,
                    )
                }

                DiagnosticAlertTone.Warning -> {
                    // Rounded warning triangle + exclamation
                    val tri = Path().apply {
                        moveTo(cx, cy - r * 0.92f)
                        lineTo(cx + r * 0.92f, cy + r * 0.72f)
                        lineTo(cx - r * 0.92f, cy + r * 0.72f)
                        close()
                    }
                    drawPath(
                        path = tri,
                        color = accent,
                        style = Stroke(width = strokeW * 0.8f, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                    drawLine(
                        color = accent,
                        start = Offset(cx, cy - r * 0.28f),
                        end = Offset(cx, cy + r * 0.16f),
                        strokeWidth = strokeW,
                        cap = StrokeCap.Round,
                    )
                    drawCircle(
                        color = accent,
                        radius = strokeW * 0.56f,
                        center = Offset(cx, cy + r * 0.44f),
                    )
                }

                DiagnosticAlertTone.Info -> {
                    // Clean geometric info circle + stem & dot
                    drawCircle(
                        color = accent,
                        radius = r * 0.92f,
                        center = Offset(cx, cy),
                        style = Stroke(width = strokeW * 0.78f),
                    )
                    drawCircle(
                        color = accent,
                        radius = strokeW * 0.55f,
                        center = Offset(cx, cy - r * 0.36f),
                    )
                    drawLine(
                        color = accent,
                        start = Offset(cx, cy - r * 0.04f),
                        end = Offset(cx, cy + r * 0.42f),
                        strokeWidth = strokeW,
                        cap = StrokeCap.Round,
                    )
                }
            }
        }
    }
}

/**
 * Reusable custom OryvexVPN flat Slate-Dark modal with smooth IN & OUT animations
 * (fade + scale + slight vertical glide). Replaces all default Material3 AlertDialogs.
 */
@Composable
fun OryvexModalDialog(
    onDismissRequest: () -> Unit,
    icon: (@Composable () -> Unit)? = null,
    title: (@Composable () -> Unit)? = null,
    text: (@Composable () -> Unit)? = null,
    confirmButton: @Composable () -> Unit,
    dismissButton: (@Composable () -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visible = true }

    fun dismissWithAnim(after: () -> Unit) {
        scope.launch {
            visible = false
            delay(170)
            after()
        }
    }

    Dialog(
        onDismissRequest = { dismissWithAnim(onDismissRequest) },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(210, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.94f, animationSpec = tween(220, easing = FastOutSlowInEasing)) +
                slideInVertically(animationSpec = tween(220, easing = FastOutSlowInEasing)) { it / 14 },
            exit = fadeOut(tween(160, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.94f, animationSpec = tween(160, easing = FastOutLinearInEasing)) +
                slideOutVertically(animationSpec = tween(160, easing = FastOutLinearInEasing)) { it / 16 },
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 420.dp)
                    .padding(horizontal = 20.dp)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(22.dp)),
                shape = RoundedCornerShape(22.dp),
                color = Oryvex.card,
                shadowElevation = 20.dp,
            ) {
                Column(
                    modifier = Modifier.padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (icon != null) {
                        Box(Modifier.align(Alignment.CenterHorizontally)) { icon() }
                    }
                    if (title != null) {
                        Box(Modifier.fillMaxWidth()) { title() }
                    }
                    if (text != null) {
                        Box(Modifier.fillMaxWidth()) { text() }
                    }
                    Spacer(Modifier.height(4.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (dismissButton != null) dismissButton()
                        confirmButton()
                    }
                }
            }
        }
    }
}

/**
 * Bottom-Side OryvexVPN SweetAlert card:
 * Appears smoothly from the side + bottom corner (RTL-aware) with redesigned glowing vector icons,
 * crisp accent border, responsive sizing, and coordinated IN/OUT slide+fade animations.
 */
@Composable
fun SweetAlertDialog(
    alert: DiagnosticAlert?,
    onDismiss: () -> Unit,
    onAction: (DiagnosticAlertActionId) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    var displayed by remember { mutableStateOf<DiagnosticAlert?>(alert) }
    var visible by remember { mutableStateOf(false) }

    LaunchedEffect(alert?.timestamp) {
        if (alert != null) {
            displayed = alert
            visible = true
        } else if (displayed != null) {
            visible = false
            delay(190)
            displayed = null
        }
    }

    val active = displayed ?: return

    fun closeWithAnim(after: () -> Unit) {
        if (!visible) return
        scope.launch {
            visible = false
            delay(185)
            displayed = null
            after()
        }
    }

    val accent = when (active.tone) {
        DiagnosticAlertTone.Error -> Color(0xFFEF4444)
        DiagnosticAlertTone.Warning -> Color(0xFFF59E0B)
        DiagnosticAlertTone.Success -> Color(0xFF22C55E)
        DiagnosticAlertTone.Info -> Oryvex.brand
    }

    Dialog(
        onDismissRequest = { closeWithAnim(onDismiss) },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                ) { closeWithAnim(onDismiss) }
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 18.dp),
            contentAlignment = Alignment.BottomEnd,
        ) {
            AnimatedVisibility(
                visible = visible,
                enter = slideInHorizontally(tween(240, easing = FastOutSlowInEasing)) { if (isRtl) -it / 2 else it / 2 } +
                    slideInVertically(tween(240, easing = FastOutSlowInEasing)) { it / 2 } +
                    fadeIn(tween(210, easing = FastOutSlowInEasing)) +
                    scaleIn(initialScale = 0.95f, animationSpec = tween(230, easing = FastOutSlowInEasing)),
                exit = slideOutHorizontally(tween(175, easing = FastOutLinearInEasing)) { if (isRtl) -it / 2 else it / 2 } +
                    slideOutVertically(tween(175, easing = FastOutLinearInEasing)) { it / 2 } +
                    fadeOut(tween(155, easing = FastOutLinearInEasing)) +
                    scaleOut(targetScale = 0.95f, animationSpec = tween(165, easing = FastOutLinearInEasing)),
            ) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 396.dp)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                        ) {}
                        .border(1.dp, accent.copy(alpha = 0.35f), RoundedCornerShape(20.dp)),
                    shape = RoundedCornerShape(20.dp),
                    color = Oryvex.card,
                    shadowElevation = 22.dp,
                ) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        // Subtle top accent bar
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(3.dp)
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(accent.copy(alpha = 0.9f), accent.copy(alpha = 0.25f)),
                                    ),
                                ),
                        )
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                SweetAlertBadgeIcon(tone = active.tone, size = 44.dp, pulse = true)
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = stringResource(active.titleRes),
                                        color = Color(0xFFF8FAFC),
                                        fontFamily = Vazirmatn,
                                        fontSize = 15.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .size(30.dp)
                                        .clip(CircleShape)
                                        .background(Oryvex.muted)
                                        .clickable { closeWithAnim(onDismiss) },
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        imageVector = Icons.Close,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp),
                                        tint = Oryvex.mutedForeground,
                                    )
                                }
                            }

                            Text(
                                text = stringResource(active.messageRes),
                                color = Color(0xFFCBD5E1),
                                fontFamily = Vazirmatn,
                                fontSize = 13.5.sp,
                                lineHeight = 20.sp,
                            )

                            if (!active.detail.isNullOrBlank()) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(Oryvex.background)
                                        .border(1.dp, Oryvex.border, RoundedCornerShape(12.dp))
                                        .padding(10.dp),
                                ) {
                                    Text(
                                        text = active.detail,
                                        color = Oryvex.mutedForeground,
                                        fontFamily = OryvexMonoFont(),
                                        fontSize = 11.sp,
                                        maxLines = 4,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }

                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                active.actions.forEach { act ->
                                    if (act.primary) {
                                        Button(
                                            onClick = { closeWithAnim { onAction(act.id) } },
                                            modifier = Modifier.fillMaxWidth(),
                                            colors = ButtonDefaults.buttonColors(containerColor = accent),
                                            shape = RoundedCornerShape(12.dp),
                                        ) {
                                            Text(
                                                text = stringResource(act.labelRes),
                                                color = Color.White,
                                                fontFamily = Vazirmatn,
                                                fontWeight = FontWeight.SemiBold,
                                            )
                                        }
                                    } else {
                                        OutlinedButton(
                                            onClick = { closeWithAnim { onAction(act.id) } },
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(12.dp),
                                        ) {
                                            Text(
                                                text = stringResource(act.labelRes),
                                                fontFamily = Vazirmatn,
                                            )
                                        }
                                    }
                                }
                                if (active.actions.none { it.id == DiagnosticAlertActionId.Dismiss }) {
                                    TextButton(
                                        onClick = { closeWithAnim(onDismiss) },
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text(
                                            text = stringResource(com.muvixo.oryvexvpn.R.string.alert_dismiss),
                                            color = Oryvex.mutedForeground,
                                            fontFamily = Vazirmatn,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
