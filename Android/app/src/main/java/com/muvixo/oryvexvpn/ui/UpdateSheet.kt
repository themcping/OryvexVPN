package com.muvixo.oryvexvpn.ui

import android.text.format.Formatter
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.R
import com.muvixo.oryvexvpn.UpdateState

/**
 * Clean custom update modal (no release notes): announces the new version and shows live
 * in-app download progress and install controls.
 */
@Composable
fun UpdateSheet(model: AppModel) {
    val state = model.update
    val info = state.info ?: return
    val context = LocalContext.current
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visible = true }

    val busy = state is UpdateState.Downloading

    Dialog(
        onDismissRequest = { if (!busy) model.closeUpdateSheet() },
        properties = DialogProperties(
            dismissOnBackPress = !busy,
            dismissOnClickOutside = !busy,
            usePlatformDefaultWidth = false,
        ),
    ) {
        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(180)) + scaleIn(tween(200), initialScale = 0.94f),
            exit = fadeOut(tween(140)) + scaleOut(tween(140), targetScale = 0.95f),
        ) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp)
                    .clip(RoundedCornerShape(22.dp))
                    .background(Oryvex.popover)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(22.dp))
                    .padding(horizontal = 20.dp, vertical = 22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(
                    Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Oryvex.brand.copy(alpha = 0.14f))
                        .border(1.dp, Oryvex.brand.copy(alpha = 0.35f), RoundedCornerShape(16.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Download, null, Modifier.size(24.dp), tint = Oryvex.brand)
                }

                Spacer(Modifier.height(14.dp))
                Text(
                    stringResource(R.string.update_title),
                    style = MaterialTheme.typography.titleLarge,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(6.dp))
                Box(
                    Modifier
                        .clip(CircleShape)
                        .background(Oryvex.card)
                        .border(1.dp, Oryvex.border, CircleShape)
                        .padding(horizontal = 12.dp, vertical = 4.dp),
                ) {
                    Text(
                        stringResource(
                            R.string.update_version,
                            info.version,
                            Formatter.formatShortFileSize(context, info.size),
                        ),
                        style = MaterialTheme.typography.labelMedium,
                        color = Oryvex.brand,
                    )
                }

                if (model.running && state !is UpdateState.Downloading) {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        stringResource(R.string.update_vpn_note),
                        style = MaterialTheme.typography.bodySmall,
                        color = Oryvex.warning,
                        textAlign = TextAlign.Center,
                    )
                }

                Spacer(Modifier.height(18.dp))

                when (state) {
                    is UpdateState.Downloading -> {
                        val animProgress by animateFloatAsState(
                            targetValue = state.done.coerceIn(0f, 1f),
                            animationSpec = tween(220),
                            label = "updateProgress",
                        )
                        val pct = (state.done.coerceIn(0f, 1f) * 100).toInt()
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                stringResource(R.string.update_downloading, pct),
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                color = Oryvex.foreground,
                            )
                            Text(
                                "$pct%",
                                style = MaterialTheme.typography.labelMedium,
                                color = Oryvex.brand,
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(CircleShape)
                                .background(Oryvex.muted),
                        ) {
                            Box(
                                Modifier
                                    .fillMaxWidth(animProgress)
                                    .height(8.dp)
                                    .clip(CircleShape)
                                    .background(Oryvex.brand),
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        FillButton(
                            stringResource(R.string.cancel),
                            Icons.X,
                            { model.cancelUpdate() },
                            Modifier.fillMaxWidth(),
                        )
                    }

                    is UpdateState.Ready -> {
                        if (model.updateNeedsPermission) {
                            Text(
                                stringResource(R.string.update_allow),
                                style = MaterialTheme.typography.bodySmall,
                                textAlign = TextAlign.Center,
                            )
                            Spacer(Modifier.height(12.dp))
                        }
                        FillButton(
                            stringResource(R.string.update_install),
                            Icons.Download,
                            { model.installUpdate() },
                            Modifier.fillMaxWidth(),
                            primary = true,
                        )
                    }

                    is UpdateState.Failed -> {
                        Text(
                            stringResource(if (state.rejected) R.string.update_rejected else R.string.update_failed),
                            style = MaterialTheme.typography.bodySmall,
                            color = Oryvex.destructive,
                            textAlign = TextAlign.Center,
                        )
                        Spacer(Modifier.height(12.dp))
                        Actions(stringResource(R.string.update_retry), model)
                    }

                    else -> Actions(stringResource(R.string.update_now), model)
                }
            }
        }
    }
}

@Composable
private fun Actions(main: String, model: AppModel) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
        FillButton(stringResource(R.string.update_later), null, { model.postponeUpdate() }, Modifier.weight(1f))
        FillButton(main, Icons.Download, { model.downloadUpdate() }, Modifier.weight(1f), primary = true)
    }
}
