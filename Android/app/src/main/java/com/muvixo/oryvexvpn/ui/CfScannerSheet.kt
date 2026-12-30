package com.muvixo.oryvexvpn.ui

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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.CfScanProgress
import com.muvixo.oryvexvpn.CfScanner
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R
import kotlinx.coroutines.launch

@Composable
fun CfScannerSheet(
    onApplyIp: (String) -> Unit,
    onDismiss: () -> Unit,
    autoStartWarp: Boolean = false,
) {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    val theme = OryvexThemes.byId(OryvexPrefs.currentThemeId)
    var mode by remember { mutableStateOf("warp") }
    var progress by remember { mutableStateOf(CfScanProgress()) }
    var appliedIp by remember { mutableStateOf("") }
    var autoApply by remember { mutableStateOf(autoStartWarp) }

    fun startScan(targetMode: String) {
        autoApply = true
        appliedIp = ""
        progress = CfScanProgress(running = true, tested = 0, total = 36, results = emptyList())
        scope.launch {
            CfScanner.scan(mode = targetMode) { p ->
                progress = p
                if (!p.running && autoApply && p.results.isNotEmpty() && appliedIp.isEmpty()) {
                    val best = p.results.first()
                    appliedIp = best.ip
                    onApplyIp(best.ip)
                    OryvexToast.show(
                        ctx.getString(R.string.cf_scanner_applied_best, best.ip, PersianDigits.format(best.rttMs)),
                        OryvexToastKind.Success,
                    )
                }
            }
        }
    }

    LaunchedEffect(autoStartWarp) {
        if (autoStartWarp && !progress.running) {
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
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = stringResource(R.string.cf_scanner_title),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = { CfScanner.stop(); onDismiss() }) {
                    Text(
                        stringResource(R.string.close),
                        color = theme.hi,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }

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

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        if (progress.running) {
                            CfScanner.stop()
                        } else {
                            startScan(mode)
                        }
                    },
                    modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (progress.running) Color(0xFFDC2626) else theme.primary,
                        contentColor = Color.White,
                    ),
                ) {
                    Text(
                        if (progress.running) stringResource(R.string.cf_scanner_stop) else stringResource(R.string.cf_scanner_start),
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                    )
                }
            }

            if (progress.total > 0) {
                val frac = (progress.tested.toFloat() / progress.total.coerceAtLeast(1)).coerceIn(0f, 1f)
                LinearProgressIndicator(
                    progress = { frac },
                    modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(99.dp)),
                    color = theme.primary,
                    trackColor = OryvexThemes.canvas,
                )
                Text(
                    text = stringResource(
                        R.string.cf_scanner_progress,
                        PersianDigits.format(progress.tested),
                        PersianDigits.format(progress.total),
                        PersianDigits.format(progress.results.size),
                    ),
                    color = Color(0xFF94A3B8),
                    fontSize = 12.sp,
                )
            }

            LazyColumn(modifier = Modifier.heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(progress.results) { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(OryvexThemes.canvas)
                            .border(1.dp, if (appliedIp == item.ip) theme.hi else OryvexThemes.border, RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${item.ip}:${item.port}", color = Color.White, fontFamily = FontFamily.Monospace, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${PersianDigits.formatMs(item.rttMs)} • ±${PersianDigits.format(item.jitterMs)} • ${PersianDigits.format(item.lossPct)}%",
                                color = Color(0xFF34D399),
                                fontSize = 11.sp,
                            )
                        }
                        TextButton(onClick = {
                            appliedIp = item.ip
                            onApplyIp(item.ip)
                            OryvexToast.show(
                                ctx.getString(R.string.cf_scanner_applied_one, item.ip),
                                OryvexToastKind.Success,
                            )
                        }) {
                            Text(
                                if (appliedIp == item.ip) stringResource(R.string.cf_scanner_applied_btn) else stringResource(R.string.cf_scanner_apply_btn),
                                color = if (appliedIp == item.ip) Color(0xFF34D399) else theme.hi,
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
