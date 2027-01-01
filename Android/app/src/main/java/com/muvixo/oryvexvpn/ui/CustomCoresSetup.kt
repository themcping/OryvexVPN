package com.muvixo.oryvexvpn.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.NimbexConfig
import com.muvixo.oryvexvpn.OryDriveConfig
import com.muvixo.oryvexvpn.OwnTunnels
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R
import com.muvixo.oryvexvpn.WayKind
import com.muvixo.oryvexvpn.Ways
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val OryDriveEmerald = Color(0xFF10B981)
private val NimbexCyan = Color(0xFF06B6D4)

@Composable
private fun StepCard(
    step: Int,
    title: String,
    subtitle: String,
    accent: Color,
    content: @Composable () -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Color.White.copy(alpha = 0.025f))
            .border(1.dp, Color.White.copy(alpha = 0.07f), RoundedCornerShape(14.dp))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(
                Modifier
                    .size(24.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(accent.copy(alpha = 0.16f))
                    .border(1.dp, accent.copy(alpha = 0.38f), RoundedCornerShape(8.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    PersianDigits.format(step.toString()),
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                    color = accent,
                )
            }
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = Oryvex.foreground)
                Spacer(Modifier.height(2.dp))
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
            }
        }
        content()
    }
}

@Composable
private fun ChipPickerRow(
    label: String,
    options: List<Pair<String, String>>,
    selected: String,
    accent: Color,
    onSelect: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = Oryvex.foreground)
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            for ((value, text) in options) {
                val active = value == selected
                val shape = RoundedCornerShape(10.dp)
                Box(
                    Modifier
                        .clip(shape)
                        .background(if (active) accent.copy(alpha = 0.18f) else Color.White.copy(alpha = 0.03f))
                        .border(1.dp, if (active) accent else Oryvex.border, shape)
                        .clickable { onSelect(value) }
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                ) {
                    Text(
                        text,
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal),
                        color = if (active) Oryvex.foreground else Oryvex.mutedForeground,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
private fun MiniToggle(
    title: String,
    hint: String,
    checked: Boolean,
    onChange: (Boolean) -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(11.dp))
            .background(Color.Black.copy(alpha = 0.25f))
            .border(1.dp, Color.White.copy(alpha = 0.06f), RoundedCornerShape(11.dp))
            .clickable { onChange(!checked) }
            .padding(horizontal = 11.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium), color = Oryvex.foreground)
            Text(hint, style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
        }
        Spacer(Modifier.width(8.dp))
        OryvexSwitch(checked, onChange)
    }
}

