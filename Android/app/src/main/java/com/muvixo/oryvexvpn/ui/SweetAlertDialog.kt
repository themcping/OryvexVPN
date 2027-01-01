package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.muvixo.oryvexvpn.DiagnosticAlert
import com.muvixo.oryvexvpn.DiagnosticAlertActionId
import com.muvixo.oryvexvpn.DiagnosticAlertTone
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Minimalist circular vector icon for OryvexVPN SweetAlerts & Toasts:
 * soft tinted circle with crisp geometric stroke — no nested squares, gradients, or pulsing halos.
 */
@Composable
fun SweetAlertBadgeIcon(
    tone: DiagnosticAlertTone,
    size: Dp = 48.dp,
    pulse: Boolean = false,
) {
    val accent = when (tone) {
        DiagnosticAlertTone.Error -> Color(0xFFEF4444)
        DiagnosticAlertTone.Warning -> Color(0xFFF59E0B)
        DiagnosticAlertTone.Success -> Color(0xFF22C55E)
        DiagnosticAlertTone.Info -> Oryvex.brand
    }

    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(accent.copy(alpha = 0.14f)),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.size(size * 0.5f)) {
            val w = this.size.width
            val h = this.size.height
            val cx = w / 2f
            val cy = h / 2f
            val r = minOf(w, h) * 0.44f
            val strokeW = (minOf(w, h) * 0.11f).coerceAtLeast(2.2f)

            when (tone) {
                DiagnosticAlertTone.Success -> {
                    val check = Path().apply {
                        moveTo(cx - r * 0.8f, cy + r * 0.05f)
                        lineTo(cx - r * 0.2f, cy + r * 0.65f)
                        lineTo(cx + r * 0.85f, cy - r * 0.55f)
                    }
                    drawPath(
                        path = check,
                        color = accent,
                        style = Stroke(width = strokeW, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                }

                DiagnosticAlertTone.Error -> {
                    val d = r * 0.62f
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
                    drawLine(
                        color = accent,
                        start = Offset(cx, cy - r * 0.72f),
                        end = Offset(cx, cy + r * 0.18f),
                        strokeWidth = strokeW,
                        cap = StrokeCap.Round,
                    )
                    drawCircle(
                        color = accent,
                        radius = strokeW * 0.62f,
                        center = Offset(cx, cy + r * 0.68f),
                    )
                }

                DiagnosticAlertTone.Info -> {
                    drawCircle(
                        color = accent,
                        radius = strokeW * 0.6f,
                        center = Offset(cx, cy - r * 0.62f),
                    )
                    drawLine(
                        color = accent,
                        start = Offset(cx, cy - r * 0.12f),
                        end = Offset(cx, cy + r * 0.72f),
                        strokeWidth = strokeW,
                        cap = StrokeCap.Round,
                    )
                }
            }
        }
    }
}

/**
 * Reusable custom OryvexVPN flat Slate-Dark modal with smooth IN & OUT animations.
 * Replaces all default Material3 AlertDialogs.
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
            delay(160)
            after()
        }
    }

    Dialog(
        onDismissRequest = { dismissWithAnim(onDismissRequest) },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(190, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.95f, animationSpec = tween(200, easing = FastOutSlowInEasing)),
            exit = fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.95f, animationSpec = tween(150, easing = FastOutLinearInEasing)),
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 380.dp)
                    .padding(horizontal = 24.dp)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(20.dp)),
                shape = RoundedCornerShape(20.dp),
                color = Oryvex.card,
                shadowElevation = 18.dp,
            ) {
                Column(
                    modifier = Modifier.padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (icon != null) {
                        Box(Modifier.align(Alignment.CenterHorizontally)) { icon() }
                    }
                    if (title != null) {
                        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { title() }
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
 * Minimalist centered OryvexVPN SweetAlert modal:
 * clean circular icon centered at top, centered title & message, subtle corner X close button,
 * and clean bottom actions with smooth fade+scale IN/OUT animations.
 */
@Composable
fun SweetAlertDialog(
    alert: DiagnosticAlert?,
    onDismiss: () -> Unit,
    onAction: (DiagnosticAlertActionId) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var displayed by remember { mutableStateOf<DiagnosticAlert?>(alert) }
    var visible by remember { mutableStateOf(false) }

    LaunchedEffect(alert?.timestamp) {
        if (alert != null) {
            displayed = alert
            visible = true
        } else if (displayed != null) {
            visible = false
            delay(170)
            displayed = null
        }
    }

    val active = displayed ?: return

    fun closeWithAnim(after: () -> Unit) {
        if (!visible) return
        scope.launch {
            visible = false
            delay(165)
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
                .padding(horizontal = 24.dp, vertical = 24.dp),
            contentAlignment = Alignment.Center,
        ) {
            AnimatedVisibility(
                visible = visible,
                enter = fadeIn(tween(190, easing = FastOutSlowInEasing)) +
                    scaleIn(initialScale = 0.94f, animationSpec = tween(210, easing = FastOutSlowInEasing)) +
                    slideInVertically(tween(210, easing = FastOutSlowInEasing)) { it / 18 },
                exit = fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                    scaleOut(targetScale = 0.95f, animationSpec = tween(155, easing = FastOutLinearInEasing)) +
                    slideOutVertically(tween(155, easing = FastOutLinearInEasing)) { it / 20 },
            ) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 360.dp)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                        ) {}
                        .border(1.dp, Oryvex.border, RoundedCornerShape(22.dp)),
                    shape = RoundedCornerShape(22.dp),
                    color = Oryvex.card,
                    shadowElevation = 20.dp,
                ) {
                    Box(modifier = Modifier.fillMaxWidth().padding(20.dp)) {
                        // Subtle top-end close button
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(Oryvex.muted.copy(alpha = 0.7f))
                                .clickable { closeWithAnim(onDismiss) },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.X,
                                contentDescription = null,
                                modifier = Modifier.size(14.dp),
                                tint = Oryvex.mutedForeground,
                            )
                        }

                        Column(
                            modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            SweetAlertBadgeIcon(tone = active.tone, size = 52.dp)

                            Text(
                                text = stringResource(active.titleRes),
                                color = Color(0xFFF8FAFC),
                                fontFamily = Vazirmatn,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                textAlign = TextAlign.Center,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )

                            Text(
                                text = stringResource(active.messageRes),
                                color = Color(0xFFCBD5E1),
                                fontFamily = Vazirmatn,
                                fontSize = 13.5.sp,
                                lineHeight = 20.sp,
                                textAlign = TextAlign.Center,
                            )

                            if (!active.detail.isNullOrBlank()) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(Oryvex.background)
                                        .border(1.dp, Oryvex.border, RoundedCornerShape(10.dp))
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

                            Spacer(Modifier.height(2.dp))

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
