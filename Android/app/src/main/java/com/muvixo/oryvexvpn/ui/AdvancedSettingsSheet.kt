package com.muvixo.oryvexvpn.ui

import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.ui.draw.rotate
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R

object OryvexPrefs {
    private const val PREF = "oryvex_advanced_prefs"

    var currentThemeId by mutableStateOf("royal_blue")

    fun load(ctx: Context) {
        val sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
        currentThemeId = sp.getString("theme_id", "royal_blue") ?: "royal_blue"
    }

    fun setTheme(ctx: Context, id: String) {
        currentThemeId = id
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString("theme_id", id).apply()
    }

    fun getInt(ctx: Context, key: String, def: Int): Int =
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getInt(key, def)

    fun setInt(ctx: Context, key: String, v: Int) =
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putInt(key, v).apply()

    fun getBool(ctx: Context, key: String, def: Boolean): Boolean =
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean(key, def)

    fun setBool(ctx: Context, key: String, v: Boolean) =
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putBoolean(key, v).apply()

    fun getStr(ctx: Context, key: String, def: String): String =
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(key, def) ?: def

    fun setStr(ctx: Context, key: String, v: String) =
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString(key, v).apply()

    fun resetToDefaults(ctx: Context) {
        currentThemeId = "royal_blue"
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().clear().apply()
        com.muvixo.oryvexvpn.DiscordRpcManager.stop()
    }
}

