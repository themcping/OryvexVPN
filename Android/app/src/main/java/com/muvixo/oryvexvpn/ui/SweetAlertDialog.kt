package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
import com.muvixo.oryvexvpn.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

internal fun sweetAlertAccent(tone: DiagnosticAlertTone): Color = when (tone) {
    DiagnosticAlertTone.Error -> Color(0xFFEF4444)
    DiagnosticAlertTone.Warning -> Color(0xFFF59E0B)
    DiagnosticAlertTone.Success -> Color(0xFF22C55E)
    DiagnosticAlertTone.Info -> Oryvex.brand
}

private fun actionIconFor(id: DiagnosticAlertActionId): ImageVector = when (id) {
    DiagnosticAlertActionId.RetryConnect -> Icons.RefreshCw
    DiagnosticAlertActionId.OpenWarpTools -> Icons.Globe
    DiagnosticAlertActionId.OpenServers -> Icons.Server
    DiagnosticAlertActionId.OpenSettings -> Icons.SlidersHorizontal
    DiagnosticAlertActionId.OpenLogs -> Icons.ScrollText
    DiagnosticAlertActionId.Dismiss -> Icons.X
}

/**
 * Circular vector badge for OryvexVPN SweetAlerts & Toasts with optional spring-pop,
 * soft ripple ring, and smooth path stroke-draw animation.
 */
