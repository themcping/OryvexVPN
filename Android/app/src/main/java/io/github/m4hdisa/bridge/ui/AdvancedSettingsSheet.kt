package io.github.m4hdisa.bridge.ui

import android.content.Context
import androidx.compose.foundation.background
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.m4hdisa.bridge.PersianDigits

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
}

@Composable
fun OryvexThemePickerSheet(onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    val isFa = PersianDigits.isPersian()
    val active = OryvexPrefs.currentThemeId

    Surface(
        modifier = Modifier.fillMaxWidth().padding(16.dp),
        shape = RoundedCornerShape(20.dp),
        color = OryvexThemes.tile,
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (isFa) "۲۰ تم اختصاصی OryvexVPN" else "20 OryvexVPN Themes",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                )
                TextButton(onClick = onDismiss) { Text(if (isFa) "بستن" else "Close") }
            }
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                modifier = Modifier.heightIn(max = 380.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(OryvexThemes.all) { preset ->
                    val selected = preset.id == active
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (selected) OryvexThemes.tileHi else OryvexThemes.canvas)
                            .border(1.dp, if (selected) preset.hi else OryvexThemes.border, RoundedCornerShape(12.dp))
                            .clickable { OryvexPrefs.setTheme(ctx, preset.id) }
                            .padding(horizontal = 10.dp, vertical = 9.dp),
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
                            if (isFa) preset.nameFa else preset.name,
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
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
    val isFa = PersianDigits.isPersian()

    // WARP Pro & Gool
    var warpMode by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_mode", "auto")) }
    var warpMtu by remember { mutableStateOf(OryvexPrefs.getInt(ctx, "warp_mtu", 1280)) }
    var warpEndpoint by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_custom_endpoint", "")) }
    var warpSni by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_custom_sni", "")) }
    var warpReserved by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_reserved", "")) }
    var warpNoise by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "warp_noise", false)) }
    var warpNoiseCount by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noise_count", "5-10")) }
    var warpNoiseSize by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noise_size", "50-100")) }
    var warpNoiseDelay by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "warp_noise_delay", "10-20")) }

    // Core & Anti-DPI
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
    var discordRpc by remember { mutableStateOf(OryvexPrefs.getBool(ctx, "discord_rpc", false)) }
    var customCfIp by remember { mutableStateOf(OryvexPrefs.getStr(ctx, "custom_cf_ip", "")) }

    val warpModes = listOf(
        "auto" to (if (isFa) "خودکار (سریع‌ترین)" else "Auto (Fastest)"),
        "auto_foreign" to (if (isFa) "خارجی خودکار (Gool + MiM)" else "Auto Foreign (Gool + MiM)"),
        "gool" to (if (isFa) "Gool (وارپ در وارپ H2)" else "Gool (WARP-in-WARP H2)"),
        "gool_h3" to (if (isFa) "Gool H3 (وارپ در وارپ H3)" else "Gool H3 (WARP-in-WARP H3)"),
        "mim_h2" to (if (isFa) "MiM H2 (مسک در مسک)" else "MiM H2 (MASQUE-in-MASQUE)"),
        "h3" to "MASQUE HTTP/3",
        "h2" to "MASQUE HTTP/2",
        "h2_fragment" to (if (isFa) "MASQUE H2 + فرگمنت" else "MASQUE H2 + Fragment"),
        "h2_hidden" to (if (isFa) "MASQUE H2 با SNI مخفی" else "MASQUE H2 Hidden SNI"),
        "wireguard" to (if (isFa) "وایرگارد (UDP)" else "WireGuard (UDP)"),
    )

    Surface(
        modifier = Modifier.fillMaxWidth().padding(16.dp),
        shape = RoundedCornerShape(20.dp),
        color = OryvexThemes.tile,
    ) {
        Column(
            modifier = Modifier.padding(16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (isFa) "تنظیمات کامل OryvexVPN و WARP Gool" else "Full OryvexVPN & WARP Gool Settings",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                )
                TextButton(onClick = onDismiss) { Text(if (isFa) "بستن" else "Close") }
            }

            // Section 1: WARP Engine & Gool
            Text(
                if (isFa) "موتور WARP و حالت Gool (وارپ در وارپ)" else "WARP Engine & Gool (WARP-in-WARP)",
                color = OryvexThemes.byId(OryvexPrefs.currentThemeId).hi,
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
                                    .background(if (selected) OryvexThemes.byId(OryvexPrefs.currentThemeId).primary.copy(alpha = 0.22f) else OryvexThemes.canvas)
                                    .border(1.dp, if (selected) OryvexThemes.byId(OryvexPrefs.currentThemeId).hi else OryvexThemes.border, RoundedCornerShape(10.dp))
                                    .clickable {
                                        warpMode = id
                                        OryvexPrefs.setStr(ctx, "warp_mode", id)
                                    }
                                    .padding(horizontal = 8.dp, vertical = 8.dp),
                            ) {
                                Text(
                                    label,
                                    color = if (selected) Color.White else Color(0xFFD4D4D8),
                                    fontSize = 11.5.sp,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                    maxLines = 1,
                                )
                            }
                        }
                    }
                }
            }

            Text("${if (isFa) "اندازه MTU وارپ" else "WARP MTU Size"}: ${PersianDigits.format(warpMtu)}", color = Color(0xFFD4D4D8), fontSize = 12.sp)
            Slider(value = warpMtu.toFloat(), onValueChange = { warpMtu = it.toInt(); OryvexPrefs.setInt(ctx, "warp_mtu", warpMtu) }, valueRange = 1200f..1420f)

            OutlinedTextField(
                value = warpEndpoint,
                onValueChange = { warpEndpoint = it.trim(); OryvexPrefs.setStr(ctx, "warp_custom_endpoint", warpEndpoint) },
                label = { Text(if (isFa) "اندپوینت اختصاصی WARP (IP:Port)" else "Custom WARP Endpoint (IP:Port)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = warpSni,
                onValueChange = { warpSni = it.trim(); OryvexPrefs.setStr(ctx, "warp_custom_sni", warpSni) },
                label = { Text(if (isFa) "SNI اختصاصی WARP" else "Custom WARP SNI") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = warpReserved,
                onValueChange = { warpReserved = it.trim(); OryvexPrefs.setStr(ctx, "warp_reserved", warpReserved) },
                label = { Text(if (isFa) "بایت‌های Reserved وارپ (مثلاً 12,34,56)" else "WARP Reserved Bytes (e.g. 12,34,56)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(if (isFa) "نویز و پکت‌های جعلی WARP (ضد DPI)" else "WARP Noise / Junk Packets", color = Color(0xFFE4E4E7), fontSize = 13.sp)
                Switch(checked = warpNoise, onCheckedChange = { warpNoise = it; OryvexPrefs.setBool(ctx, "warp_noise", it) })
            }
            if (warpNoise) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(
                        value = warpNoiseCount,
                        onValueChange = { warpNoiseCount = it; OryvexPrefs.setStr(ctx, "warp_noise_count", it) },
                        label = { Text(if (isFa) "تعداد" else "Count") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = warpNoiseSize,
                        onValueChange = { warpNoiseSize = it; OryvexPrefs.setStr(ctx, "warp_noise_size", it) },
                        label = { Text(if (isFa) "اندازه" else "Size") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = warpNoiseDelay,
                        onValueChange = { warpNoiseDelay = it; OryvexPrefs.setStr(ctx, "warp_noise_delay", it) },
                        label = { Text(if (isFa) "تاخیر" else "Delay") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            // Section 2: Core, DNS & Anti-DPI
            Spacer(Modifier.height(4.dp))
            Text(
                if (isFa) "تنظیمات هسته، DNS و ضد فیلترینگ" else "Core, DNS & Anti-DPI Settings",
                color = OryvexThemes.byId(OryvexPrefs.currentThemeId).hi,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp,
            )

            Text("${if (isFa) "اندازه MTU" else "MTU Size"}: ${PersianDigits.format(mtu)}", color = Color(0xFFD4D4D8), fontSize = 12.sp)
            Slider(value = mtu.toFloat(), onValueChange = { mtu = it.toInt(); OryvexPrefs.setInt(ctx, "mtu", mtu) }, valueRange = 1200f..1500f)

            Text("${if (isFa) "تایم‌اوت اتصال (ثانیه)" else "Dial Timeout (s)"}: ${PersianDigits.format(timeout)}", color = Color(0xFFD4D4D8), fontSize = 12.sp)
            Slider(value = timeout.toFloat(), onValueChange = { timeout = it.toInt(); OryvexPrefs.setInt(ctx, "dial_timeout", timeout) }, valueRange = 3f..25f)

            OutlinedTextField(
                value = customCfIp,
                onValueChange = { customCfIp = it.trim(); OryvexPrefs.setStr(ctx, "custom_cf_ip", customCfIp) },
                label = { Text(if (isFa) "آی‌پی تمیز اختصاصی کلودفلر" else "Custom Cloudflare Clean IP") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = remoteDns,
                onValueChange = { remoteDns = it.trim(); OryvexPrefs.setStr(ctx, "remote_dns", remoteDns) },
                label = { Text(if (isFa) "DNS ریموت (DoH / UDP)" else "Remote DNS (DoH / UDP)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = directDns,
                onValueChange = { directDns = it.trim(); OryvexPrefs.setStr(ctx, "direct_dns", directDns) },
                label = { Text(if (isFa) "DNS مستقیم" else "Direct DNS") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = fragLen,
                    onValueChange = { fragLen = it; OryvexPrefs.setStr(ctx, "tls_frag_len", it) },
                    label = { Text(if (isFa) "طول فرگمنت" else "Fragment Length") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
                OutlinedTextField(
                    value = fragInt,
                    onValueChange = { fragInt = it; OryvexPrefs.setStr(ctx, "tls_frag_int", it) },
                    label = { Text(if (isFa) "بازه فرگمنت (ms)" else "Fragment Interval") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
            }

            val toggles = listOf(
                Triple(if (isFa) "باز کردن سریع TCP (Fast Open)" else "TCP Fast Open", tfo) { v: Boolean -> tfo = v; OryvexPrefs.setBool(ctx, "tfo", v) },
                Triple(if (isFa) "فرگمنت TLS" else "TLS Fragment", frag) { v: Boolean -> frag = v; OryvexPrefs.setBool(ctx, "tls_frag", v) },
                Triple(if (isFa) "مالتی‌پلکس (Mux)" else "Multiplexing (Mux)", mux) { v: Boolean -> mux = v; OryvexPrefs.setBool(ctx, "mux", v) },
                Triple(if (isFa) "تشخیص ترافیک (Sniffing)" else "Traffic Sniffing", sniffing) { v: Boolean -> sniffing = v; OryvexPrefs.setBool(ctx, "sniffing", v) },
                Triple(if (isFa) "دور زدن شبکه محلی (Bypass LAN)" else "Bypass LAN", bypassLan) { v: Boolean -> bypassLan = v; OryvexPrefs.setBool(ctx, "bypass_lan", v) },
                Triple(if (isFa) "اتصال مجدد خودکار" else "Auto Reconnect", autoRec) { v: Boolean -> autoRec = v; OryvexPrefs.setBool(ctx, "auto_reconnect", v) },
                Triple(if (isFa) "کیل‌سوئیچ / مسیریابی سخت‌گیرانه" else "Kill Switch / Strict Route", strict) { v: Boolean -> strict = v; OryvexPrefs.setBool(ctx, "strict_route", v) },
                Triple(if (isFa) "پذیرش گواهی ناامن (Allow Insecure)" else "Allow Insecure TLS", insecure) { v: Boolean -> insecure = v; OryvexPrefs.setBool(ctx, "allow_insecure", v) },
                Triple(if (isFa) "نمایش وضعیت در Discord RPC" else "Discord RPC Bridge", discordRpc) { v: Boolean -> discordRpc = v; OryvexPrefs.setBool(ctx, "discord_rpc", v) },
            )
            toggles.forEach { (label, checked, onToggle) ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(label, color = Color(0xFFE4E4E7), fontSize = 13.sp)
                    Switch(checked = checked, onCheckedChange = onToggle)
                }
            }
        }
    }
}
