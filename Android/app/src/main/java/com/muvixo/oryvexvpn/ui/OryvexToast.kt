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
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.util.concurrent.atomic.AtomicLong

enum class OryvexToastKind { Success, Info, Warning, Error }

data class OryvexToastEvent(
    val id: Long,
    val message: String,
    val kind: OryvexToastKind = OryvexToastKind.Success,
    val durationMs: Long = 2600L,
)

/**
 * Custom OryvexVPN pill-shaped SweetAlert toast (dark slate #131B2E, crisp border,
 * circular outline status icon, smooth IN & OUT animation).
 */
object OryvexToast {
    private val seq = AtomicLong(1L)
    var current by mutableStateOf<OryvexToastEvent?>(null)
        private set

    fun show(message: String, kind: OryvexToastKind = OryvexToastKind.Success, durationMs: Long = 2600L) {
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
    // Retain last event so the OUT animation (slideOut + fadeOut + scaleOut) renders smoothly!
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
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(horizontal = 20.dp, vertical = 12.dp),
        contentAlignment = Alignment.TopCenter,
    ) {
        AnimatedVisibility(
            visible = event != null,
            enter = slideInVertically(
                animationSpec = tween(220, easing = FastOutSlowInEasing),
                initialOffsetY = { -it - 24 },
            ) + fadeIn(tween(180)) + scaleIn(initialScale = 0.94f, animationSpec = tween(200)),
            exit = slideOutVertically(
                animationSpec = tween(180, easing = FastOutLinearInEasing),
                targetOffsetY = { -it - 24 },
            ) + fadeOut(tween(160)) + scaleOut(targetScale = 0.94f, animationSpec = tween(160)),
        ) {
            val e = displayed ?: return@AnimatedVisibility
            val accent = when (e.kind) {
                OryvexToastKind.Success -> Color(0xFF22C55E)
                OryvexToastKind.Info -> Oryvex.brand
                OryvexToastKind.Warning -> Color(0xFFF59E0B)
                OryvexToastKind.Error -> Color(0xFFEF4444)
            }
            val symbol = when (e.kind) {
                OryvexToastKind.Success -> "✓"
                OryvexToastKind.Info -> "i"
                OryvexToastKind.Warning -> "!"
                OryvexToastKind.Error -> "✕"
            }

            Surface(
                shape = CircleShape,
                color = Color(0xFF131B2E),
                shadowElevation = 14.dp,
                modifier = Modifier
                    .border(1.dp, Color(0xFF1E293B), CircleShape)
                    .clickable { OryvexToast.dismiss() },
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(24.dp)
                            .clip(CircleShape)
                            .background(Color.Transparent)
                            .border(1.8.dp, accent, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(symbol, color = accent, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                    Text(
                        text = e.message,
                        color = Color(0xFFF8FAFC),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}
