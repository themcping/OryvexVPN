package com.muvixo.oryvexvpn.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import com.muvixo.oryvexvpn.R
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.CfScanProgress
import com.muvixo.oryvexvpn.CfScanner
import com.muvixo.oryvexvpn.PersianDigits
import kotlinx.coroutines.launch

@Composable
fun CfScannerSheet(
    onApplyIp: (String) -> Unit,
    onDismiss: () -> Unit,
    autoStartWarp: Boolean = false,
) {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    var mode by remember { mutableStateOf("warp") }
    var progress by remember { mutableStateOf(CfScanProgress()) }
    var appliedIp by remember { mutableStateOf("") }
    var autoApply by remember { mutableStateOf(autoStartWarp) }

    LaunchedEffect(autoStartWarp) {
        if (autoStartWarp && !progress.running) {
            mode = "warp"
            autoApply = true
            CfScanner.scan(mode = "warp") { p ->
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

    Surface(
        modifier = Modifier.fillMaxWidth().padding(16.dp),
        shape = RoundedCornerShape(20.dp),
        color = Color(0xFF111827),
        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF1E293B)),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = stringResource(R.string.cf_scanner_title),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                TextButton(onClick = { CfScanner.stop(); onDismiss() }) {
                    Text(stringResource(R.string.close), color = Color(0xFF93C5FD))
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("warp" to "WARP Endpoint", "cdn" to "Cloudflare CDN").forEach { (id, label) ->
                    val selected = mode == id
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (selected) Color(0xFF2563EB) else Color(0xFF162033))
                            .clickable(enabled = !progress.running) { mode = id }
                            .padding(vertical = 9.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(label, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        if (progress.running) {
                            CfScanner.stop()
                        } else {
                            autoApply = true
                            appliedIp = ""
                            scope.launch {
                                CfScanner.scan(mode = mode) { p ->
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
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = if (progress.running) Color(0xFFDC2626) else Color(0xFF2563EB)),
                ) {
                    Text(
                        if (progress.running) stringResource(R.string.cf_scanner_stop) else stringResource(R.string.cf_scanner_start)
                    )
                }
            }

            if (progress.total > 0) {
                val frac = (progress.tested.toFloat() / progress.total.coerceAtLeast(1)).coerceIn(0f, 1f)
                LinearProgressIndicator(progress = { frac }, modifier = Modifier.fillMaxWidth(), color = Color(0xFF2563EB))
                Text(
                    text = stringResource(R.string.cf_scanner_progress, PersianDigits.format(progress.tested), PersianDigits.format(progress.total), PersianDigits.format(progress.results.size)),
                    color = Color(0xFF94A3B8),
                    fontSize = 12.sp,
                )
            }

            LazyColumn(modifier = Modifier.heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(progress.results) { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFF162033))
                            .border(1.dp, Color(0xFF1E293B), RoundedCornerShape(10.dp))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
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
                                color = if (appliedIp == item.ip) Color(0xFF34D399) else Color(0xFF60A5FA),
                            )
                        }
                    }
                }
            }
        }
    }
}
