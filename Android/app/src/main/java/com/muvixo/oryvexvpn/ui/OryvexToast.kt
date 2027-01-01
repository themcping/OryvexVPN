package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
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
    val durationMs: Long = 2600L,
)

/**
 * Minimalist OryvexVPN bottom toast: clean dark slate pill, subtle border, small circular icon,
 * smooth vertical fade IN & OUT animation.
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
        contentAlignment = Alignment.BottomCenter,
    ) {
        AnimatedVisibility(
            visible = event != null,
            enter = slideInVertically(
                animationSpec = tween(200, easing = FastOutSlowInEasing),
                initialOffsetY = { it / 2 },
            ) + fadeIn(tween(180, easing = FastOutSlowInEasing)),
            exit = slideOutVertically(
                animationSpec = tween(160, easing = FastOutLinearInEasing),
                targetOffsetY = { it / 2 },
            ) + fadeOut(tween(150, easing = FastOutLinearInEasing)),
        ) {
            val e = displayed ?: return@AnimatedVisibility
            val tone = when (e.kind) {
                OryvexToastKind.Success -> DiagnosticAlertTone.Success
                OryvexToastKind.Info -> DiagnosticAlertTone.Info
                OryvexToastKind.Warning -> DiagnosticAlertTone.Warning
                OryvexToastKind.Error -> DiagnosticAlertTone.Error
            }

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xFF131B2E),
                shadowElevation = 12.dp,
                modifier = Modifier
                    .widthIn(min = 180.dp, max = 340.dp)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(14.dp))
                    .clickable { OryvexToast.dismiss() },
            ) {
                Row(
                    modifier = Modifier
                        .background(Color(0xFF131B2E))
                        .padding(horizontal = 13.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    SweetAlertBadgeIcon(tone = tone, size = 26.dp, pulse = false)
                    Text(
                        text = e.message,
                        color = Color(0xFFF8FAFC),
                        fontFamily = Vazirmatn,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}
