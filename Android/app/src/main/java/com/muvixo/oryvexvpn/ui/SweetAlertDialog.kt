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
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
            enter = fadeIn(tween(200, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.93f, animationSpec = tween(210, easing = FastOutSlowInEasing)) +
                slideInVertically(animationSpec = tween(210, easing = FastOutSlowInEasing)) { it / 16 },
            exit = fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.93f, animationSpec = tween(150, easing = FastOutLinearInEasing)) +
                slideOutVertically(animationSpec = tween(150, easing = FastOutLinearInEasing)) { it / 18 },
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp)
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

@Composable
fun SweetAlertDialog(
    alert: DiagnosticAlert?,
    onDismiss: () -> Unit,
    onAction: (DiagnosticAlertActionId) -> Unit,
) {
    if (alert == null) return
    val scope = rememberCoroutineScope()
    var visible by remember(alert.timestamp) { mutableStateOf(false) }
    LaunchedEffect(alert.timestamp) { visible = true }

    fun closeWithAnim(after: () -> Unit) {
        scope.launch {
            visible = false
            delay(160)
            after()
        }
    }

    val accent = when (alert.tone) {
        DiagnosticAlertTone.Error -> Color(0xFFEF4444)
        DiagnosticAlertTone.Warning -> Color(0xFFF59E0B)
        DiagnosticAlertTone.Success -> Color(0xFF22C55E)
        DiagnosticAlertTone.Info -> Oryvex.primary
    }
    val glyph = when (alert.tone) {
        DiagnosticAlertTone.Error -> "!"
        DiagnosticAlertTone.Warning -> "⚠"
        DiagnosticAlertTone.Success -> "✓"
        DiagnosticAlertTone.Info -> "i"
    }

    Dialog(
        onDismissRequest = { closeWithAnim(onDismiss) },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(200, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.93f, animationSpec = tween(210, easing = FastOutSlowInEasing)) +
                slideInVertically(animationSpec = tween(210, easing = FastOutSlowInEasing)) { it / 16 },
            exit = fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.93f, animationSpec = tween(150, easing = FastOutLinearInEasing)) +
                slideOutVertically(animationSpec = tween(150, easing = FastOutLinearInEasing)) { it / 18 },
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(22.dp)),
                shape = RoundedCornerShape(22.dp),
                color = Oryvex.card,
                shadowElevation = 20.dp,
            ) {
                Column(
                    modifier = Modifier.padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(accent.copy(alpha = 0.16f))
                            .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(16.dp)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(glyph, color = accent, fontSize = 26.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(14.dp))
                    Text(
                        stringResource(alert.titleRes),
                        color = Color(0xFFF8FAFC),
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        stringResource(alert.messageRes),
                        color = Color(0xFFCBD5E1),
                        fontSize = 13.5.sp,
                        textAlign = TextAlign.Center,
                    )
                    if (!alert.detail.isNullOrBlank()) {
                        Spacer(Modifier.height(10.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Oryvex.background)
                                .border(1.dp, Oryvex.border, RoundedCornerShape(12.dp))
                                .padding(10.dp),
                        ) {
                            Text(
                                alert.detail,
                                color = Oryvex.mutedForeground,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.sp,
                                maxLines = 4,
                            )
                        }
                    }
                    Spacer(Modifier.height(18.dp))
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        alert.actions.forEach { act ->
                            if (act.primary) {
                                Button(
                                    onClick = { closeWithAnim { onAction(act.id) } },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.buttonColors(containerColor = accent),
                                    shape = RoundedCornerShape(12.dp),
                                ) {
                                    Text(stringResource(act.labelRes), color = Color.White, fontWeight = FontWeight.SemiBold)
                                }
                            } else {
                                OutlinedButton(
                                    onClick = { closeWithAnim { onAction(act.id) } },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp),
                                ) {
                                    Text(stringResource(act.labelRes))
                                }
                            }
                        }
                        if (alert.actions.none { it.id == DiagnosticAlertActionId.Dismiss }) {
                            TextButton(
                                onClick = { closeWithAnim(onDismiss) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(if (PersianDigits.isPersian()) "بستن" else "Dismiss", color = Oryvex.mutedForeground)
                            }
                        }
                    }
                }
            }
        }
    }
}
