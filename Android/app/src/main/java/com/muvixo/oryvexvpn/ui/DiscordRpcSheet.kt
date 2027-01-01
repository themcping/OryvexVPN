package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.DiscordRpcManager
import com.muvixo.oryvexvpn.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun DiscordRpcSheet(onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    val theme = OryvexThemes.byId(OryvexPrefs.currentThemeId)
    val initial = remember { DiscordRpcManager.loadConfig(ctx) }
    val scope = rememberCoroutineScope()

    var enabled by remember { mutableStateOf(initial.enabled) }
    var token by remember { mutableStateOf(initial.token) }
    var showToken by remember { mutableStateOf(false) }
    var clientId by remember { mutableStateOf(initial.clientId) }
    var showServer by remember { mutableStateOf(initial.showServer) }
    var showCountry by remember { mutableStateOf(initial.showCountry) }
    var showProtocol by remember { mutableStateOf(initial.showProtocol) }
    var showTimer by remember { mutableStateOf(initial.showTimer) }
    var showWhenDisconnected by remember { mutableStateOf(initial.showWhenDisconnected) }
    var autoReconnect by remember { mutableStateOf(initial.autoReconnect) }

    var actionPending by remember { mutableStateOf<String?>(null) } // "disconnect" | "reconnect" | "test"
    var cooldown by remember { mutableStateOf(false) }
    var feedbackMessage by remember { mutableStateOf<String?>(null) }
    var feedbackOk by remember { mutableStateOf(false) }

    val status = DiscordRpcManager.liveStatus
    val lastSyncedAt = DiscordRpcManager.lastSyncedAtMs
    val managerBusy = DiscordRpcManager.actionBusy
    val isBusy = actionPending != null || managerBusy || cooldown

    fun triggerCooldown() {
        cooldown = true
        scope.launch {
            delay(1_200L)
            cooldown = false
        }
    }

    fun buildConfig() = DiscordRpcManager.Config(
        enabled = enabled,
        token = token.trim(),
        clientId = clientId.trim(),
        showServer = showServer,
        showCountry = showCountry,
        showProtocol = showProtocol,
        showTimer = showTimer,
        showWhenDisconnected = showWhenDisconnected,
        autoReconnect = autoReconnect,
    )

    fun persist(applyNow: Boolean = true) {
        DiscordRpcManager.saveConfig(ctx, buildConfig(), applyNow = applyNow)
    }

    val switchColors = SwitchDefaults.colors(
        checkedThumbColor = Color.White,
        checkedTrackColor = theme.primary,
        uncheckedThumbColor = Color(0xFF94A3B8),
        uncheckedTrackColor = OryvexThemes.canvas,
        uncheckedBorderColor = OryvexThemes.border,
    )
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = theme.hi,
        focusedLabelColor = theme.hi,
        unfocusedBorderColor = OryvexThemes.border,
        unfocusedLabelColor = Color(0xFF94A3B8),
        focusedTextColor = Color.White,
        unfocusedTextColor = Color.White,
        cursorColor = theme.hi,
    )

    val rawStatusColor = when (status) {
        is DiscordRpcManager.RpcStatus.Connected -> Color(0xFF22C55E)
        is DiscordRpcManager.RpcStatus.Connecting,
        is DiscordRpcManager.RpcStatus.Reconnecting -> Color(0xFFF59E0B)
        is DiscordRpcManager.RpcStatus.Error -> Color(0xFFEF4444)
        is DiscordRpcManager.RpcStatus.NotConfigured -> Color(0xFF38BDF8)
        is DiscordRpcManager.RpcStatus.Disconnected,
        is DiscordRpcManager.RpcStatus.Disabled -> Color(0xFF64748B)
    }
    val statusColor by animateColorAsState(
        targetValue = rawStatusColor,
        animationSpec = tween(220),
        label = "discordStatusColor",
    )

    val statusLabel = when (status) {
        is DiscordRpcManager.RpcStatus.Connected -> stringResource(R.string.discord_status_connected, status.username)
        is DiscordRpcManager.RpcStatus.Connecting -> stringResource(R.string.discord_status_connecting)
        is DiscordRpcManager.RpcStatus.Reconnecting -> stringResource(R.string.discord_status_reconnecting)
        is DiscordRpcManager.RpcStatus.Disconnected -> stringResource(R.string.discord_status_disconnected)
        is DiscordRpcManager.RpcStatus.Error -> when (status.code) {
            "invalid_token" -> stringResource(R.string.discord_err_invalid_token)
            else -> stringResource(R.string.discord_status_error, status.message)
        }
        is DiscordRpcManager.RpcStatus.NotConfigured -> stringResource(R.string.discord_status_no_token)
        is DiscordRpcManager.RpcStatus.Disabled -> stringResource(R.string.discord_status_disabled)
    }

    val lastSyncedLabel = remember(lastSyncedAt) {
        if (lastSyncedAt > 0L) {
            SimpleDateFormat("HH:mm:ss", Locale.US).format(Date(lastSyncedAt))
        } else ""
    }

    val isInProgress = status is DiscordRpcManager.RpcStatus.Connecting || status is DiscordRpcManager.RpcStatus.Reconnecting
    val canDisconnect = enabled && !isBusy && (
        status is DiscordRpcManager.RpcStatus.Connected ||
            status is DiscordRpcManager.RpcStatus.Connecting ||
            status is DiscordRpcManager.RpcStatus.Reconnecting
        )
    val canReconnect = enabled && !isBusy

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .imePadding()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        shape = RoundedCornerShape(22.dp),
        color = OryvexThemes.tile,
        border = BorderStroke(1.dp, OryvexThemes.border),
    ) {
        Column(
            modifier = Modifier
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        stringResource(R.string.discord_rpc_title),
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        stringResource(R.string.discord_rpc_desc),
                        color = Color(0xFF94A3B8),
                        fontSize = 12.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                TextButton(onClick = { persist(applyNow = false); onDismiss() }) {
                    Text(stringResource(R.string.close), color = theme.hi, maxLines = 1, softWrap = false)
                }
            }

            // Live status card + last synced timestamp
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(OryvexThemes.canvas)
                    .border(1.dp, statusColor.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (isInProgress) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(14.dp),
                            strokeWidth = 2.dp,
                            color = statusColor,
                        )
                    } else {
                        Box(modifier = Modifier.size(10.dp).clip(CircleShape).background(statusColor))
                    }
                    Text(
                        statusLabel,
                        color = Color(0xFFE2E8F0),
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                }
                if (lastSyncedLabel.isNotEmpty()) {
                    Text(
                        stringResource(R.string.discord_last_synced, lastSyncedLabel),
                        color = Color(0xFF94A3B8),
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            // Master Enable / Disable switch
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(OryvexThemes.canvas)
                    .border(1.dp, OryvexThemes.border, RoundedCornerShape(14.dp))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    stringResource(R.string.discord_rpc_enable),
                    color = Color.White,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                    modifier = Modifier.weight(1f),
                )
                Switch(
                    checked = enabled,
                    onCheckedChange = { v ->
                        enabled = v
                        feedbackMessage = null
                        persist(applyNow = true)
                    },
                    colors = switchColors,
                )
            }

            // Connection control buttons: Disconnect + Reconnect / Restart
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlineButton(
                    text = if (actionPending == "disconnect") {
                        stringResource(R.string.discord_disconnecting)
                    } else {
                        stringResource(R.string.discord_disconnect_btn)
                    },
                    onClick = {
                        actionPending = "disconnect"
                        feedbackMessage = null
                        DiscordRpcManager.disconnect(ctx) {
                            scope.launch {
                                actionPending = null
                                triggerCooldown()
                                feedbackOk = true
                                feedbackMessage = ctx.getString(R.string.discord_disconnected_toast)
                                OryvexToast.show(ctx.getString(R.string.discord_disconnected_toast), OryvexToastKind.Info)
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                    enabled = canDisconnect,
                )
                OutlineButton(
                    text = if (actionPending == "reconnect") {
                        stringResource(R.string.discord_reconnecting_btn)
                    } else {
                        stringResource(R.string.discord_reconnect_btn)
                    },
                    onClick = {
                        persist(applyNow = false)
                        actionPending = "reconnect"
                        feedbackMessage = null
                        DiscordRpcManager.reconnect(ctx) { res ->
                            scope.launch {
                                actionPending = null
                                triggerCooldown()
                                when (res) {
                                    is DiscordRpcManager.RpcStatus.Connected -> {
                                        feedbackOk = true
                                        feedbackMessage = ctx.getString(R.string.discord_reconnected_toast, res.username)
                                        OryvexToast.show(ctx.getString(R.string.discord_reconnected_toast, res.username), OryvexToastKind.Success)
                                    }
                                    is DiscordRpcManager.RpcStatus.NotConfigured -> {
                                        feedbackOk = false
                                        feedbackMessage = ctx.getString(R.string.discord_status_no_token)
                                    }
                                    is DiscordRpcManager.RpcStatus.Error -> {
                                        feedbackOk = false
                                        feedbackMessage = if (res.code == "invalid_token") {
                                            ctx.getString(R.string.discord_err_invalid_token)
                                        } else {
                                            ctx.getString(R.string.discord_status_error, res.message)
                                        }
                                    }
                                    else -> {
                                        feedbackOk = false
                                        feedbackMessage = ctx.getString(R.string.discord_status_reconnecting)
                                    }
                                }
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                    enabled = canReconnect,
                )
            }

            // Credentials & Gateway fields
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(OryvexThemes.canvas)
                    .border(1.dp, OryvexThemes.border, RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = token,
                    onValueChange = { token = it },
                    label = { Text(stringResource(R.string.discord_token_label)) },
                    placeholder = { Text(stringResource(R.string.discord_token_hint), maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    singleLine = true,
                    visualTransformation = if (showToken) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        TextButton(onClick = { showToken = !showToken }) {
                            Text(
                                stringResource(if (showToken) R.string.discord_hide else R.string.discord_show),
                                color = theme.hi,
                                fontSize = 11.5.sp,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    },
                    colors = fieldColors,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                Text(
                    stringResource(R.string.discord_token_privacy_note),
                    color = Color(0xFF94A3B8),
                    fontSize = 11.sp,
                    lineHeight = 16.sp,
                )
                OutlinedTextField(
                    value = clientId,
                    onValueChange = { clientId = it.filter { ch -> ch.isDigit() } },
                    label = { Text(stringResource(R.string.discord_app_id_label)) },
                    singleLine = true,
                    colors = fieldColors,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            // Privacy & Display Toggles + Auto-Reconnect (smoothly animated)
            AnimatedVisibility(
                visible = enabled,
                enter = expandVertically(tween(220)) + fadeIn(tween(180)),
                exit = shrinkVertically(tween(180)) + fadeOut(tween(150)),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(OryvexThemes.canvas)
                        .border(1.dp, OryvexThemes.border, RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        stringResource(R.string.discord_privacy_section),
                        color = theme.hi,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                    )
                    val toggles = listOf(
                        Triple(stringResource(R.string.discord_show_server), showServer) { v: Boolean -> showServer = v; persist(true) },
                        Triple(stringResource(R.string.discord_show_country), showCountry) { v: Boolean -> showCountry = v; persist(true) },
                        Triple(stringResource(R.string.discord_show_protocol), showProtocol) { v: Boolean -> showProtocol = v; persist(true) },
                        Triple(stringResource(R.string.discord_show_timer), showTimer) { v: Boolean -> showTimer = v; persist(true) },
                        Triple(stringResource(R.string.discord_show_idle), showWhenDisconnected) { v: Boolean -> showWhenDisconnected = v; persist(true) },
                        Triple(stringResource(R.string.discord_auto_reconnect), autoReconnect) { v: Boolean -> autoReconnect = v; persist(true) },
                    )
                    toggles.forEach { (label, checked, onChange) ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                label,
                                color = Color(0xFFE2E8F0),
                                fontSize = 13.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f).padding(end = 8.dp),
                            )
                            Switch(checked = checked, onCheckedChange = onChange, colors = switchColors)
                        }
                    }
                }
            }

            // Bottom action buttons: Test RPC & Save
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlineButton(
                    text = if (actionPending == "test") stringResource(R.string.discord_testing) else stringResource(R.string.discord_test_btn),
                    onClick = {
                        persist(applyNow = false)
                        actionPending = "test"
                        feedbackMessage = null
                        DiscordRpcManager.testConnection(ctx) { res ->
                            scope.launch {
                                actionPending = null
                                triggerCooldown()
                                when (res) {
                                    is DiscordRpcManager.RpcStatus.Connected -> {
                                        feedbackOk = true
                                        feedbackMessage = ctx.getString(R.string.discord_test_ok, res.username)
                                    }
                                    is DiscordRpcManager.RpcStatus.NotConfigured -> {
                                        feedbackOk = false
                                        feedbackMessage = ctx.getString(R.string.discord_status_no_token)
                                    }
                                    is DiscordRpcManager.RpcStatus.Error -> {
                                        feedbackOk = false
                                        feedbackMessage = if (res.code == "invalid_token") {
                                            ctx.getString(R.string.discord_err_invalid_token)
                                        } else {
                                            ctx.getString(R.string.discord_status_error, res.message)
                                        }
                                    }
                                    else -> {
                                        feedbackOk = false
                                        feedbackMessage = ctx.getString(R.string.discord_status_disabled)
                                    }
                                }
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                    enabled = !isBusy && enabled,
                )
                PrimaryButton(
                    text = stringResource(R.string.mirror_save),
                    onClick = {
                        persist(applyNow = true)
                        OryvexToast.show(ctx.getString(R.string.discord_saved_toast), OryvexToastKind.Success)
                    },
                    modifier = Modifier.weight(1f),
                    enabled = !isBusy,
                )
            }

            AnimatedVisibility(
                visible = feedbackMessage != null,
                enter = fadeIn(tween(180)) + expandVertically(tween(180)),
                exit = fadeOut(tween(140)) + shrinkVertically(tween(140)),
            ) {
                feedbackMessage?.let { msg ->
                    Text(
                        msg,
                        color = if (feedbackOk) Color(0xFF34D399) else Color(0xFFFCA5A5),
                        fontSize = 12.sp,
                        lineHeight = 17.sp,
                    )
                }
            }
        }
    }
}
