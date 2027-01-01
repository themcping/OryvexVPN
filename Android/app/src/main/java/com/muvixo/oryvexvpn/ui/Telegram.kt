package com.muvixo.oryvexvpn.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** OryvexVPN's Telegram channel, for news and new versions; the same one Windows links to. */
const val TELEGRAM_CHANNEL = "https://t.me/oryvexprojects"

/** Telegram's own blue, for the button that opens it. */
private val TelegramBlue = Color(0xFF229ED9)

/** The megaphone's soft gold accent. */
private val Gold = Color(0xFFF2B53A)

/** Opens the channel in the Telegram app, or the browser without it. */
fun openTelegram(context: Context) {
    val targetUrl = com.muvixo.oryvexvpn.MirrorClient.getTelegramUrl(context)
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

/**
 * Asks once, a little after OryvexVPN opens, whether the user wants to follow the Telegram channel;
 * Settings keeps a link to it for later. Smooth coordinated IN & OUT animation.
 */
@Composable
fun TelegramInvite(model: AppModel) {
    if (!model.telegramInvite) return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visible = true }

    fun closeWithAnim(after: () -> Unit) {
        if (!visible) return
        scope.launch {
            visible = false
            delay(175)
            after()
        }
    }

    Dialog(
        onDismissRequest = { closeWithAnim { model.closeTelegramInvite() } },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(210, easing = FastOutSlowInEasing)) +
                scaleIn(initialScale = 0.94f, animationSpec = tween(220, easing = FastOutSlowInEasing)) +
                slideInVertically(tween(220, easing = FastOutSlowInEasing)) { it / 14 },
            exit = fadeOut(tween(160, easing = FastOutLinearInEasing)) +
                scaleOut(targetScale = 0.94f, animationSpec = tween(160, easing = FastOutLinearInEasing)) +
                slideOutVertically(tween(160, easing = FastOutLinearInEasing)) { it / 16 },
        ) {
            val shape = RoundedCornerShape(22.dp)
            Box(
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 22.dp)
                    .clip(shape)
                    .background(Oryvex.popover)
                    .border(1.dp, Oryvex.border, shape),
            ) {
                Box(
                    Modifier.fillMaxWidth().height(180.dp).drawBehind {
                        drawRect(Brush.radialGradient(listOf(Gold.copy(alpha = 0.28f), Color.Transparent), center = Offset(size.width / 2, 0f), radius = size.width * 0.62f))
                    },
                )
                Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("📣", fontSize = 64.sp)
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.telegram_title), style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(8.dp))
                    Text(stringResource(R.string.telegram_text), style = MaterialTheme.typography.bodyMedium, color = Oryvex.mutedForeground, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(12.dp))
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        Text("@oryvexprojects · t.me/oryvexprojects", style = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont()), color = Oryvex.mutedForeground)
                    }
                    Spacer(Modifier.height(20.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = { closeWithAnim { model.closeTelegramInvite() } }) {
                            Text(stringResource(R.string.telegram_not_now), color = Oryvex.foreground)
                        }
                        Button(
                            onClick = {
                                closeWithAnim {
                                    openTelegram(context)
                                    model.closeTelegramInvite()
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = TelegramBlue, contentColor = Color.White),
                            shape = ItemShape,
                        ) {
                            Icon(Icons.Send, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(stringResource(R.string.telegram_join))
                        }
                    }
                }
            }
        }
    }
}