@Composable
fun OryvexThemePickerSheet(onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    val active = OryvexPrefs.currentThemeId
    val theme = OryvexThemes.byId(active)

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        shape = RoundedCornerShape(22.dp),
        color = OryvexThemes.tile,
        border = BorderStroke(1.dp, OryvexThemes.border),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    stringResource(R.string.themes_sheet_title),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = onDismiss) {
                    Text(stringResource(R.string.close), color = theme.hi, maxLines = 1, softWrap = false)
                }
            }
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                modifier = Modifier.heightIn(max = 390.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(OryvexThemes.all) { preset ->
                    val selected = preset.id == active
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (selected) preset.primary.copy(alpha = 0.2f) else OryvexThemes.canvas)
                            .border(1.dp, if (selected) preset.hi else OryvexThemes.border, RoundedCornerShape(12.dp))
                            .clickable { OryvexPrefs.setTheme(ctx, preset.id) }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(22.dp)
                                .clip(CircleShape)
                                .background(Brush.linearGradient(listOf(preset.hi, preset.primary, preset.deep)))
                        )
                        Text(
                            if (PersianDigits.isPersian()) preset.nameFa else preset.name,
                            color = Color.White,
                            fontSize = 12.5.sp,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun AdvancedSettingsSheet(onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    val theme = OryvexThemes.byId(OryvexPrefs.currentThemeId)

    // WARP Pro & Gool
    var warpMode by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_mode", "auto")) }
    var warpMtu by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "warp_mtu", 1280)) }
    var warpEndpoint by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_custom_endpoint", "")) }
    var warpSni by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_custom_sni", "")) }
    var warpEch by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "warp_ech", false)) }
    var warpIpStack by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_ip_stack", "auto")) }
    var warpNoizeProfile by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noize_profile", "auto")) }
    var warpReserved by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_reserved", "")) }
    var warpNoise by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "warp_noise", false)) }
    var warpNoiseCount by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noise_count", "5-10")) }
    var warpNoiseSize by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noise_size", "50-100")) }
    var warpNoiseDelay by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noise_delay", "10-20")) }

    // Collapsible Core & Anti-DPI section (keeps WARP panel clean & focused)
    var showAdvancedNet by remember { mutableStateOf(false) }
    var mtu by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "mtu", 1420)) }
    var timeout by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "dial_timeout", 8)) }
    var remoteDns by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "remote_dns", "https://1.1.1.1/dns-query")) }
    var directDns by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "direct_dns", "https://1.1.1.1/dns-query")) }
    var fragLen by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "tls_frag_len", "10-30")) }
    var fragInt by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "tls_frag_int", "10-20")) }
    var tfo by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "tfo", true)) }
    var mux by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "mux", false)) }
    var frag by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "tls_frag", true)) }
    var sniffing by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "sniffing", true)) }
    var bypassLan by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "bypass_lan", true)) }
    var autoRec by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "auto_reconnect", true)) }
    var strict by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "strict_route", false)) }
    var insecure by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "allow_insecure", false)) }
    var customCfIp by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "custom_cf_ip", "")) }
    var fullTestConc by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "full_test_concurrency", 2).coerceIn(1, 6)) }
    var scanConc by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_concurrency", 16).coerceIn(4, 32)) }
    var scanTimeout by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_timeout_ms", 800).coerceIn(400, 2000)) }
    var scanEarlyStop by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_early_stop", 5).coerceIn(2, 12)) }
    var maxRetries by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "max_retries", 3).coerceIn(1, 8)) }

    val sliderColors = SliderDefaults.colors(
        thumbColor = theme.hi,
        activeTrackColor = theme.primary,
        inactiveTrackColor = OryvexThemes.border,
    )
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

    val warpModes = listOf(
        "auto" to stringResource(R.string.adv_warp_mode_auto),
        "auto_foreign" to stringResource(R.string.adv_warp_mode_auto_foreign),
        "gool" to stringResource(R.string.adv_warp_mode_gool),
        "gool_h3" to stringResource(R.string.adv_warp_mode_gool_h3),
        "mim_h2" to stringResource(R.string.adv_warp_mode_mim_h2),
        "h3" to "MASQUE HTTP/3",
        "h2" to "MASQUE HTTP/2",
        "h2_fragment" to stringResource(R.string.adv_warp_mode_h2_fragment),
        "h2_hidden" to stringResource(R.string.adv_warp_mode_h2_hidden),
        "wireguard" to stringResource(R.string.adv_warp_mode_wg),
    )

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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    stringResource(R.string.adv_settings_title),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.5.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = onDismiss) {
                    Text(stringResource(R.string.close), color = theme.hi, maxLines = 1, softWrap = false)
                }
            }

            // Card 1: Clean WARP Engine & Gool settings
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(OryvexThemes.canvas)
                    .border(1.dp, OryvexThemes.border, RoundedCornerShape(16.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    stringResource(R.string.adv_warp_engine),
                    color = theme.hi,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp,
                )

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    warpModes.chunked(2).forEach { pair ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            pair.forEach { (id, label) ->
                                val selected = warpMode == id
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (selected) theme.primary.copy(alpha = 0.24f) else OryvexThemes.tile)
                                        .border(1.dp, if (selected) theme.hi else OryvexThemes.border, RoundedCornerShape(10.dp))
                                        .clickable {
                                            warpMode = id
                                            OryvexPrefs.setStr(ctx, "warp_mode", id)
                                        }
                                        .padding(horizontal = 8.dp, vertical = 9.dp),
                                ) {
                                    Text(
                                        label,
                                        color = if (selected) Color.White else Color(0xFFCBD5E1),
                                        fontSize = 11.5.sp,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }

                Text("${stringResource(R.string.adv_warp_mtu)}: ${PersianDigits.format(warpMtu)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                Slider(
                    value = warpMtu.toFloat(),
                    onValueChange = { warpMtu = it.toInt(); OryvexPrefs.setInt(ctx, "warp_mtu", warpMtu) },
                    valueRange = 1200f..1420f,
                    colors = sliderColors,
                )

                OutlinedTextField(
                    value = warpEndpoint,
                    onValueChange = { warpEndpoint = it.trim(); OryvexPrefs.setStr(ctx, "warp_custom_endpoint", warpEndpoint) },
                    label = { Text(stringResource(R.string.adv_warp_endpoint)) },
                    singleLine = true,
                    colors = fieldColors,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = warpSni,
                    onValueChange = { warpSni = it.trim(); OryvexPrefs.setStr(ctx, "warp_custom_sni", warpSni) },
                    label = { Text(stringResource(R.string.adv_warp_sni)) },
                    singleLine = true,
                    colors = fieldColors,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(stringResource(R.string.adv_warp_ech), color = Color(0xFFE2E8F0), fontSize = 13.sp)
                    Switch(
                        checked = warpEch,
                        onCheckedChange = { warpEch = it; OryvexPrefs.setBool(ctx, "warp_ech", it) },
                        colors = switchColors,
                    )
                }

                Text(stringResource(R.string.adv_warp_ip_stack), color = Color(0xFF94A3B8), fontSize = 12.sp)
                val ipStacks = listOf(
                    "auto" to stringResource(R.string.adv_opt_auto),
                    "ipv4" to "IPv4",
                    "ipv6" to "IPv6",
                    "dual" to stringResource(R.string.adv_opt_dual),
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    ipStacks.forEach { (id, label) ->
                        val selected = warpIpStack == id
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (selected) theme.primary.copy(alpha = 0.24f) else OryvexThemes.tile)
                                .border(1.dp, if (selected) theme.hi else OryvexThemes.border, RoundedCornerShape(10.dp))
                                .clickable {
                                    warpIpStack = id
                                    OryvexPrefs.setStr(ctx, "warp_ip_stack", id)
                                }
                                .padding(horizontal = 6.dp, vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(label, color = if (selected) Color.White else Color(0xFFCBD5E1), fontSize = 11.sp, maxLines = 1)
                        }
                    }
                }

                Text(stringResource(R.string.adv_warp_noize_profile), color = Color(0xFF94A3B8), fontSize = 12.sp)
                val noizeProfiles = listOf(
                    "auto" to stringResource(R.string.adv_opt_auto),
                    "off" to stringResource(R.string.adv_opt_off),
                    "light" to "Light",
                    "firewall" to "Firewall",
                    "balanced" to "Balanced",
                    "gfw" to "GFW",
                    "aggressive" to "Aggressive",
                )
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    noizeProfiles.chunked(4).forEach { rowItems ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            rowItems.forEach { (id, label) ->
                                val selected = warpNoizeProfile == id
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (selected) theme.primary.copy(alpha = 0.24f) else OryvexThemes.tile)
                                        .border(1.dp, if (selected) theme.hi else OryvexThemes.border, RoundedCornerShape(10.dp))
                                        .clickable {
                                            warpNoizeProfile = id
                                            OryvexPrefs.setStr(ctx, "warp_noize_profile", id)
                                        }
                                        .padding(horizontal = 6.dp, vertical = 7.dp),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(label, color = if (selected) Color.White else Color(0xFFCBD5E1), fontSize = 10.5.sp, maxLines = 1)
                                }
                            }
                        }
                    }
                }

                OutlinedTextField(
                    value = warpReserved,
                    onValueChange = { warpReserved = it.trim(); OryvexPrefs.setStr(ctx, "warp_reserved", warpReserved) },
                    label = { Text(stringResource(R.string.adv_warp_reserved)) },
                    singleLine = true,
                    colors = fieldColors,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(stringResource(R.string.adv_warp_noise), color = Color(0xFFE4E4E7), fontSize = 13.sp)
                    Switch(
                        checked = warpNoise,
                        onCheckedChange = { warpNoise = it; OryvexPrefs.setBool(ctx, "warp_noise", it) },
                        colors = switchColors,
                    )
                }
                if (warpNoise) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedTextField(
                            value = warpNoiseCount,
                            onValueChange = { warpNoiseCount = it; OryvexPrefs.setStr(ctx, "warp_noise_count", it) },
                            label = { Text(stringResource(R.string.adv_count)) },
                            singleLine = true,
                            colors = fieldColors,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = warpNoiseSize,
                            onValueChange = { warpNoiseSize = it; OryvexPrefs.setStr(ctx, "warp_noise_size", it) },
                            label = { Text(stringResource(R.string.adv_size)) },
                            singleLine = true,
                            colors = fieldColors,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = warpNoiseDelay,
                            onValueChange = { warpNoiseDelay = it; OryvexPrefs.setStr(ctx, "warp_noise_delay", it) },
                            label = { Text(stringResource(R.string.adv_delay)) },
                            singleLine = true,
                            colors = fieldColors,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            // Card 2: Collapsible Advanced Network, DNS & Anti-DPI
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(OryvexThemes.canvas)
                    .border(1.dp, OryvexThemes.border, RoundedCornerShape(16.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showAdvancedNet = !showAdvancedNet }
                        .padding(vertical = 2.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        stringResource(R.string.adv_network_section),
                        color = theme.hi,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                        modifier = Modifier.weight(1f),
                    )
                    val advRot by animateFloatAsState(
                        targetValue = if (showAdvancedNet) 180f else 0f,
                        animationSpec = tween(220, easing = FastOutSlowInEasing),
                        label = "adv_net_rot",
                    )
                    Icon(
                        Icons.ChevronDown,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp).rotate(advRot),
                        tint = theme.hi,
                    )
                }

                AnimatedVisibility(
                    visible = showAdvancedNet,
                    enter = expandVertically(tween(240, easing = FastOutSlowInEasing)) + fadeIn(tween(200)),
                    exit = shrinkVertically(tween(190, easing = FastOutSlowInEasing)) + fadeOut(tween(150)),
                ) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("${stringResource(R.string.adv_mtu_size)}: ${PersianDigits.format(mtu)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = mtu.toFloat(), onValueChange = { mtu = it.toInt(); OryvexPrefs.setInt(ctx, "mtu", mtu) }, valueRange = 1200f..1500f, colors = sliderColors)

                    Text("${stringResource(R.string.adv_dial_timeout)}: ${PersianDigits.format(timeout)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = timeout.toFloat(), onValueChange = { timeout = it.toInt(); OryvexPrefs.setInt(ctx, "dial_timeout", timeout) }, valueRange = 3f..25f, colors = sliderColors)

                    Text("${stringResource(R.string.adv_max_retries)}: ${PersianDigits.format(maxRetries)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = maxRetries.toFloat(), onValueChange = { maxRetries = it.toInt(); OryvexPrefs.setInt(ctx, "max_retries", maxRetries) }, valueRange = 1f..8f, colors = sliderColors)

                    Text("${stringResource(R.string.adv_full_test_concurrency)}: ${PersianDigits.format(fullTestConc)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = fullTestConc.toFloat(), onValueChange = { fullTestConc = it.toInt(); OryvexPrefs.setInt(ctx, "full_test_concurrency", fullTestConc) }, valueRange = 1f..6f, colors = sliderColors)

                    Text("${stringResource(R.string.scanner_concurrency)}: ${PersianDigits.format(scanConc)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = scanConc.toFloat(), onValueChange = { scanConc = it.toInt(); OryvexPrefs.setInt(ctx, "scanner_concurrency", scanConc) }, valueRange = 4f..32f, colors = sliderColors)

                    Text("${stringResource(R.string.scanner_timeout)}: ${PersianDigits.formatMs(scanTimeout)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = scanTimeout.toFloat(), onValueChange = { scanTimeout = (it.toInt() / 50) * 50; OryvexPrefs.setInt(ctx, "scanner_timeout_ms", scanTimeout) }, valueRange = 400f..2000f, colors = sliderColors)

                    Text("${stringResource(R.string.scanner_early_stop)}: ${PersianDigits.format(scanEarlyStop)}", color = Color(0xFFCBD5E1), fontSize = 12.sp)
                    Slider(value = scanEarlyStop.toFloat(), onValueChange = { scanEarlyStop = it.toInt(); OryvexPrefs.setInt(ctx, "scanner_early_stop", scanEarlyStop) }, valueRange = 2f..12f, colors = sliderColors)

                    OutlinedTextField(
                        value = customCfIp,
                        onValueChange = { customCfIp = it.trim(); OryvexPrefs.setStr(ctx, "custom_cf_ip", customCfIp) },
                        label = { Text(stringResource(R.string.adv_cf_clean_ip)) },
                        singleLine = true,
                        colors = fieldColors,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = remoteDns,
                        onValueChange = { remoteDns = it.trim(); OryvexPrefs.setStr(ctx, "remote_dns", remoteDns) },
                        label = { Text(stringResource(R.string.adv_remote_dns)) },
                        singleLine = true,
                        colors = fieldColors,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = directDns,
                        onValueChange = { directDns = it.trim(); OryvexPrefs.setStr(ctx, "direct_dns", directDns) },
                        label = { Text(stringResource(R.string.adv_direct_dns)) },
                        singleLine = true,
                        colors = fieldColors,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = fragLen,
                            onValueChange = { fragLen = it; OryvexPrefs.setStr(ctx, "tls_frag_len", it) },
                            label = { Text(stringResource(R.string.adv_frag_length)) },
                            singleLine = true,
                            colors = fieldColors,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = fragInt,
                            onValueChange = { fragInt = it; OryvexPrefs.setStr(ctx, "tls_frag_int", it) },
                            label = { Text(stringResource(R.string.adv_frag_interval)) },
                            singleLine = true,
                            colors = fieldColors,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        )
                    }

                    val toggles = listOf(
                        Triple(stringResource(R.string.adv_tcp_fast_open), tfo) { v: Boolean -> tfo = v; OryvexPrefs.setBool(ctx, "tfo", v) },
                        Triple(stringResource(R.string.adv_tls_fragment), frag) { v: Boolean -> frag = v; OryvexPrefs.setBool(ctx, "tls_frag", v) },
                        Triple(stringResource(R.string.adv_mux), mux) { v: Boolean -> mux = v; OryvexPrefs.setBool(ctx, "mux", v) },
                        Triple(stringResource(R.string.adv_sniffing), sniffing) { v: Boolean -> sniffing = v; OryvexPrefs.setBool(ctx, "sniffing", v) },
                        Triple(stringResource(R.string.adv_bypass_lan), bypassLan) { v: Boolean -> bypassLan = v; OryvexPrefs.setBool(ctx, "bypass_lan", v) },
                        Triple(stringResource(R.string.adv_auto_reconnect), autoRec) { v: Boolean -> autoRec = v; OryvexPrefs.setBool(ctx, "auto_reconnect", v) },
                        Triple(stringResource(R.string.adv_strict_route), strict) { v: Boolean -> strict = v; OryvexPrefs.setBool(ctx, "strict_route", v) },
                        Triple(stringResource(R.string.adv_allow_insecure), insecure) { v: Boolean -> insecure = v; OryvexPrefs.setBool(ctx, "allow_insecure", v) },
                    )
                    toggles.forEach { (label, checked, onToggle) ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(label, color = Color(0xFFE4E4E7), fontSize = 13.sp)
                            Switch(checked = checked, onCheckedChange = onToggle, colors = switchColors)
                        }
                    }
                }
                }
            }
            Spacer(Modifier.height(6.dp))
        }
    }
}
