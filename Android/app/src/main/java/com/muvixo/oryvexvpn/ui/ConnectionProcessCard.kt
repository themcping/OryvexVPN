package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R
import com.muvixo.oryvexvpn.VpnState
import com.muvixo.oryvexvpn.WayKind
import com.muvixo.oryvexvpn.Ways

private enum class ProcessStepState { DONE, ACTIVE, PENDING }

private data class ProcessStep(
    val label: String,
    val state: ProcessStepState,
    val meta: String? = null,
)

/**
 * Live Connection Process Card for OryvexVPN Direct (WARP) and Smart Tor.
 * Modern vertical timeline stepper with gradient progress rail, active stage highlight,
 * and smooth AnimatedVisibility enter/exit transitions.
 */
@Composable
fun ConnectionProcessCard(model: AppModel, modifier: Modifier = Modifier) {
    val status = model.status
    val selectedId = model.selected
    val isDirect = selectedId == Ways.idOf(WayKind.Warp)
    val isTor = selectedId == Ways.idOf(WayKind.Tor)
    val visible = status == VpnState.Status.Starting || status == VpnState.Status.Running

    AnimatedVisibility(
        visible = visible,
        enter = fadeIn(tween(180)) + expandVertically(tween(200)),
        exit = fadeOut(tween(150)) + shrinkVertically(tween(180)),
        modifier = modifier.fillMaxWidth(),
    ) {
        val connected = status == VpnState.Status.Running
        var exitGraceDone by remember(connected, model.health.exit) { mutableStateOf(false) }
        LaunchedEffect(connected, model.health.exit, model.health.delay) {
            if (!connected || model.health.exit != null) {
                exitGraceDone = false
            } else {
                delay(if (model.health.delay > 0) 5_000L else 12_000L)
                exitGraceDone = true
            }
        }
        val exitVerified = connected && (model.health.exit != null || exitGraceDone)
        val progressMsg = model.progressDetail.orEmpty()
        val pctSuffix = if (PersianDigits.isPersian()) "٪" else "%"
        val torPct = if (isTor) {
            if (connected) 100
            else Regex("(\\d{1,3})%").find(progressMsg)?.groupValues?.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 100) ?: 15
        } else 0

        val steps = if (isDirect) {
            val scanDone = connected || progressMsg.contains("verify", true) || progressMsg.contains("handshake", true)
            val cacheDone = connected || progressMsg.isNotBlank()
            listOf(
                ProcessStep(
                    label = stringResource(R.string.process_cache_lookup),
                    state = if (cacheDone) ProcessStepState.DONE else ProcessStepState.ACTIVE,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_fast_scan),
                    state = when {
                        scanDone -> ProcessStepState.DONE
                        cacheDone -> ProcessStepState.ACTIVE
                        else -> ProcessStepState.PENDING
                    },
                    meta = if (model.health.delay > 0) PersianDigits.formatMs(model.health.delay) else null,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_aether_handshake),
                    state = if (connected) ProcessStepState.DONE else if (scanDone) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_verify_exit),
                    state = if (exitVerified) ProcessStepState.DONE else if (connected) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                    meta = model.health.exit?.country?.let { countryName(it) },
                ),
            )
        } else if (isTor) {
            val preScanDone = connected || progressMsg.contains("wave", true) || progressMsg.contains("bootstrap", true) || torPct >= 15
            val wavesDone = connected || torPct >= 50
            listOf(
                ProcessStep(
                    label = stringResource(R.string.process_tor_prescan),
                    state = if (preScanDone) ProcessStepState.DONE else ProcessStepState.ACTIVE,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_tor_lanes),
                    state = if (wavesDone) ProcessStepState.DONE else if (preScanDone) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_tor_bootstrap),
                    state = if (connected || torPct >= 100) ProcessStepState.DONE else if (preScanDone) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                    meta = "${PersianDigits.format(torPct)}$pctSuffix",
                ),
                ProcessStep(
                    label = stringResource(R.string.process_tor_circuit),
                    state = if (exitVerified) ProcessStepState.DONE else if (connected || torPct >= 90) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                    meta = model.health.exit?.country?.let { countryName(it) },
                ),
            )
        } else {
            val hasStep = connected || model.progress != null || progressMsg.isNotBlank()
            val tunnelPhase = connected || model.progress == R.string.progress_starting || model.progress == R.string.progress_real_connectivity
            listOf(
                ProcessStep(
                    label = stringResource(R.string.process_step_init),
                    state = if (hasStep) ProcessStepState.DONE else ProcessStepState.ACTIVE,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_step_route),
                    state = when {
                        tunnelPhase -> ProcessStepState.DONE
                        hasStep -> ProcessStepState.ACTIVE
                        else -> ProcessStepState.PENDING
                    },
                    meta = if (model.health.delay > 0) PersianDigits.formatMs(model.health.delay) else null,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_step_tunnel),
                    state = if (connected) ProcessStepState.DONE else if (tunnelPhase) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                ),
                ProcessStep(
                    label = stringResource(R.string.process_step_verify),
                    state = if (exitVerified) ProcessStepState.DONE else if (connected) ProcessStepState.ACTIVE else ProcessStepState.PENDING,
                    meta = model.health.exit?.country?.let { countryName(it) },
                ),
            )
        }

        val targetPct = if (isTor) {
            torPct / 100f
        } else if (connected) {
            1f
        } else {
            ((steps.count { it.state == ProcessStepState.DONE } * 0.25f) + 0.15f).coerceAtMost(0.92f)
        }
        val animatedProgress by animateFloatAsState(
            targetValue = targetPct,
            animationSpec = tween(260),
            label = "processProgress",
        )

        val borderColor = if (connected) Oryvex.success.copy(alpha = 0.36f) else Color.White.copy(alpha = 0.09f)

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = Color(0xFF07090F),
            border = BorderStroke(1.dp, borderColor),
            tonalElevation = 0.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(26.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background((if (connected) Oryvex.success else Oryvex.primary).copy(alpha = 0.14f))
                                .border(1.dp, (if (connected) Oryvex.success else Oryvex.brand).copy(alpha = 0.35f), RoundedCornerShape(8.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = if (connected) Icons.ShieldCheck else Icons.Shield,
                                contentDescription = null,
                                modifier = Modifier.size(14.dp),
                                tint = if (connected) Oryvex.success else Oryvex.brand,
                            )
                        }
                        Text(
                            text = stringResource(when { isDirect -> R.string.process_title_direct; isTor -> R.string.process_title_tor; else -> R.string.process_title_generic }),
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold, fontSize = 12.5.sp),
                            color = Oryvex.foreground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Text(
                        text = "${PersianDigits.format((targetPct * 100).toInt())}$pctSuffix",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold, fontSize = 11.sp),
                        color = if (connected) Oryvex.success else Oryvex.brand,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background((if (connected) Oryvex.success else Oryvex.primary).copy(alpha = 0.14f))
                            .border(1.dp, (if (connected) Oryvex.success else Oryvex.brand).copy(alpha = 0.32f), CircleShape)
                            .padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                }

                Spacer(Modifier.height(10.dp))

                // Smooth gradient progress rail
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(5.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.06f)),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(animatedProgress.coerceIn(0f, 1f))
                            .height(5.dp)
                            .clip(CircleShape)
                            .background(
                                Brush.horizontalGradient(
                                    if (connected) listOf(Color(0xFF059669), Color(0xFF34D399))
                                    else listOf(Oryvex.primary, Oryvex.brand),
                                ),
                            ),
                    )
                }

                Spacer(Modifier.height(10.dp))

                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    steps.forEach { step ->
                        val isActive = step.state == ProcessStepState.ACTIVE
                        val isDone = step.state == ProcessStepState.DONE
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isActive) Oryvex.primary.copy(alpha = 0.08f) else Color.Transparent)
                                .then(
                                    if (isActive) Modifier.border(1.dp, Oryvex.brand.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                                    else Modifier,
                                )
                                .padding(horizontal = 8.dp, vertical = 5.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                when (step.state) {
                                    ProcessStepState.DONE -> Box(
                                        modifier = Modifier
                                            .size(17.dp)
                                            .clip(CircleShape)
                                            .background(Oryvex.success.copy(alpha = 0.18f))
                                            .border(1.dp, Oryvex.success.copy(alpha = 0.50f), CircleShape),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Icon(Icons.Check, null, Modifier.size(10.dp), tint = Oryvex.success)
                                    }
                                    ProcessStepState.ACTIVE -> Box(
                                        modifier = Modifier
                                            .size(17.dp)
                                            .clip(CircleShape)
                                            .background(Oryvex.primary.copy(alpha = 0.18f))
                                            .border(1.dp, Oryvex.brand.copy(alpha = 0.48f), CircleShape),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(11.dp),
                                            strokeWidth = 1.6.dp,
                                            color = Oryvex.brand,
                                            trackColor = Color.Transparent,
                                        )
                                    }
                                    ProcessStepState.PENDING -> Box(
                                        modifier = Modifier
                                            .size(17.dp)
                                            .clip(CircleShape)
                                            .background(Color.White.copy(alpha = 0.03f))
                                            .border(1.dp, Color.White.copy(alpha = 0.12f), CircleShape),
                                    )
                                }
                                Text(
                                    text = step.label,
                                    style = MaterialTheme.typography.bodySmall.copy(
                                        fontSize = 11.5.sp,
                                        fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Normal,
                                    ),
                                    color = when {
                                        isActive -> Color.White
                                        isDone -> Color(0xFFE2E8F0)
                                        else -> Color(0xFF64748B)
                                    },
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            if (!step.meta.isNullOrBlank()) {
                                Text(
                                    text = step.meta,
                                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold),
                                    color = if (isDone) Oryvex.success else Color(0xFFCBD5E1),
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(if (isDone) Oryvex.success.copy(alpha = 0.10f) else Color.White.copy(alpha = 0.05f))
                                        .border(1.dp, if (isDone) Oryvex.success.copy(alpha = 0.30f) else Color.White.copy(alpha = 0.10f), RoundedCornerShape(6.dp))
                                        .padding(horizontal = 6.dp, vertical = 2.dp),
                                )
                            }
                        }
                    }
                }

                if (!connected && progressMsg.isNotBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White.copy(alpha = 0.03f))
                            .border(1.dp, Color.White.copy(alpha = 0.06f), RoundedCornerShape(10.dp))
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(Icons.Globe, null, Modifier.size(13.dp), tint = Oryvex.brand)
                        Text(
                            text = progressMsg,
                            style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.5.sp),
                            color = Color(0xFFCBD5E1),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}
