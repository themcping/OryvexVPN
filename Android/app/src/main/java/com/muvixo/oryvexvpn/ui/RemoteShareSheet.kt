package com.muvixo.oryvexvpn.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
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
import com.muvixo.oryvexvpn.RemoteShareCrypto
import com.muvixo.oryvexvpn.PersianDigits

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RemoteShareSheet(model: AppModel, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = Oryvex.popover) {
        RemoteShareBody(model)
    }
}

@Composable
fun RemoteSharePage(model: AppModel) {
    RemoteShareBody(model)
}

@Composable
private fun RemoteShareBody(model: AppModel) {
    val context = LocalContext.current
    val cfg = model.remoteShare
    var portText by remember(cfg.port) { mutableStateOf(cfg.port.toString()) }
    var relayText by remember(cfg.relayHost) { mutableStateOf(cfg.relayHost) }
    val ips = remember(cfg.enabled, cfg.port, cfg.relayHost) { RemoteShare.localAddresses() }
    val links = remember(cfg, ips) { RemoteShare.buildLinks(cfg, ips) }
    val qr = remember(links?.socksLink) { links?.let { RemoteShare.qrBitmap(it.socksLink, 420) } }

    fun copy(label: String, text: String) {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        cm?.setPrimaryClip(ClipData.newPlainText(label, text))
        OryvexToast.show(context.getString(R.string.copied), OryvexToastKind.Success)
    }


        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Cloudflared RS- Invite Code (Guest Connect)
            var rsInput by remember { mutableStateOf("") }
            var rsCleanIp by remember { mutableStateOf("") }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(Oryvex.card)
                    .border(1.dp, Oryvex.border, RoundedCornerShape(16.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    stringResource(R.string.rs_invite_title),
                    style = MaterialTheme.typography.titleSmall,
                    color = Oryvex.foreground,
                )
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    OutlinedTextField(
                        value = rsInput,
                        onValueChange = { rsInput = it },
                        placeholder = { Text("RS-...", fontSize = 13.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = rsCleanIp,
                        onValueChange = { rsCleanIp = it },
                        placeholder = { Text(stringResource(R.string.rs_clean_ip_hint), fontSize = 13.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Button(
                    onClick = {
                        runCatching {
                            val invite = RemoteShareCrypto.decode(rsInput)
                            val uri = RemoteShareCrypto.buildGuestVlessUri(invite, rsCleanIp.ifBlank { null })
                            model.addText(uri)
                            rsInput = ""
                            OryvexToast.show(
                                context.getString(R.string.rs_invite_imported, invite.fullHost),
                                OryvexToastKind.Success,
                            )
                        }.onFailure { err ->
                            OryvexToast.show(err.message ?: "Invalid RS- code", OryvexToastKind.Error)
                        }
                    },
                    enabled = rsInput.trim().startsWith("RS-", ignoreCase = true),
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Oryvex.primary),
                ) {
                    Text(stringResource(R.string.rs_invite_import_btn))
                }
            }

            Text(
                text = stringResource(R.string.remote_share_title),
                style = MaterialTheme.typography.titleLarge,
            )
            Text(
                text = stringResource(R.string.remote_share_desc),
                style = MaterialTheme.typography.bodySmall,
                color = Oryvex.mutedForeground,
            )

            // Enable toggle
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
                    Text(stringResource(R.string.remote_share_enable), style = MaterialTheme.typography.titleSmall)
                    Text(stringResource(R.string.remote_share_enable_hint), style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
                }
                Spacer(Modifier.width(12.dp))
                BridgeSwitch(cfg.enabled, onChange = { on ->
                    model.updateRemoteShare(cfg.copy(enabled = on))
                })
            }

            // Port + Relay host
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = portText,
                    onValueChange = { v ->
                        portText = v.filter { it.isDigit() }.take(5)
                        portText.toIntOrNull()?.takeIf { it in 1024..65535 }?.let { p ->
                            model.updateRemoteShare(cfg.copy(port = p))
                        }
                    },
                    label = { Text(stringResource(R.string.remote_share_port)) },
                    singleLine = true,
                    modifier = Modifier.weight(0.4f),
                )
                OutlinedTextField(
                    value = relayText,
                    onValueChange = { v ->
                        relayText = v
                        model.updateRemoteShare(cfg.copy(relayHost = v.trim()))
                    },
                    label = { Text(stringResource(R.string.remote_share_relay_host)) },
                    placeholder = { Text("100.x.x.x / domain") },
                    singleLine = true,
                    modifier = Modifier.weight(0.6f),
                )
            }

            // Auth toggle & credentials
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
                                style = MaterialTheme.typography.bodySmall.copy(fontFamily = GeistMono),
                                color = Oryvex.brand,
                            )
                        }
                    }
                }
                BridgeSwitch(cfg.requireAuth, onChange = { on ->
                    model.updateRemoteShare(cfg.copy(requireAuth = on))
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

            // Active Endpoint + QR Code + Share buttons
            if (cfg.enabled && links != null) {
                HorizontalDivider(color = Oryvex.border)

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Oryvex.card)
                        .border(1.dp, Oryvex.brand.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = stringResource(R.string.remote_share_ready),
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        color = Oryvex.success,
                    )
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        Text(
                            text = "${links.host}:${links.port}",
                            style = MaterialTheme.typography.titleSmall.copy(fontFamily = GeistMono),
                            color = Oryvex.foreground,
                        )
                    }

                    if (qr != null) {
                        Box(
                            modifier = Modifier
                                .size(176.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color.White)
                                .padding(8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Image(
                                bitmap = qr.asImageBitmap(),
                                contentDescription = "Remote Share QR",
                                modifier = Modifier.size(160.dp),
                            )
                        }
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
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
                        OutlinedButton(
                            onClick = { copy("Bridge", links.shareLink) },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text("Bridge", fontSize = 12.sp)
                        }
                    }

                    Button(
                        onClick = {
                            val send = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, "Bridge Remote Share\nSOCKS5: ${links.socksLink}\nHTTP: ${links.httpLink}\nLink: ${links.shareLink}")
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
        }
    
}