@Composable
fun SweetAlertBadgeIcon(
    tone: DiagnosticAlertTone,
    size: Dp = 52.dp,
    pulse: Boolean = false,
) {
    val accent = sweetAlertAccent(tone)
    val popScale = remember(tone, pulse) { Animatable(if (pulse) 0.68f else 1f) }
    val drawProgress = remember(tone, pulse) { Animatable(if (pulse) 0f else 1f) }
    val ringProgress = remember(tone, pulse) { Animatable(if (pulse) 0f else 1f) }

    LaunchedEffect(tone, pulse) {
        if (pulse) {
            launch {
                popScale.animateTo(
                    targetValue = 1f,
                    animationSpec = spring(
                        dampingRatio = Spring.DampingRatioMediumBouncy,
                        stiffness = Spring.StiffnessMedium,
                    ),
                )
            }
            launch {
                delay(90)
                drawProgress.animateTo(1f, tween(340, easing = FastOutSlowInEasing))
            }
            launch {
                delay(60)
                ringProgress.animateTo(1f, tween(680, easing = FastOutSlowInEasing))
            }
        }
    }

    Box(
        modifier = Modifier.size(size),
        contentAlignment = Alignment.Center,
    ) {
        if (pulse && ringProgress.value < 0.99f) {
            val rp = ringProgress.value
            Canvas(modifier = Modifier.fillMaxSize()) {
                val r = (this.size.minDimension / 2f) * (0.94f + 0.36f * rp)
                drawCircle(
                    color = accent.copy(alpha = (1f - rp) * 0.48f),
                    radius = r,
                    style = Stroke(width = 1.6.dp.toPx()),
                )
            }
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .scale(popScale.value)
                .clip(CircleShape)
                .background(accent.copy(alpha = 0.15f))
                .border(1.dp, accent.copy(alpha = 0.32f), CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Canvas(modifier = Modifier.size(size * 0.5f)) {
                val w = this.size.width
                val h = this.size.height
                val cx = w / 2f
                val cy = h / 2f
                val r = minOf(w, h) * 0.44f
                val strokeW = (minOf(w, h) * 0.115f).coerceAtLeast(2.3f)
                val p = drawProgress.value

                when (tone) {
                    DiagnosticAlertTone.Success -> {
                        val full = Path().apply {
                            moveTo(cx - r * 0.8f, cy + r * 0.05f)
                            lineTo(cx - r * 0.2f, cy + r * 0.65f)
                            lineTo(cx + r * 0.85f, cy - r * 0.55f)
                        }
                        val out = Path()
                        val pm = PathMeasure()
                        pm.setPath(full, false)
                        pm.getSegment(0f, pm.length * p, out, true)
                        drawPath(
                            path = out,
                            color = accent,
                            style = Stroke(width = strokeW, cap = StrokeCap.Round, join = StrokeJoin.Round),
                        )
                    }

                    DiagnosticAlertTone.Error -> {
                        val d = r * 0.62f
                        val p1 = (p * 1.8f).coerceIn(0f, 1f)
                        val p2 = ((p - 0.38f) * 1.7f).coerceIn(0f, 1f)
                        if (p1 > 0f) {
                            drawLine(
                                color = accent,
                                start = Offset(cx - d, cy - d),
                                end = Offset(cx - d + 2f * d * p1, cy - d + 2f * d * p1),
                                strokeWidth = strokeW,
                                cap = StrokeCap.Round,
                            )
                        }
                        if (p2 > 0f) {
                            drawLine(
                                color = accent,
                                start = Offset(cx + d, cy - d),
                                end = Offset(cx + d - 2f * d * p2, cy - d + 2f * d * p2),
                                strokeWidth = strokeW,
                                cap = StrokeCap.Round,
                            )
                        }
                    }

                    DiagnosticAlertTone.Warning -> {
                        val pLine = (p * 1.5f).coerceIn(0f, 1f)
                        val pDot = ((p - 0.55f) * 2.2f).coerceIn(0f, 1f)
                        val startY = cy - r * 0.72f
                        val endY = cy + r * 0.18f
                        if (pLine > 0f) {
                            drawLine(
                                color = accent,
                                start = Offset(cx, startY),
                                end = Offset(cx, startY + (endY - startY) * pLine),
                                strokeWidth = strokeW,
                                cap = StrokeCap.Round,
                            )
                        }
                        if (pDot > 0f) {
                            drawCircle(
                                color = accent.copy(alpha = pDot),
                                radius = strokeW * 0.64f * pDot,
                                center = Offset(cx, cy + r * 0.68f),
                            )
                        }
                    }

                    DiagnosticAlertTone.Info -> {
                        val pDot = (p * 2.2f).coerceIn(0f, 1f)
                        val pLine = ((p - 0.25f) * 1.4f).coerceIn(0f, 1f)
                        if (pDot > 0f) {
                            drawCircle(
                                color = accent.copy(alpha = pDot),
                                radius = strokeW * 0.62f * pDot,
                                center = Offset(cx, cy - r * 0.62f),
                            )
                        }
                        if (pLine > 0f) {
                            val startY = cy - r * 0.12f
                            val endY = cy + r * 0.72f
                            drawLine(
                                color = accent,
                                start = Offset(cx, startY),
                                end = Offset(cx, startY + (endY - startY) * pLine),
                                strokeWidth = strokeW,
                                cap = StrokeCap.Round,
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Reusable custom OryvexVPN Slate-Dark modal with subtle accent highlight and smooth IN & OUT animations.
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
                scaleIn(initialScale = 0.94f, animationSpec = tween(210, easing = FastOutSlowInEasing)),
            exit = fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.95f, animationSpec = tween(150, easing = FastOutLinearInEasing)),
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 384.dp)
                    .padding(horizontal = 24.dp)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(22.dp)),
                shape = RoundedCornerShape(22.dp),
                color = Oryvex.card,
                shadowElevation = 20.dp,
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(2.dp)
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color.Transparent, Oryvex.brand.copy(alpha = 0.85f), Color.Transparent),
                                ),
                            ),
                    )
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
}

/**
 * Premium OryvexVPN SweetAlert modal:
 * tone-matched top accent glow & border, animated circular badge, localized typography & digits,
 * copyable technical details box, and action-specific icons with smooth fade+scale IN/OUT animations.
 */
@Composable
fun SweetAlertDialog(
    alert: DiagnosticAlert?,
    onDismiss: () -> Unit,
    onAction: (DiagnosticAlertActionId) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current
    var displayed by remember { mutableStateOf<DiagnosticAlert?>(alert) }
    var visible by remember { mutableStateOf(false) }
    var copied by remember { mutableStateOf(false) }

    LaunchedEffect(alert?.timestamp) {
        if (alert != null) {
            displayed = alert
            copied = false
            visible = true
        } else if (displayed != null) {
            visible = false
            delay(170)
            displayed = null
        }
    }

    LaunchedEffect(copied) {
        if (copied) {
            delay(1800)
            copied = false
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

    val accent = sweetAlertAccent(active.tone)
    val primaryActions = active.actions.filter { it.primary }
    val secondaryActions = active.actions.filter { !it.primary }

    Dialog(
        onDismissRequest = { closeWithAnim(onDismiss) },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF04070E).copy(alpha = 0.62f))
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                ) { closeWithAnim(onDismiss) }
                .padding(horizontal = 22.dp, vertical = 24.dp),
            contentAlignment = Alignment.Center,
        ) {
            AnimatedVisibility(
                visible = visible,
                enter = fadeIn(tween(190, easing = FastOutSlowInEasing)) +
                    scaleIn(initialScale = 0.92f, animationSpec = tween(220, easing = FastOutSlowInEasing)) +
                    slideInVertically(tween(220, easing = FastOutSlowInEasing)) { it / 16 },
                exit = fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                    scaleOut(targetScale = 0.95f, animationSpec = tween(155, easing = FastOutLinearInEasing)) +
                    slideOutVertically(tween(155, easing = FastOutLinearInEasing)) { it / 20 },
            ) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 382.dp)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                        ) {}
                        .border(1.dp, accent.copy(alpha = 0.32f), RoundedCornerShape(22.dp)),
                    shape = RoundedCornerShape(22.dp),
                    color = Oryvex.card,
                    shadowElevation = 24.dp,
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.verticalGradient(
                                    colors = listOf(accent.copy(alpha = 0.12f), Color.Transparent),
                                    startY = 0f,
                                    endY = 260f,
                                ),
                            ),
                    ) {
                        // Tone top accent line
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(2.5.dp)
                                .align(Alignment.TopCenter)
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(Color.Transparent, accent, Color.Transparent),
                                    ),
                                ),
                        )

                        // Top-end close button
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(top = 14.dp, end = 14.dp)
                                .size(30.dp)
                                .clip(CircleShape)
                                .background(Oryvex.muted.copy(alpha = 0.85f))
                                .border(1.dp, Oryvex.border, CircleShape)
                                .clickable { closeWithAnim(onDismiss) },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.X,
                                contentDescription = stringResource(R.string.close),
                                modifier = Modifier.size(14.dp),
                                tint = Oryvex.mutedForeground,
                            )
                        }

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = 22.dp, end = 22.dp, top = 28.dp, bottom = 20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            SweetAlertBadgeIcon(tone = active.tone, size = 58.dp, pulse = true)

                            Text(
                                text = PersianDigits.format(stringResource(active.titleRes)),
                                color = Color(0xFFF8FAFC),
                                fontFamily = OryvexUiFont(),
                                fontSize = 16.5.sp,
                                lineHeight = 23.sp,
                                fontWeight = FontWeight.Bold,
                                textAlign = TextAlign.Center,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )

                            Text(
                                text = PersianDigits.format(stringResource(active.messageRes)),
                                color = Color(0xFFCBD5E1),
                                fontFamily = OryvexUiFont(),
                                fontSize = 13.5.sp,
                                lineHeight = 20.5.sp,
                                textAlign = TextAlign.Center,
                            )

                            if (!active.detail.isNullOrBlank()) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(Oryvex.background.copy(alpha = 0.95f))
                                        .border(1.dp, Oryvex.border, RoundedCornerShape(12.dp)),
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .background(Oryvex.muted.copy(alpha = 0.35f))
                                            .padding(horizontal = 10.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                    ) {
                                        Text(
                                            text = stringResource(R.string.alert_technical_details),
                                            color = Oryvex.mutedForeground,
                                            fontFamily = OryvexUiFont(),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Medium,
                                        )
                                        Row(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(6.dp))
                                                .clickable {
                                                    clipboard.setText(AnnotatedString(active.detail))
                                                    copied = true
                                                }
                                                .padding(horizontal = 6.dp, vertical = 2.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                                        ) {
                                            Icon(
                                                imageVector = if (copied) Icons.Check else Icons.Copy,
                                                contentDescription = null,
                                                modifier = Modifier.size(12.dp),
                                                tint = if (copied) Color(0xFF22C55E) else Color(0xFFCBD5E1),
                                            )
                                            Text(
                                                text = stringResource(if (copied) R.string.copied else R.string.copy),
                                                color = if (copied) Color(0xFF22C55E) else Color(0xFFCBD5E1),
                                                fontFamily = OryvexUiFont(),
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Medium,
                                            )
                                        }
                                    }
                                    HorizontalDivider(color = Oryvex.border.copy(alpha = 0.7f))
                                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .heightIn(max = 96.dp)
                                                .verticalScroll(rememberScrollState())
                                                .padding(horizontal = 10.dp, vertical = 8.dp),
                                        ) {
                                            Text(
                                                text = active.detail,
                                                color = Color(0xFFCBD5E1),
                                                fontFamily = OryvexMonoFont(),
                                                fontSize = 11.sp,
                                                lineHeight = 16.sp,
                                            )
                                        }
                                    }
                                }
                            }

                            Spacer(Modifier.height(2.dp))

                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                primaryActions.forEach { act ->
                                    Button(
                                        onClick = { closeWithAnim { onAction(act.id) } },
                                        modifier = Modifier.fillMaxWidth().height(44.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = accent,
                                            contentColor = Color.White,
                                        ),
                                        shape = RoundedCornerShape(12.dp),
                                    ) {
                                        Icon(
                                            imageVector = actionIconFor(act.id),
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp),
                                        )
                                        Spacer(Modifier.width(7.dp))
                                        Text(
                                            text = stringResource(act.labelRes),
                                            color = Color.White,
                                            fontFamily = OryvexUiFont(),
                                            fontSize = 13.5.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }

                                if (secondaryActions.size == 2) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        secondaryActions.forEach { act ->
                                            OutlinedButton(
                                                onClick = { closeWithAnim { onAction(act.id) } },
                                                modifier = Modifier.weight(1f).height(42.dp),
                                                shape = RoundedCornerShape(12.dp),
                                                border = BorderStroke(1.dp, Oryvex.border),
                                                colors = ButtonDefaults.outlinedButtonColors(
                                                    containerColor = Oryvex.muted.copy(alpha = 0.7f),
                                                    contentColor = Color(0xFFE2E8F0),
                                                ),
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                            ) {
                                                Icon(
                                                    imageVector = actionIconFor(act.id),
                                                    contentDescription = null,
                                                    modifier = Modifier.size(14.dp),
                                                )
                                                Spacer(Modifier.width(6.dp))
                                                Text(
                                                    text = stringResource(act.labelRes),
                                                    fontFamily = OryvexUiFont(),
                                                    fontSize = 12.5.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                            }
                                        }
                                    }
                                } else {
                                    secondaryActions.forEach { act ->
                                        OutlinedButton(
                                            onClick = { closeWithAnim { onAction(act.id) } },
                                            modifier = Modifier.fillMaxWidth().height(42.dp),
                                            shape = RoundedCornerShape(12.dp),
                                            border = BorderStroke(1.dp, Oryvex.border),
                                            colors = ButtonDefaults.outlinedButtonColors(
                                                containerColor = Oryvex.muted.copy(alpha = 0.7f),
                                                contentColor = Color(0xFFE2E8F0),
                                            ),
                                        ) {
                                            Icon(
                                                imageVector = actionIconFor(act.id),
                                                contentDescription = null,
                                                modifier = Modifier.size(15.dp),
                                            )
                                            Spacer(Modifier.width(7.dp))
                                            Text(
                                                text = stringResource(act.labelRes),
                                                fontFamily = OryvexUiFont(),
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Medium,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                    }
                                }

                                if (active.actions.none { it.id == DiagnosticAlertActionId.Dismiss }) {
                                    TextButton(
                                        onClick = { closeWithAnim(onDismiss) },
                                        modifier = Modifier.fillMaxWidth().height(38.dp),
                                        shape = RoundedCornerShape(12.dp),
                                    ) {
                                        Text(
                                            text = stringResource(R.string.alert_dismiss),
                                            color = Oryvex.mutedForeground,
                                            fontFamily = OryvexUiFont(),
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Medium,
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