@Composable
fun OryDriveSetupCard(model: AppModel) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val cur = model.oryDriveConfig

    var configText by remember(cur) { mutableStateOf(cur.configText) }
    var routeMode by remember(cur) { mutableStateOf(cur.routeMode) }
    var googleIp by remember(cur) { mutableStateOf(cur.googleIp) }
    var frontSni by remember(cur) { mutableStateOf(cur.frontSni) }
    var sniRotation by remember(cur) { mutableStateOf(cur.sniRotation) }
    var utlsProfile by remember(cur) { mutableStateOf(cur.utlsProfile) }
    var tlsFragment by remember(cur) { mutableStateOf(cur.tlsFragment) }
    var fragmentBytes by remember(cur) { mutableStateOf(cur.fragmentBytes.toString()) }
    var fragmentDelayMs by remember(cur) { mutableStateOf(cur.fragmentDelayMs.toString()) }
    var autoScanEdgeIp by remember(cur) { mutableStateOf(cur.autoScanEdgeIp) }
    var pollProfile by remember(cur) { mutableStateOf(cur.pollProfile) }
    var burstPollMs by remember(cur) { mutableStateOf(cur.burstPollMs.toString()) }
    var pollMs by remember(cur) { mutableStateOf(cur.pollMs.toString()) }
    var transport by remember(cur) { mutableStateOf(cur.transport) }
    var timeoutSeconds by remember(cur) { mutableStateOf(cur.timeoutSeconds.toString()) }
    var scanning by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxWidth().padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Step 1: Client Profile
        StepCard(
            step = 1,
            title = stringResource(R.string.orydrive_step1_title),
            subtitle = stringResource(R.string.orydrive_step1_sub),
            accent = OryDriveEmerald,
        ) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                OutlinedTextField(
                    value = configText,
                    onValueChange = { configText = it },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3,
                    maxLines = 5,
                    placeholder = { Text("oryvexdt://... or JSON", fontSize = 12.sp) },
                    textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont()),
                )
            }
        }

        // Step 2: Route & Anti-DPI
        StepCard(
            step = 2,
            title = stringResource(R.string.orydrive_step2_title),
            subtitle = stringResource(R.string.orydrive_step2_sub),
            accent = OryDriveEmerald,
        ) {
            ChipPickerRow(
                label = stringResource(R.string.orydrive_route_mode),
                options = listOf(
                    "auto" to stringResource(R.string.orydrive_mode_auto),
                    "google_front_pinned" to stringResource(R.string.orydrive_mode_front),
                    "google_edge" to stringResource(R.string.orydrive_mode_edge),
                    "google_stealth" to stringResource(R.string.orydrive_mode_stealth),
                    "direct" to stringResource(R.string.orydrive_mode_direct),
                ),
                selected = routeMode,
                accent = OryDriveEmerald,
                onSelect = { routeMode = it },
            )
            ChipPickerRow(
                label = stringResource(R.string.orydrive_utls_profile),
                options = listOf(
                    "chrome" to "Chrome",
                    "firefox" to "Firefox",
                    "safari" to "Safari",
                    "ios" to "iOS",
                    "random" to stringResource(R.string.orydrive_utls_random),
                ),
                selected = utlsProfile,
                accent = OryDriveEmerald,
                onSelect = { utlsProfile = it },
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    OutlinedTextField(
                        value = googleIp,
                        onValueChange = { googleIp = it },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        label = { Text(stringResource(R.string.orydrive_google_ip), fontSize = 11.sp) },
                        placeholder = { Text("142.250.x.x", fontSize = 12.sp) },
                    )
                }
                OutlinedButton(
                    onClick = {
                        if (scanning) return@OutlinedButton
                        scanning = true
                        scope.launch {
                            val res = withContext(Dispatchers.IO) {
                                runCatching { OwnTunnels.scanOryDriveEdgeIp(ctx, frontSni, utlsProfile, tlsFragment) }
                            }
                            scanning = false
                            res.onSuccess { ip ->
                                googleIp = ip
                                OryvexToast.show(ctx.getString(R.string.orydrive_scan_found, ip))
                            }.onFailure { err ->
                                OryvexToast.show(err.message ?: ctx.getString(R.string.orydrive_scan_failed))
                            }
                        }
                    },
                    enabled = !scanning,
                ) {
                    if (scanning) {
                        CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp, color = OryDriveEmerald)
                    } else {
                        Text(stringResource(R.string.orydrive_scan_ip), fontSize = 12.sp)
                    }
                }
            }
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                OutlinedTextField(
                    value = frontSni,
                    onValueChange = { frontSni = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    label = { Text(stringResource(R.string.orydrive_front_sni), fontSize = 11.sp) },
                    placeholder = { Text("www.google.com", fontSize = 12.sp) },
                )
            }
            MiniToggle(
                title = stringResource(R.string.orydrive_sni_rotation),
                hint = stringResource(R.string.orydrive_sni_rotation_hint),
                checked = sniRotation,
                onChange = { sniRotation = it },
            )
            MiniToggle(
                title = stringResource(R.string.orydrive_auto_scan),
                hint = stringResource(R.string.orydrive_auto_scan_hint),
                checked = autoScanEdgeIp,
                onChange = { autoScanEdgeIp = it },
            )
            MiniToggle(
                title = stringResource(R.string.tls_fragment_title),
                hint = stringResource(R.string.tls_fragment_hint),
                checked = tlsFragment,
                onChange = { tlsFragment = it },
            )
            AnimatedVisibility(
                visible = tlsFragment,
                enter = expandVertically(tween(220, easing = FastOutSlowInEasing)) + fadeIn(tween(180)),
                exit = shrinkVertically(tween(180, easing = FastOutSlowInEasing)) + fadeOut(tween(140)),
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = fragmentBytes,
                        onValueChange = { fragmentBytes = it.filter(Char::isDigit) },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        label = { Text(stringResource(R.string.fragment_bytes), fontSize = 11.sp) },
                    )
                    OutlinedTextField(
                        value = fragmentDelayMs,
                        onValueChange = { fragmentDelayMs = it.filter(Char::isDigit) },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        label = { Text(stringResource(R.string.fragment_delay_ms), fontSize = 11.sp) },
                    )
                }
            }
        }

        // Step 3: Transport & Polling
        StepCard(
            step = 3,
            title = stringResource(R.string.orydrive_step3_title),
            subtitle = stringResource(R.string.orydrive_step3_sub),
            accent = OryDriveEmerald,
        ) {
            ChipPickerRow(
                label = stringResource(R.string.orydrive_transport),
                options = listOf("muxv5" to "Mux v5", "muxv4" to "Mux v4"),
                selected = transport,
                accent = OryDriveEmerald,
                onSelect = { transport = it },
            )
            ChipPickerRow(
                label = stringResource(R.string.orydrive_poll_profile),
                options = listOf(
                    "balanced" to stringResource(R.string.orydrive_poll_balanced),
                    "fast" to stringResource(R.string.orydrive_poll_fast),
                    "eco" to stringResource(R.string.orydrive_poll_eco),
                ),
                selected = pollProfile,
                accent = OryDriveEmerald,
                onSelect = { pollProfile = it },
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = burstPollMs,
                    onValueChange = { burstPollMs = it.filter(Char::isDigit) },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    label = { Text(stringResource(R.string.orydrive_burst_ms), fontSize = 11.sp) },
                )
                OutlinedTextField(
                    value = pollMs,
                    onValueChange = { pollMs = it.filter(Char::isDigit) },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    label = { Text(stringResource(R.string.orydrive_poll_ms), fontSize = 11.sp) },
                )
                OutlinedTextField(
                    value = timeoutSeconds,
                    onValueChange = { timeoutSeconds = it.filter(Char::isDigit) },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    label = { Text(stringResource(R.string.timeout_sec), fontSize = 11.sp) },
                )
            }
        }

        // Actions
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    val next = OryDriveConfig(
                        configText = configText.trim(),
                        routeMode = routeMode,
                        googleIp = googleIp.trim(),
                        frontSni = frontSni.trim(),
                        sniRotation = sniRotation,
                        utlsProfile = utlsProfile,
                        tlsFragment = tlsFragment,
                        fragmentBytes = fragmentBytes.toIntOrNull() ?: 40,
                        fragmentDelayMs = fragmentDelayMs.toIntOrNull() ?: 15,
                        autoScanEdgeIp = autoScanEdgeIp,
                        pollProfile = pollProfile,
                        burstPollMs = burstPollMs.toIntOrNull() ?: 90,
                        pollMs = pollMs.toIntOrNull() ?: 250,
                        transport = transport,
                        timeoutSeconds = timeoutSeconds.toIntOrNull() ?: 240,
                    )
                    model.saveOryDrive(next)
                    OryvexToast.show(ctx.getString(R.string.orydrive_saved))
                },
                enabled = configText.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = OryDriveEmerald, contentColor = Color.Black),
                modifier = Modifier.weight(1f),
            ) {
                Text(stringResource(R.string.save), fontWeight = FontWeight.SemiBold)
            }
            if (cur.configured) {
                OutlinedButton(
                    onClick = {
                        model.pickWay(Ways.idOf(WayKind.OryDrive))
                        OryvexToast.show(ctx.getString(R.string.selected_for_connect, "OryDrive"))
                    },
                ) {
                    Text(stringResource(R.string.use_connection))
                }
                OutlinedButton(
                    onClick = {
                        model.clearOryDrive()
                        configText = ""
                        OryvexToast.show(ctx.getString(R.string.removed))
                    },
                ) {
                    Text(stringResource(R.string.remove))
                }
            }
        }
    }
}

