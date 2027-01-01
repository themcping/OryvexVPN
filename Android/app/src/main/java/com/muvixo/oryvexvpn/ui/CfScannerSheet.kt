package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.CfScanSettings
import com.muvixo.oryvexvpn.CfScanner
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R

@Composable
fun CfScannerSheet(
    onApplyIp: (String) -> Unit,
    onDismiss: () -> Unit,
    autoStartWarp: Boolean = false,
    fixedMode: String? = null,
) {
    val ctx = LocalContext.current
    val theme = OryvexThemes.byId(OryvexPrefs.currentThemeId)
    var mode by remember(fixedMode) { mutableStateOf(fixedMode ?: CfScanner.liveMode) }
    val isWarp = mode == "warp"
    val prefKey = if (isWarp) "warp_custom_endpoint" else "custom_cf_ip"
    val progress = CfScanner.liveProgress
    val isThisModeRunning = progress.running && CfScanner.liveMode == mode
    val visibleResults = if (CfScanner.liveMode == mode) progress.results else emptyList()
    var activeValue by remember(mode) { mutableStateOf(OryvexPrefs.getStr(ctx, prefKey, "")) }
    var showTuning by remember { mutableStateOf(false) }

    var concurrency by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_concurrency", 16)) }
    var timeoutMs by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_timeout_ms", 800)) }
    var earlyStop by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_early_stop", 5)) }
    var maxPingMs by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "scanner_max_ping_ms", 260)) }

    val sliderColors = SliderDefaults.colors(
        thumbColor = theme.hi,
        activeTrackColor = theme.primary,
        inactiveTrackColor = OryvexThemes.border,
    )

    fun applyValue(value: String, showToast: Boolean = true) {
        OryvexPrefs.setStr(ctx, prefKey, value)
        CfScanner.liveAppliedIp = value
        activeValue = value
        onApplyIp(value)
        if (showToast && value.isNotEmpty()) {
            OryvexToast.show(
                ctx.getString(
                    if (isWarp) R.string.warp_scanner_applied_one else R.string.cf_scanner_applied_one,
                    value,
                ),
                OryvexToastKind.Success,
            )
        }
    }

    fun startScan(targetMode: String) {
        CfScanner.liveMode = targetMode
        CfScanner.liveAppliedIp = ""
        val cfg = CfScanSettings.load(ctx)
        CfScanner.startBackground(
            mode = targetMode,
            port = if (targetMode == "warp") 2408 else 443,
            maxIps = cfg.maxIps,
            concurrency = concurrency,
            timeoutMs = timeoutMs,
            earlyStopCount = earlyStop,
            maxPingMs = maxPingMs,
        ) { p ->
            if (!p.running && p.results.isNotEmpty() && CfScanner.liveAppliedIp.isEmpty()) {
                val best = p.results.first()
                val formatted = if (targetMode == "warp") "${best.ip}:${best.port}" else best.ip
                applyValue(formatted, showToast = false)
                OryvexToast.show(
                    ctx.getString(R.string.cf_scanner_applied_best, formatted, PersianDigits.format(best.rttMs)),
                    OryvexToastKind.Success,
                )
            }
        }
    }

    LaunchedEffect(autoStartWarp) {
        if (autoStartWarp && !CfScanner.liveProgress.running) {
            mode = "warp"
            startScan("warp")
        }
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        shape = RoundedCornerShape(22.dp),
        color = OryvexThemes.tile,
        border = BorderStroke(1.dp, OryvexThemes.border),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(
                            when (fixedMode) {
                                "warp" -> R.string.warp_scanner_title
                                "cdn" -> R.string.cf_cdn_scanner_title
                                else -> R.string.cf_scanner_title
                            }
                        ),
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = stringResource(if (isWarp) R.string.warp_scanner_hint else R.string.cf_cdn_scanner_hint),
                        color = Color(0xFF94A3B8),
                        fontSize = 12.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                TextButton(onClick = { onDismiss() }) {
                    Text(
                        stringResource(R.string.close),
                        color = theme.hi,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }

            if (activeValue.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(theme.primary.copy(alpha = 0.14f))
                        .border(1.dp, theme.hi.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.scanner_active_value),
                            color = theme.hi,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = activeValue,
                            color = Color.White,
                            fontFamily = OryvexMonoFont(),
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    TextButton(onClick = {
                        applyValue("", showToast = false)
                        OryvexToast.show(ctx.getString(R.string.scanner_cleared), OryvexToastKind.Info)
                    }) {
                        Text(
                            text = stringResource(R.string.scanner_clear_btn),
                            color = Color(0xFFFCA5A5),
                            fontSize = 12.sp,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }

            if (fixedMode == null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        "warp" to stringResource(R.string.cf_mode_warp),
                        "cdn" to stringResource(R.string.cf_mode_cdn),
                    ).forEach { (id, label) ->
                        val selected = mode == id
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (selected) theme.primary else OryvexThemes.canvas)
                                .border(1.dp, if (selected) theme.hi else OryvexThemes.border, RoundedCornerShape(12.dp))
                                .clickable(enabled = !progress.running) { mode = id }
                                .padding(vertical = 10.dp, horizontal = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                label,
                                color = if (selected) Color.White else Color(0xFFCBD5E1),
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            // Collapsible quick scanner tuning
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(OryvexThemes.canvas)
                    .border(1.dp, OryvexThemes.border, RoundedCornerShape(10.dp))
                    .clickable { showTuning = !showTuning }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    stringResource(R.string.scanner_tuning_title),
                    color = theme.hi,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    "${PersianDigits.format(concurrency)}w · ${PersianDigits.formatMs(timeoutMs)} · ≤${PersianDigits.format(earlyStop)}",
                    color = Color(0xFF94A3B8),
                    fontFamily = OryvexMonoFont(),
                    fontSize = 11.sp,
                )
            }

            AnimatedVisibility(
                visible = showTuning,
                enter = expandVertically() + fadeIn(),
                exit = shrinkVertically() + fadeOut(),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(OryvexThemes.canvas)
                        .border(1.dp, OryvexThemes.border, RoundedCornerShape(12.dp))
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text("${stringResource(R.string.scanner_concurrency)}: ${PersianDigits.format(concurrency)}", color = Color(0xFFCBD5E1), fontSize = 11.5.sp)
                    Slider(
                        value = concurrency.toFloat(),
                        onValueChange = { concurrency = it.toInt(); OryvexPrefs.setInt(ctx, "scanner_concurrency", concurrency) },
                        valueRange = 4f..32f,
                        enabled = !isThisModeRunning,
                        colors = sliderColors,
                    )
                    Text("${stringResource(R.string.scanner_timeout)}: ${PersianDigits.formatMs(timeoutMs)}", color = Color(0xFFCBD5E1), fontSize = 11.5.sp)
                    Slider(
                        value = timeoutMs.toFloat(),
                        onValueChange = { timeoutMs = (it.toInt() / 50) * 50; OryvexPrefs.setInt(ctx, "scanner_timeout_ms", timeoutMs) },
                        valueRange = 400f..2000f,
                        enabled = !isThisModeRunning,
                        colors = sliderColors,
                    )
                    Text("${stringResource(R.string.scanner_early_stop)}: ${PersianDigits.format(earlyStop)} (≤ ${PersianDigits.formatMs(maxPingMs)})", color = Color(0xFFCBD5E1), fontSize = 11.5.sp)
                    Slider(
                        value = earlyStop.toFloat(),
                        onValueChange = { earlyStop = it.toInt(); OryvexPrefs.setInt(ctx, "scanner_early_stop", earlyStop) },
                        valueRange = 2f..12f,
                        enabled = !isThisModeRunning,
                        colors = sliderColors,
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        if (isThisModeRunning) {
                            CfScanner.stop()
                        } else {
                            startScan(mode)
                        }
                    },
                    modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isThisModeRunning) Color(0xFFDC2626) else theme.primary,
                        contentColor = Color.White,
                    ),
                ) {
                    Text(
                        if (isThisModeRunning) stringResource(R.string.cf_scanner_stop) else stringResource(R.string.cf_scanner_start),
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                    )
                }
            }

            if (CfScanner.liveMode == mode && progress.total > 0) {
                val frac = if (!progress.running && progress.earlyStopped) 1f else (progress.tested.toFloat() / progress.total.coerceAtLeast(1)).coerceIn(0f, 1f)
                LinearProgressIndicator(
                    progress = { frac },
                    modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(99.dp)),
                    color = if (progress.earlyStopped) Color(0xFF22C55E) else theme.primary,
                    trackColor = OryvexThemes.canvas,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = stringResource(
                            R.string.cf_scanner_progress,
                            PersianDigits.format(progress.tested),
                            PersianDigits.format(progress.total),
                            PersianDigits.format(visibleResults.size),
                        ),
                        color = Color(0xFF94A3B8),
                        fontSize = 11.5.sp,
                        modifier = Modifier.weight(1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (progress.earlyStopped) {
                        Text(
                            text = stringResource(R.string.scanner_early_stopped),
                            color = Color(0xFF34D399),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }

            LazyColumn(modifier = Modifier.heightIn(max = 240.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(visibleResults, key = { "${it.ip}:${it.port}" }) { item ->
                    val candidateValue = if (isWarp) "${item.ip}:${item.port}" else item.ip
                    val isApplied = activeValue == candidateValue
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(OryvexThemes.canvas)
                            .border(1.dp, if (isApplied) theme.hi else OryvexThemes.border, RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(candidateValue, color = Color.White, fontFamily = OryvexMonoFont(), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${PersianDigits.formatMs(item.rttMs)} • ±${PersianDigits.format(item.jitterMs)} • ${PersianDigits.format(item.lossPct)}%",
                                color = if (item.rttMs <= 200) Color(0xFF34D399) else Color(0xFFFBBF24),
                                fontSize = 11.sp,
                            )
                        }
                        TextButton(onClick = { applyValue(candidateValue) }) {
                            Text(
                                if (isApplied) stringResource(R.string.cf_scanner_applied_btn) else stringResource(R.string.cf_scanner_apply_btn),
                                color = if (isApplied) Color(0xFF34D399) else theme.hi,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }
                }
            }
        }
    }
}
