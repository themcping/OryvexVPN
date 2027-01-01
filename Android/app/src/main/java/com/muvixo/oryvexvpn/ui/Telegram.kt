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
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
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

/** Telegram sky blue gradient accents. */
private val TelegramSky = Color(0xFF2AABEE)
private val TelegramBlue = Color(0xFF1D8CC4)
private val TelegramSurface = Color(0xFF090D16)

/** Opens the channel in the Telegram app, or the browser without it. */
fun openTelegram(context: Context) {
    val targetUrl = com.muvixo.oryvexvpn.MirrorClient.getTelegramUrl(context)
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

/**
 * Redesigned Telegram invite modal with obsidian-glass styling, responsive width,
 * and smooth coordinated IN & OUT animations (backdrop + card).
 */
@Composable
fun TelegramInvite(model: AppModel) {
    if (!model.telegramInvite) return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var visible by remember { mutableStateOf(false) }
    var closing by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visible = true }

    fun closeWithAnim(after: () -> Unit) {
        if (closing) return
        closing = true
        scope.launch {
            visible = false
            delay(190)
            after()
        }
    }

    Dialog(
        onDismissRequest = { closeWithAnim { model.closeTelegramInvite() } },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = { closeWithAnim { model.closeTelegramInvite() } },
                ),
            contentAlignment = Alignment.Center,
        ) {
            AnimatedVisibility(
                visible = visible,
                enter = fadeIn(tween(220, easing = FastOutSlowInEasing)),
                exit = fadeOut(tween(170, easing = FastOutLinearInEasing)),
                modifier = Modifier.fillMaxSize(),
            ) {
                Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.72f)))
            }

            AnimatedVisibility(
                visible = visible,
                enter = fadeIn(tween(230, easing = FastOutSlowInEasing)) +
                    scaleIn(initialScale = 0.92f, animationSpec = tween(240, easing = FastOutSlowInEasing)) +
                    slideInVertically(tween(240, easing = FastOutSlowInEasing)) { it / 12 },
                exit = fadeOut(tween(170, easing = FastOutLinearInEasing)) +
                    scaleOut(targetScale = 0.92f, animationSpec = tween(170, easing = FastOutLinearInEasing)) +
                    slideOutVertically(tween(170, easing = FastOutLinearInEasing)) { it / 14 },
            ) {
                val shape = RoundedCornerShape(26.dp)
                Box(
                    Modifier
                        .padding(horizontal = 20.dp)
                        .widthIn(max = 420.dp)
                        .fillMaxWidth()
                        .clip(shape)
                        .background(TelegramSurface)
                        .border(1.dp, Color.White.copy(alpha = 0.11f), shape)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = {},
                        ),
                ) {
                    // Ambient sky-blue radial aura at top
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(176.dp)
                            .drawBehind {
                                drawRect(
                                    Brush.radialGradient(
                                        colors = listOf(
                                            TelegramSky.copy(alpha = 0.28f),
                                            TelegramBlue.copy(alpha = 0.08f),
                                            Color.Transparent,
                                        ),
                                        center = Offset(size.width / 2f, 0f),
                                        radius = size.width * 0.72f,
                                    ),
                                )
                            },
                    )
                    // Top hairline accent
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(1.5.dp)
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color.Transparent, TelegramSky.copy(alpha = 0.85f), Color.Transparent),
                                ),
                            ),
                    )
                    // Close button top-end
                    Box(
                        Modifier
                            .align(Alignment.TopEnd)
                            .padding(14.dp)
                            .size(32.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White.copy(alpha = 0.05f))
                            .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(10.dp))
                            .clickable { closeWithAnim { model.closeTelegramInvite() } },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.X, stringResource(R.string.close), Modifier.size(16.dp), tint = Oryvex.mutedForeground)
                    }

                    Column(
                        Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 22.dp, vertical = 26.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        // Layered Telegram Emblem
                        Box(contentAlignment = Alignment.Center) {
                            Box(
                                Modifier
                                    .size(66.dp)
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(Brush.linearGradient(listOf(TelegramSky, TelegramBlue)))
                                    .border(1.dp, TelegramSky.copy(alpha = 0.6f), RoundedCornerShape(20.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(Icons.Send, null, Modifier.size(30.dp), tint = Color.White)
                            }
                            Box(
                                Modifier
                                    .align(Alignment.BottomEnd)
                                    .size(22.dp)
                                    .clip(CircleShape)
                                    .background(Oryvex.success)
                                    .border(2.dp, TelegramSurface, CircleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(Icons.Sparkles, null, Modifier.size(11.dp), tint = Color.White)
                            }
                        }

                        Spacer(Modifier.height(14.dp))

                        // Channel badge pill
                        Row(
                            Modifier
                                .clip(CircleShape)
                                .background(TelegramSky.copy(alpha = 0.12f))
                                .border(1.dp, TelegramSky.copy(alpha = 0.30f), CircleShape)
                                .padding(horizontal = 12.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(Icons.Send, null, Modifier.size(11.dp), tint = TelegramSky)
                            Text(
                                stringResource(R.string.telegram_channel),
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = Color(0xFF5CC6FA),
                                maxLines = 1,
                            )
                        }

                        Spacer(Modifier.height(10.dp))

                        Text(
                            stringResource(R.string.telegram_title),
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                            color = Color.White,
                            textAlign = TextAlign.Center,
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            stringResource(R.string.telegram_text),
                            style = MaterialTheme.typography.bodyMedium,
                            color = Oryvex.mutedForeground,
                            textAlign = TextAlign.Center,
                        )

                        Spacer(Modifier.height(16.dp))

                        // Clickable channel handle card
                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Color.White.copy(alpha = 0.04f))
                                    .border(1.dp, Color.White.copy(alpha = 0.09f), RoundedCornerShape(16.dp))
                                    .clickable {
                                        closeWithAnim {
                                            openTelegram(context)
                                            model.closeTelegramInvite()
                                        }
                                    }
                                    .padding(horizontal = 14.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Box(
                                    Modifier
                                        .size(36.dp)
                                        .clip(RoundedCornerShape(11.dp))
                                        .background(TelegramSky.copy(alpha = 0.16f)),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(Icons.ShieldCheck, null, Modifier.size(18.dp), tint = TelegramSky)
                                }
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        "@oryvexprojects",
                                        style = MaterialTheme.typography.titleSmall.copy(
                                            fontFamily = OryvexMonoFont(),
                                            fontWeight = FontWeight.SemiBold,
                                        ),
                                        color = Color.White,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        "t.me/oryvexprojects",
                                        style = MaterialTheme.typography.bodySmall.copy(
                                            fontFamily = OryvexMonoFont(),
                                            fontSize = 11.sp,
                                        ),
                                        color = Oryvex.mutedForeground,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Icon(Icons.ChevronRight, null, Modifier.size(18.dp), tint = TelegramSky)
                            }
                        }

                        Spacer(Modifier.height(18.dp))

                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            OutlinedButton(
                                onClick = { closeWithAnim { model.closeTelegramInvite() } },
                                modifier = Modifier.weight(1f).height(44.dp),
                                shape = RoundedCornerShape(13.dp),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Color.White.copy(alpha = 0.12f)),
                            ) {
                                Text(
                                    stringResource(R.string.telegram_not_now),
                                    color = Color(0xFFCBD5E1),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Button(
                                onClick = {
                                    closeWithAnim {
                                        openTelegram(context)
                                        model.closeTelegramInvite()
                                    }
                                },
                                modifier = Modifier.weight(1.35f).height(44.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = TelegramSky, contentColor = Color.White),
                                shape = RoundedCornerShape(13.dp),
                            ) {
                                Icon(Icons.Send, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(7.dp))
                                Text(
                                    stringResource(R.string.telegram_join),
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
