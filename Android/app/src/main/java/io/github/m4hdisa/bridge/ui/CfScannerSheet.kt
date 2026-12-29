package io.github.m4hdisa.bridge.ui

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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.m4hdisa.bridge.CfScanProgress
import io.github.m4hdisa.bridge.CfScanner
import io.github.m4hdisa.bridge.PersianDigits
import kotlinx.coroutines.launch

@Composable
fun CfScannerSheet(
    onApplyIp: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val isFa = PersianDigits.isPersian()
    var mode by remember { mutableStateOf("cdn") }
    var progress by remember { mutableStateOf(CfScanProgress()) }
    var appliedIp by remember { mutableStateOf("") }

    Surface(
        modifier = Modifier.fillMaxWidth().padding(16.dp),
        shape = RoundedCornerShape(20.dp),
        color = OryvexThemes.tile,
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = if (isFa) "اسکنر آی‌پی کلودفلر" else "Cloudflare IP Scanner",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                TextButton(onClick = { CfScanner.stop(); onDismiss() }) {
                    Text(if (isFa) "بستن" else "Close")
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("cdn" to "Cloudflare CDN", "warp" to "WARP Endpoint").forEach { (id, label) ->
                    val selected = mode == id
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (selected) MaterialTheme.colorScheme.primary else OryvexThemes.tileHi)
                            .clickable(enabled = !progress.running) { mode = id }
                            .padding(vertical = 8.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(label, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            Button(
                onClick = {
                    if (progress.running) {
                        CfScanner.stop()
                    } else {
                        scope.launch {
                            CfScanner.scan(mode = mode) { p -> progress = p }
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            ) {
                Text(
                    if (progress.running) (if (isFa) "توقف اسکن" else "Stop Scan")
                    else (if (isFa) "شروع اسکن آی‌پی تمیز" else "Start Clean IP Scan")
                )
            }

            if (progress.total > 0) {
                val frac = (progress.tested.toFloat() / progress.total.coerceAtLeast(1)).coerceIn(0f, 1f)
                LinearProgressIndicator(progress = { frac }, modifier = Modifier.fillMaxWidth())
                Text(
                    text = if (isFa) "تست‌شده: ${PersianDigits.format(progress.tested)} / ${PersianDigits.format(progress.total)} • یافت‌شده: ${PersianDigits.format(progress.results.size)}"
                    else "Tested: ${progress.tested}/${progress.total} • Found: ${progress.results.size}",
                    color = Color(0xFFA1A1AA),
                    fontSize = 12.sp,
                )
            }

            LazyColumn(modifier = Modifier.heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(progress.results) { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(OryvexThemes.tileHi)
                            .border(1.dp, OryvexThemes.border, RoundedCornerShape(10.dp))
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
                        TextButton(onClick = { appliedIp = item.ip; onApplyIp(item.ip) }) {
                            Text(if (appliedIp == item.ip) (if (isFa) "اعمال شد" else "Applied") else (if (isFa) "اعمال" else "Apply"))
                        }
                    }
                }
            }
        }
    }
}
