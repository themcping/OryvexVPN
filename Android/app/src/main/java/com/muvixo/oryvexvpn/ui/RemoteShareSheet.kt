package com.muvixo.oryvexvpn.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.R
import com.muvixo.oryvexvpn.RemoteShare

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RemoteShareSheet(model: AppModel, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = Oryvex.popover) {
        RemoteShareBody(model, showPageHeader = false)
    }
}

@Composable
fun RemoteSharePage(model: AppModel) {
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        AppHeader(stringResource(R.string.remote_share_title), { HeaderTile(Icons.WifiHighFill) })
        Spacer(Modifier.height(8.dp))
        RemoteShareBody(model, showPageHeader = false, horizontalPadding = 0.dp)
    }
}

@Composable
private fun RemoteShareBody(
    model: AppModel,
    showPageHeader: Boolean = true,
    horizontalPadding: androidx.compose.ui.unit.Dp = 18.dp,
) {
    val context = LocalContext.current
    val cfg = model.remoteShare
    var portText by remember(cfg.port) { mutableStateOf(cfg.port.toString()) }
    var refreshTick by remember { mutableIntStateOf(0) }
    val ips = remember(cfg.enabled, cfg.port, refreshTick) { RemoteShare.localAddresses() }
    var selectedIp by remember(ips) { mutableStateOf(ips.firstOrNull()) }
    var qrProto by remember { mutableStateOf("socks5") }
    val links = remember(cfg, ips, selectedIp) { RemoteShare.buildLinks(cfg, ips, selectedIp) }
    val activeQrContent = remember(links, qrProto) {
        if (links == null) null else if (qrProto == "http") links.httpLink else links.socksLink
    }
    val qr = remember(activeQrContent) { activeQrContent?.let { RemoteShare.qrBitmap(it, 480) } }

    fun copy(label: String, text: String) {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        cm?.setPrimaryClip(ClipData.newPlainText(label, text))
        OryvexToast.show(context.getString(R.string.copied), OryvexToastKind.Success)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = horizontalPadding)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (showPageHeader) {
            Text(
                text = stringResource(R.string.remote_share_title),
                style = MaterialTheme.typography.titleLarge,
            )
        }
        Text(
            text = stringResource(R.string.remote_share_desc),
            style = MaterialTheme.typography.bodySmall,
            color = Oryvex.mutedForeground,
        )

        // Enable LAN / Hotspot proxy toggle
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(Oryvex.card)
                .border(1.dp, Oryvex.border, RoundedCornerShape(14.dp))
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.WifiHigh, null, Modifier.size(20.dp), tint = Oryvex.brand)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.remote_share_enable), style = MaterialTheme.typography.titleSmall)
                Text(stringResource(R.string.remote_share_enable_hint), style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
            }
            Spacer(Modifier.width(12.dp))
            OryvexSwitch(cfg.enabled, onChange = { on ->
                model.updateRemoteShare(cfg.copy(enabled = on, relayHost = ""))
            })
        }

        // Local Network IPs + Refresh
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(Oryvex.card)
                .border(1.dp, Oryvex.border, RoundedCornerShape(14.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = stringResource(R.string.lan_share_local_ip),
                    style = MaterialTheme.typography.titleSmall,
                    modifier = Modifier.weight(1f),
                )
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { refreshTick++ }
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(Icons.RefreshCw, null, Modifier.size(14.dp), tint = Oryvex.brand)
                    Text(stringResource(R.string.lan_share_refresh), style = MaterialTheme.typography.labelMedium, color = Oryvex.brand)
                }
            }

            if (ips.isEmpty()) {
                Text(
                    text = stringResource(R.string.lan_share_no_ip),
                    style = MaterialTheme.typography.bodySmall,
                    color = Oryvex.mutedForeground,
                )
            } else {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        for (ip in ips) {
                            val active = ip == (selectedIp ?: ips.first())
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) Oryvex.primary.copy(alpha = 0.16f) else Oryvex.background)
                                    .border(
                                        1.dp,
                                        if (active) Oryvex.primary else Oryvex.border,
                                        RoundedCornerShape(10.dp),
                                    )
                                    .clickable { selectedIp = ip }
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                            ) {
                                Text(
                                    text = "$ip:${cfg.port}",
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontFamily = OryvexMonoFont(),
                                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                                    ),
                                    color = if (active) Oryvex.foreground else Oryvex.mutedForeground,
                                )
                            }
                        }
                    }
                }
            }
        }

        // Port input (full width, clean numeric)
        OutlinedTextField(
            value = portText,
            onValueChange = { v ->
                portText = v.filter { it.isDigit() }.take(5)
                portText.toIntOrNull()?.takeIf { it in 1024..65535 }?.let { p ->
                    model.updateRemoteShare(cfg.copy(port = p, relayHost = ""))
                }
            },
            label = { Text(stringResource(R.string.remote_share_port)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        // Optional Auth toggle & credentials
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(Oryvex.card)
                .border(1.dp, Oryvex.border, RoundedCornerShape(14.dp))
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.remote_share_auth), style = MaterialTheme.typography.titleSmall)
                if (cfg.requireAuth) {
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        Text(
                            "${cfg.username} / ${cfg.password}",
                            style = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont()),
                            color = Oryvex.brand,
                        )
                    }
                }
            }
            OryvexSwitch(cfg.requireAuth, onChange = { on ->
                model.updateRemoteShare(cfg.copy(requireAuth = on, relayHost = ""))
            })
        }

        if (cfg.requireAuth) {
            OutlinedButton(
                onClick = { model.regenerateRemoteSharePassword() },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            ) {
                Text(stringResource(R.string.remote_share_regen_pass))
            }
        }

        // Active Endpoint + Scannable QR Code + Copy / Share buttons
        if (cfg.enabled && links != null) {
            HorizontalDivider(color = Oryvex.border)

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(Oryvex.card)
                    .border(1.dp, Oryvex.brand.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
                    .padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = stringResource(R.string.remote_share_ready),
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                    color = Oryvex.success,
                )
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Text(
                        text = "${links.host}:${links.port}",
                        style = MaterialTheme.typography.titleMedium.copy(fontFamily = OryvexMonoFont()),
                        color = Oryvex.foreground,
                    )
                }

                // Protocol switcher for QR Code (SOCKS5 / HTTP)
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(Oryvex.background)
                        .border(1.dp, Oryvex.border, RoundedCornerShape(10.dp))
                        .padding(3.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    for (proto in listOf("socks5" to "SOCKS5 QR", "http" to "HTTP QR")) {
                        val active = qrProto == proto.first
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) Oryvex.primary else Color.Transparent)
                                .clickable { qrProto = proto.first }
                                .padding(horizontal = 14.dp, vertical = 6.dp),
                        ) {
                            Text(
                                text = proto.second,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = if (active) Oryvex.primaryForeground else Oryvex.mutedForeground,
                            )
                        }
                    }
                }

                if (qr != null) {
                    Box(
                        modifier = Modifier
                            .size(196.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.White)
                            .padding(10.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            bitmap = qr.asImageBitmap(),
                            contentDescription = "LAN / Hotspot QR Code",
                            modifier = Modifier.size(176.dp),
                        )
                    }
                }

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { copy("IP:Port", "${links.host}:${links.port}") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Text(stringResource(R.string.remote_share_ip_port), fontSize = 12.sp)
                    }
                    OutlinedButton(
                        onClick = { copy("SOCKS5", links.socksLink) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Text("SOCKS5", fontSize = 12.sp)
                    }
                    OutlinedButton(
                        onClick = { copy("HTTP", links.httpLink) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Text("HTTP", fontSize = 12.sp)
                    }
                }

                Button(
                    onClick = {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(
                                Intent.EXTRA_TEXT,
                                "OryvexVPN LAN / Hotspot\nAddress: ${links.host}:${links.port}\nSOCKS5: ${links.socksLink}\nHTTP: ${links.httpLink}",
                            )
                        }
                        context.startActivity(Intent.createChooser(send, null))
                    },
                    modifier = Modifier.fillMaxWidth().height(44.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Oryvex.primary, contentColor = Oryvex.primaryForeground),
                ) {
                    Text(stringResource(R.string.remote_share_send))
                }
            }
        }

        // Quick LAN / Hotspot setup guide
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(Oryvex.card)
                .border(1.dp, Oryvex.border, RoundedCornerShape(14.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = stringResource(R.string.lan_share_guide_title),
                style = MaterialTheme.typography.titleSmall,
                color = Oryvex.foreground,
            )
            Text(
                text = stringResource(R.string.lan_share_guide_body),
                style = MaterialTheme.typography.bodySmall,
                color = Oryvex.mutedForeground,
                lineHeight = 19.sp,
            )
        }
    }
}