@Composable
fun NimbexSetupCard(model: AppModel) {
    val ctx = LocalContext.current
    val cur = model.nimbexConfig

    var secret by remember(cur) { mutableStateOf(cur.secret) }
    var endpointsText by remember(cur) { mutableStateOf(cur.endpoints.joinToString("\n")) }
    var edgeIp by remember(cur) { mutableStateOf(cur.edgeIp) }
    var sni by remember(cur) { mutableStateOf(cur.sni) }
    var autoMode by remember(cur) { mutableStateOf(cur.autoMode) }
    var mitmHttps by remember(cur) { mutableStateOf(cur.mitmHttps) }
    var bypassDirect by remember(cur) { mutableStateOf(cur.bypassDirect) }
    var tlsFragment by remember(cur) { mutableStateOf(cur.tlsFragment) }
    var fragmentBytes by remember(cur) { mutableStateOf(cur.fragmentBytes.toString()) }
    var fragmentDelayMs by remember(cur) { mutableStateOf(cur.fragmentDelayMs.toString()) }
    var timeoutSec by remember(cur) { mutableStateOf(cur.timeoutSec.toString()) }
    var maxBodyMb by remember(cur) { mutableStateOf(cur.maxBodyMb.toString()) }

    fun copyText(label: String, text: String, toast: String) {
        val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        cm?.setPrimaryClip(ClipData.newPlainText(label, text))
        OryvexToast.show(toast)
    }

    Column(
        Modifier.fillMaxWidth().padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Step 1: Secret & Code.gs
        StepCard(
            step = 1,
            title = stringResource(R.string.nimbex_step1_title),
            subtitle = stringResource(R.string.nimbex_step1_sub),
            accent = NimbexCyan,
        ) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                OutlinedTextField(
                    value = secret,
                    onValueChange = { secret = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    label = { Text(stringResource(R.string.nimbex_secret_label), fontSize = 11.sp) },
                    placeholder = { Text("NIMBEX_SECRET (64 hex)", fontSize = 12.sp) },
                    textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont()),
                )
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        secret = OwnTunnels.generateNimbexSecret()
                        copyText("NIMBEX_SECRET", secret, ctx.getString(R.string.nimbex_secret_generated))
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text(stringResource(R.string.nimbex_generate_secret), fontSize = 12.sp)
                }
                OutlinedButton(
                    onClick = {
                        val gs = OwnTunnels.readNimbexCodeGs(ctx)
                        if (gs.isNotBlank()) {
                            copyText("Code.gs", gs, ctx.getString(R.string.nimbex_code_copied))
                        } else {
                            OryvexToast.show(ctx.getString(R.string.nimbex_code_missing))
                        }
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text(stringResource(R.string.nimbex_copy_code), fontSize = 12.sp)
                }
            }
        }

        // Step 2: Relay Endpoints
        StepCard(
            step = 2,
            title = stringResource(R.string.nimbex_step2_title),
            subtitle = stringResource(R.string.nimbex_step2_sub),
            accent = NimbexCyan,
        ) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                OutlinedTextField(
                    value = endpointsText,
                    onValueChange = { endpointsText = it },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 2,
                    maxLines = 4,
                    placeholder = { Text("https://script.google.com/macros/s/.../exec", fontSize = 12.sp) },
                    textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont()),
                )
            }
        }

        // Step 3: Anti-DPI & Options
        StepCard(
            step = 3,
            title = stringResource(R.string.nimbex_step3_title),
            subtitle = stringResource(R.string.nimbex_step3_sub),
            accent = NimbexCyan,
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    OutlinedTextField(
                        value = edgeIp,
                        onValueChange = { edgeIp = it },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        label = { Text(stringResource(R.string.nimbex_edge_ip), fontSize = 11.sp) },
                        placeholder = { Text("142.250.x.x", fontSize = 12.sp) },
                    )
                    OutlinedTextField(
                        value = sni,
                        onValueChange = { sni = it },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        label = { Text(stringResource(R.string.nimbex_sni), fontSize = 11.sp) },
                        placeholder = { Text("script.google.com", fontSize = 12.sp) },
                    )
                }
            }
            MiniToggle(
                title = stringResource(R.string.nimbex_auto_mode),
                hint = stringResource(R.string.nimbex_auto_mode_hint),
                checked = autoMode,
                onChange = { autoMode = it },
            )
            MiniToggle(
                title = stringResource(R.string.nimbex_bypass_direct),
                hint = stringResource(R.string.nimbex_bypass_direct_hint),
                checked = bypassDirect,
                onChange = { bypassDirect = it },
            )
            MiniToggle(
                title = stringResource(R.string.nimbex_mitm_https),
                hint = stringResource(R.string.nimbex_mitm_https_hint),
                checked = mitmHttps,
                onChange = { mitmHttps = it },
            )
            MiniToggle(
                title = stringResource(R.string.tls_fragment_title),
                hint = stringResource(R.string.tls_fragment_hint),
                checked = tlsFragment,
                onChange = { tlsFragment = it },
            )
            AnimatedVisibility(
                visible = tlsFragment,
                enter = expandVertically(tween(220, easing = FastOutSlowInEasing)) + fadeIn(tween(180)),
                exit = shrinkVertically(tween(180, easing = FastOutSlowInEasing)) + fadeOut(tween(140)),
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = fragmentBytes,
                        onValueChange = { fragmentBytes = it.filter(Char::isDigit) },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        label = { Text(stringResource(R.string.fragment_bytes), fontSize = 11.sp) },
                    )
                    OutlinedTextField(
                        value = fragmentDelayMs,
                        onValueChange = { fragmentDelayMs = it.filter(Char::isDigit) },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        label = { Text(stringResource(R.string.fragment_delay_ms), fontSize = 11.sp) },
                    )
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = timeoutSec,
                    onValueChange = { timeoutSec = it.filter(Char::isDigit) },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    label = { Text(stringResource(R.string.timeout_sec), fontSize = 11.sp) },
                )
                OutlinedTextField(
                    value = maxBodyMb,
                    onValueChange = { maxBodyMb = it.filter(Char::isDigit) },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    label = { Text(stringResource(R.string.nimbex_max_body_mb), fontSize = 11.sp) },
                )
            }
        }

        val parsedEndpoints = endpointsText.lines().map { it.trim() }.filter { it.startsWith("https://") }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    val next = NimbexConfig(
                        secret = secret.trim(),
                        endpoints = parsedEndpoints,
                        timeoutSec = timeoutSec.toIntOrNull() ?: 35,
                        mitmHttps = mitmHttps,
                        autoMode = autoMode,
                        edgeIp = edgeIp.trim(),
                        sni = sni.trim(),
                        tlsFragment = tlsFragment,
                        fragmentBytes = fragmentBytes.toIntOrNull() ?: 32,
                        fragmentDelayMs = fragmentDelayMs.toIntOrNull() ?: 10,
                        maxBodyMb = maxBodyMb.toIntOrNull() ?: 20,
                        bypassDirect = bypassDirect,
                    )
                    model.saveNimbex(next)
                    OryvexToast.show(ctx.getString(R.string.nimbex_saved))
                },
                enabled = secret.trim().length >= 8 && parsedEndpoints.isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NimbexCyan, contentColor = Color.Black),
                modifier = Modifier.weight(1f),
            ) {
                Text(stringResource(R.string.save), fontWeight = FontWeight.SemiBold)
            }
            if (cur.configured) {
                OutlinedButton(
                    onClick = {
                        model.pickWay(Ways.idOf(WayKind.Nimbex))
                        OryvexToast.show(ctx.getString(R.string.selected_for_connect, "Nimbex"))
                    },
                ) {
                    Text(stringResource(R.string.use_connection))
                }
                OutlinedButton(
                    onClick = {
                        model.clearNimbex()
                        secret = ""
                        endpointsText = ""
                        OryvexToast.show(ctx.getString(R.string.removed))
                    },
                ) {
                    Text(stringResource(R.string.remove))
                }
            }
        }
    }
}
