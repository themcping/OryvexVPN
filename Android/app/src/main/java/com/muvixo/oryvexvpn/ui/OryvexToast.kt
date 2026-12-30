package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.DiagnosticAlertTone
import kotlinx.coroutines.delay
import java.util.concurrent.atomic.AtomicLong

enum class OryvexToastKind { Success, Info, Warning, Error }

data class OryvexToastEvent(
    val id: Long,
    val message: String,
    val kind: OryvexToastKind = OryvexToastKind.Success,
    val durationMs: Long = 2800L,
)

/**
 * Custom OryvexVPN bottom-side SweetAlert toast (dark slate #131B2E, glowing vector badge icon,
 * RTL-aware side+bottom diagonal slide IN & OUT animation).
 */
object OryvexToast {
    private val seq = AtomicLong(1L)
    var current by mutableStateOf<OryvexToastEvent?>(null)
        private set

    fun show(message: String, kind: OryvexToastKind = OryvexToastKind.Success, durationMs: Long = 2800L) {
        current = OryvexToastEvent(
            id = seq.incrementAndGet(),
            message = message,
            kind = kind,
            durationMs = durationMs,
        )
    }

    fun dismiss() {
        current = null
    }
}

@Composable
fun OryvexToastHost(modifier: Modifier = Modifier) {
    val event = OryvexToast.current
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    // Retain last event so the OUT animation (slideOut + fadeOut + scaleOut) renders smoothly.
    var displayed by remember { mutableStateOf<OryvexToastEvent?>(null) }
    if (event != null) {
        displayed = event
    }

    LaunchedEffect(event?.id) {
        val active = event ?: return@LaunchedEffect
        delay(active.durationMs)
        if (OryvexToast.current?.id == active.id) {
            OryvexToast.dismiss()
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .padding(start = 16.dp, end = 16.dp, bottom = 84.dp),
        contentAlignment = Alignment.BottomEnd,
    ) {
        AnimatedVisibility(
            visible = event != null,
            enter = slideInHorizontally(
                animationSpec = tween(240, easing = FastOutSlowInEasing),
                initialOffsetX = { if (isRtl) -it / 2 else it / 2 },
            ) + slideInVertically(
                animationSpec = tween(240, easing = FastOutSlowInEasing),
                initialOffsetY = { it / 2 },
            ) + fadeIn(tween(200, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.94f, animationSpec = tween(220, easing = FastOutSlowInEasing)),
            exit = slideOutHorizontally(
                animationSpec = tween(180, easing = FastOutLinearInEasing),
                targetOffsetX = { if (isRtl) -it / 2 else it / 2 },
            ) + slideOutVertically(
                animationSpec = tween(180, easing = FastOutLinearInEasing),
                targetOffsetY = { it / 2 },
            ) + fadeOut(tween(160, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.94f, animationSpec = tween(170, easing = FastOutLinearInEasing)),
        ) {
            val e = displayed ?: return@AnimatedVisibility
            val tone = when (e.kind) {
                OryvexToastKind.Success -> DiagnosticAlertTone.Success
                OryvexToastKind.Info -> DiagnosticAlertTone.Info
                OryvexToastKind.Warning -> DiagnosticAlertTone.Warning
                OryvexToastKind.Error -> DiagnosticAlertTone.Error
            }
            val accent = when (e.kind) {
                OryvexToastKind.Success -> Color(0xFF22C55E)
                OryvexToastKind.Info -> Oryvex.brand
                OryvexToastKind.Warning -> Color(0xFFF59E0B)
                OryvexToastKind.Error -> Color(0xFFEF4444)
            }

            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color(0xFF131B2E),
                shadowElevation = 18.dp,
                modifier = Modifier
                    .widthIn(min = 210.dp, max = 360.dp)
                    .border(1.dp, accent.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
                    .clickable { OryvexToast.dismiss() },
            ) {
                Row(
                    modifier = Modifier
                        .background(Color(0xFF131B2E))
                        .padding(horizontal = 14.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    SweetAlertBadgeIcon(tone = tone, size = 34.dp, pulse = false)
                    Text(
                        text = e.message,
                        color = Color(0xFFF8FAFC),
                        fontFamily = Vazirmatn,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}
