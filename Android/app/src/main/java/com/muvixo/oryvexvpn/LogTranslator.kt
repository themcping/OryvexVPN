package com.muvixo.oryvexvpn

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * 2-layer log translator for Android (1:1 parity with Windows logTranslator.ts):
 *  1) Instant offline regex/dictionary translation for 55+ common VPN/WARP/Tor/Xray/Mirror/DNS log lines.
 *  2) Async multi-API free online fallback (Google GTX -> MyMemory -> Lingva) with caching.
 * Also provides [splitLogTag] so technical [tag] prefixes render cleanly as LTR pills alongside RTL text.
 */
object LogTranslator {
    private val cache = ConcurrentHashMap<String, String>()
    private const val MAX_CACHE = 800

    data class TaggedLine(val tag: String?, val body: String)

    private val tagRegex = Regex("^(\\[[^\\]]+\\])\\s*(.*)$")
    private val leadingMarkerRegex = Regex("^\\[(?:\\*|\\+|-|!)\\]\\s*")
    private val persianCharRegex = Regex("[\\u0600-\\u06FF]")

    fun splitLogTag(line: String): TaggedLine {
        val m = tagRegex.matchEntire(line.trim()) ?: return TaggedLine(null, line)
        return TaggedLine(m.groupValues[1], m.groupValues[2])
    }

    fun hasPersian(text: String): Boolean = persianCharRegex.containsMatchIn(text)

    private data class Rule(
        val regex: Regex,
        val fa: (MatchResult) -> String,
        val ru: (MatchResult) -> String,
        val zh: (MatchResult) -> String,
    )

    private fun d(s: String): String = PersianDigits.format(s, true)

    private val rules: List<Rule> = listOf(
        Rule(Regex("^Disconnected$", RegexOption.IGNORE_CASE),
            { "اتصال قطع شد" }, { "Отключено" }, { "已断开连接" }),
        Rule(Regex("^Free WARP:\\s*looking for a way through \\((.+)\\)$", RegexOption.IGNORE_CASE),
            { "وارپ رایگان: جستجوی مسیر اتصال (${it.groupValues[1]})" },
            { "Free WARP: поиск рабочего пути (${it.groupValues[1]})" },
            { "免费 WARP：正在寻找可用连接方式（${it.groupValues[1]}）" }),
        Rule(Regex("^Free WARP:\\s*trying endpoint (\\S+)\\s*\\((.+)\\)$", RegexOption.IGNORE_CASE),
            { "وارپ رایگان: تست اندپوینت ${it.groupValues[1]} (${it.groupValues[2]})" },
            { "Free WARP: проверка эндпоинта ${it.groupValues[1]} (${it.groupValues[2]})" },
            { "免费 WARP：正在测试端点 ${it.groupValues[1]}（${it.groupValues[2]}）" }),
        Rule(Regex("^Free WARP:\\s*exit in (\\S+) at full speed\\..*", RegexOption.IGNORE_CASE),
            { "وارپ رایگان: خروج از ${it.groupValues[1]} با حداکثر سرعت (دست‌دهی اولیه از طریق سایفون و سپس روی خط شما)" },
            { "Free WARP: выход через ${it.groupValues[1]} на полной скорости (рукопожатие через Psiphon, затем напрямую)" },
            { "免费 WARP：全速从 ${it.groupValues[1]} 出口（握手经 Psiphon，随后切换为直连）" }),
        Rule(Regex("^Free WARP connected with (.+)$", RegexOption.IGNORE_CASE),
            { "وارپ رایگان متصل شد با ${it.groupValues[1]}" },
            { "Free WARP подключён через ${it.groupValues[1]}" },
            { "免费 WARP 已连接：${it.groupValues[1]}" }),
        Rule(Regex("^Free WARP:\\s*connecting Psiphon through WARP$", RegexOption.IGNORE_CASE),
            { "وارپ رایگان: در حال اتصال سایفون از طریق تونل WARP" },
            { "Free WARP: подключение Psiphon через WARP" },
            { "免费 WARP：正在通过 WARP 连接 Psiphon" }),
        Rule(Regex("^Free WARP:\\s*Psiphon connected,\\s*exit (\\S+)\\s*\\((.+)\\)$", RegexOption.IGNORE_CASE),
            { "وارپ رایگان: سایفون متصل شد، خروجی ${it.groupValues[1]} (${it.groupValues[2]})" },
            { "Free WARP: Psiphon подключён, выход ${it.groupValues[1]} (${it.groupValues[2]})" },
            { "免费 WARP：Psiphon 已连接，出口 ${it.groupValues[1]}（${it.groupValues[2]}）" }),
        Rule(Regex("^Free WARP:\\s*Cloudflare registers this exit address in Iran\\..*", RegexOption.IGNORE_CASE),
            { "وارپ رایگان: کلودفلر این IP خروجی را در ایران ثبت کرده است (برای دسترسی کامل، کشور دیگری انتخاب کنید)" },
            { "Free WARP: Cloudflare регистрирует этот выходной IP в Иране (выберите другую страну)" },
            { "免费 WARP：Cloudflare 将此出口 IP 标记为伊朗（请选择其他国家）" }),
        Rule(Regex("loaded existing (masque|warp) identity from .+", RegexOption.IGNORE_CASE),
            { "هویت ذخیره‌شده ${it.groupValues[1].uppercase(Locale.US)} با موفقیت بارگذاری شد" },
            { "Загружен сохранённый профиль ${it.groupValues[1].uppercase(Locale.US)}" },
            { "已加载本地保存的 ${it.groupValues[1].uppercase(Locale.US)} 身份配置" }),
        Rule(Regex("identity ready:\\s*device=(\\S+)\\s+ipv4=(\\S+)\\s+ipv6=(\\S+)", RegexOption.IGNORE_CASE),
            { "هویت WARP آماده است (IPv4 داخلی: ${it.groupValues[2]})" },
            { "Профиль WARP готов (внутренний IPv4: ${it.groupValues[2]})" },
            { "WARP 身份就绪（内网 IPv4：${it.groupValues[2]}）" }),
        Rule(Regex("performance profile:\\s*(\\w+)\\s*\\(cpus=(\\d+)\\s+mem=(\\d+)MB\\).*", RegexOption.IGNORE_CASE),
            { "پروفایل عملکرد سیستم: ${it.groupValues[1]} (${d(it.groupValues[2])} هسته · ${d(it.groupValues[3])} مگابایت رم)" },
            { "Профиль производительности: ${it.groupValues[1]} (CPU: ${it.groupValues[2]}, ОЗУ: ${it.groupValues[3]} МБ)" },
            { "性能配置：${it.groupValues[1]}（${it.groupValues[2]} 核 · ${it.groupValues[3]}MB 内存）" }),
        Rule(Regex("ECH off; the server name goes out in cleartext", RegexOption.IGNORE_CASE),
            { "ECH غیرفعال است؛ نام سرور (SNI) به‌صورت عادی ارسال می‌شود" },
            { "ECH отключён; имя сервера (SNI) передаётся открыто" },
            { "ECH 已关闭；服务器名称（SNI）以明文发送" }),
        Rule(Regex("using forced peer (\\S+)\\s*\\(probe skipped\\)", RegexOption.IGNORE_CASE),
            { "استفاده مستقیم از اندپوینت ${it.groupValues[1]} (بدون پروب اولیه)" },
            { "Используется заданный узел ${it.groupValues[1]} (проверка пропущена)" },
            { "直接使用指定节点 ${it.groupValues[1]}（跳过探测）" }),
        Rule(Regex("using cloudflare edge (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال به لبه کلودفلر ${it.groupValues[1]}" },
            { "Подключение к узлу Cloudflare ${it.groupValues[1]}" },
            { "正在连接 Cloudflare 边缘节点 ${it.groupValues[1]}" }),
        Rule(Regex("obfuscation profile:\\s*(\\S+)", RegexOption.IGNORE_CASE),
            { "پروفایل مخفی‌سازی ترافیک: ${it.groupValues[1]}" },
            { "Профиль обфускации: ${it.groupValues[1]}" },
            { "混淆配置：${it.groupValues[1]}" }),
        Rule(Regex("aethernoize primary profile:\\s*(\\S+)", RegexOption.IGNORE_CASE),
            { "پروفایل ضد‌فیلتر AetherNoize: ${it.groupValues[1]}" },
            { "Основной профиль AetherNoize: ${it.groupValues[1]}" },
            { "AetherNoize 主配置：${it.groupValues[1]}" }),
        Rule(Regex("\\[masque\\] MASQUE transport:\\s*(.+)", RegexOption.IGNORE_CASE),
            { "انتقال MASQUE: ${it.groupValues[1]}" },
            { "Транспорт MASQUE: ${it.groupValues[1]}" },
            { "MASQUE 传输：${it.groupValues[1]}" }),
        Rule(Regex("\\[h2\\] connecting tcp to (\\S+)", RegexOption.IGNORE_CASE),
            { "برقراری اتصال TCP (HTTP/2) به ${it.groupValues[1]}" },
            { "TCP-подключение (HTTP/2) к ${it.groupValues[1]}" },
            { "正在建立 TCP（HTTP/2）连接到 ${it.groupValues[1]}" }),
        Rule(Regex("\\[h2\\] fragmenting client hello:\\s*(.+)", RegexOption.IGNORE_CASE),
            { "تکه‌تکه‌سازی بسته ClientHello (Fragment): ${it.groupValues[1]}" },
            { "Фрагментация ClientHello: ${it.groupValues[1]}" },
            { "分片 ClientHello：${it.groupValues[1]}" }),
        Rule(Regex("tls verification:\\s*disabled.*", RegexOption.IGNORE_CASE),
            { "بررسی گواهی TLS: غیرفعال (حالت سریع بدون پینینگ)" },
            { "Проверка TLS-сертификата: отключена" },
            { "TLS 证书验证：已禁用" }),
        Rule(Regex("dialling out through the socks5 proxy at (\\S+)", RegexOption.IGNORE_CASE),
            { "عبور اتصال از طریق پروکسی محلی SOCKS5 در ${it.groupValues[1]}" },
            { "Подключение через локальный SOCKS5-прокси ${it.groupValues[1]}" },
            { "正通过本地 SOCKS5 代理 ${it.groupValues[1]} 拨号" }),
        Rule(Regex("hunting for a working MASQUE gateway.*", RegexOption.IGNORE_CASE),
            { "در حال جستجوی درگاه سالم MASQUE (تست کامل تونل و انتقال دیتا)..." },
            { "Поиск рабочего шлюза MASQUE (глубокая проверка)..." },
            { "正在搜索可用 MASQUE 网关（深度连通性验证）…" }),
        Rule(Regex("hunting for a working WireGuard endpoint.*", RegexOption.IGNORE_CASE),
            { "در حال جستجوی اندپوینت سالم WireGuard (تست دست‌دهی و انتقال دیتا)..." },
            { "Поиск рабочего эндпоинта WireGuard (рукопожатие + проверка трафика)..." },
            { "正在搜索可用 WireGuard 端点（握手与数据面验证）…" }),
        Rule(Regex("(?:wireguard )?scan mode=(\\w+).*?candidates=(\\d+).*", RegexOption.IGNORE_CASE),
            { "شروع اسکن WARP (حالت ${it.groupValues[1]} · ${d(it.groupValues[2])} کاندیدا)" },
            { "Запуск сканирования WARP (режим ${it.groupValues[1]} · ${it.groupValues[2]} кандидатов)" },
            { "开始扫描 WARP（模式 ${it.groupValues[1]} · ${it.groupValues[2]} 个候选）" }),
        Rule(Regex("wg candidate ok\\s+(?:endpoint=)?(\\S+:\\d+)(?:.*?rtt=([\\d.]+)(ms|s))?", RegexOption.IGNORE_CASE),
            {
                val rtt = it.groupValues[2]
                val u = if (it.groupValues[3] == "s") "ثانیه" else "میلی‌ثانیه"
                "اندپوینت سالم WARP پیدا شد: ${it.groupValues[1]}" + if (rtt.isNotEmpty()) " (پینگ ${d(rtt)} $u)" else ""
            },
            {
                val rtt = it.groupValues[2]
                val u = if (it.groupValues[3] == "s") "с" else "мс"
                "Найден рабочий эндпоинт WARP: ${it.groupValues[1]}" + if (rtt.isNotEmpty()) " ($rtt $u)" else ""
            },
            {
                val rtt = it.groupValues[2]
                val u = if (it.groupValues[3] == "s") "秒" else "毫秒"
                "发现可用 WARP 端点：${it.groupValues[1]}" + if (rtt.isNotEmpty()) "（延迟 $rtt$u）" else ""
            }),
        Rule(Regex("selected WireGuard endpoint (\\S+) using aethernoize profile '([^']+)'", RegexOption.IGNORE_CASE),
            { "اندپوینت WireGuard انتخاب شد: ${it.groupValues[1]} (پروفایل ${it.groupValues[2]})" },
            { "Выбран эндпоинт WireGuard ${it.groupValues[1]} (профиль ${it.groupValues[2]})" },
            { "已选择 WireGuard 端点 ${it.groupValues[1]}（配置 ${it.groupValues[2]}）" }),
        Rule(Regex("validating WireGuard tunnel with (\\S+).*", RegexOption.IGNORE_CASE),
            { "در حال تایید صحت تونل WireGuard با ${it.groupValues[1]}..." },
            { "Проверка туннеля WireGuard с ${it.groupValues[1]}..." },
            { "正在验证 WireGuard 隧道 ${it.groupValues[1]}…" }),
        Rule(Regex("wireguard tunnel validated.*; serving socks5", RegexOption.IGNORE_CASE),
            { "تونل WireGuard تایید شد (انتقال دیتا موفق)؛ راه‌اندازی SOCKS5 محلی" },
            { "Туннель WireGuard подтверждён; запуск локального SOCKS5" },
            { "WireGuard 隧道验证通过；已启动本地 SOCKS5" }),
        Rule(Regex("socks5 server listening on (\\S+)", RegexOption.IGNORE_CASE),
            { "پروکسی محلی SOCKS5 آماده شد روی ${it.groupValues[1]}" },
            { "Локальный SOCKS5-сервер слушает на ${it.groupValues[1]}" },
            { "本地 SOCKS5 服务已监听 ${it.groupValues[1]}" }),
        Rule(Regex("WireGuard tunnel ended:\\s*(.+)", RegexOption.IGNORE_CASE),
            { "تونل WireGuard قطع شد (${it.groupValues[1]})؛ در حال اتصال مجدد" },
            { "Туннель WireGuard завершён (${it.groupValues[1]}); переподключение" },
            { "WireGuard 隧道已断开（${it.groupValues[1]}）；正在重连" }),
        Rule(Regex("retrying last known-good WireGuard endpoint (\\S+).*", RegexOption.IGNORE_CASE),
            { "تلاش مجدد روی آخرین اندپوینت سالم WireGuard: ${it.groupValues[1]}" },
            { "Повторная попытка через последний рабочий эндпоинт ${it.groupValues[1]}" },
            { "正在重试上次可用的 WireGuard 端点 ${it.groupValues[1]}" }),
        Rule(Regex("last known-good endpoint (\\S+) no longer responds.*", RegexOption.IGNORE_CASE),
            { "اندپوینت قبلی ${it.groupValues[1]} دیگر پاسخ نمی‌دهد؛ شروع اسکن مجدد" },
            { "Прежний эндпоинт ${it.groupValues[1]} не отвечает; повторное сканирование" },
            { "上次可用端点 ${it.groupValues[1]} 无响应；重新扫描" }),
        Rule(Regex("scan deadline reached with no gateway", RegexOption.IGNORE_CASE),
            { "مهلت اسکن تمام شد و درگاه سالمی پیدا نشد" },
            { "Время сканирования истекло, рабочий шлюз не найден" },
            { "扫描超时，未找到可用网关" }),
        Rule(Regex("no usable MASQUE gateway found:.*", RegexOption.IGNORE_CASE),
            { "درگاه قابل‌استفاده MASQUE پیدا نشد؛ اسکن مجدد به‌زودی انجام می‌شود" },
            { "Подходящий шлюз MASQUE не найден; скоро повторный поиск" },
            { "未找到可用的 MASQUE 网关；稍后重新扫描" }),
        Rule(Regex("psiphon is waiting for the tunnel on (\\S+)", RegexOption.IGNORE_CASE),
            { "سایفون در انتظار آماده شدن تونل روی ${it.groupValues[1]}" },
            { "Psiphon ожидает туннель на ${it.groupValues[1]}" },
            { "Psiphon 正在等待 ${it.groupValues[1]} 上的隧道就绪" }),
        Rule(Regex("starting psiphon through the tunnel at (\\S+)", RegexOption.IGNORE_CASE),
            { "راه‌اندازی سایفون از طریق تونل روی ${it.groupValues[1]}" },
            { "Запуск Psiphon через туннель на ${it.groupValues[1]}" },
            { "正通过 ${it.groupValues[1]} 隧道启动 Psiphon" }),
        Rule(Regex("psiphon is ready;\\s*(\\S+) leaves through psiphon.*", RegexOption.IGNORE_CASE),
            { "سایفون آماده شد؛ ترافیک روی ${it.groupValues[1]} از طریق سایفون خارج می‌شود" },
            { "Psiphon готов; трафик на ${it.groupValues[1]} идёт через Psiphon" },
            { "Psiphon 已就绪；${it.groupValues[1]} 流量经由 Psiphon 出口" }),
        Rule(Regex("wireguard exit:\\s*(.+)", RegexOption.IGNORE_CASE),
            { "خروجی WireGuard: ${it.groupValues[1]}" },
            { "Выход WireGuard: ${it.groupValues[1]}" },
            { "WireGuard 出口：${it.groupValues[1]}" }),
        Rule(Regex("psiphon through the tunnel exit:\\s*(.+)", RegexOption.IGNORE_CASE),
            { "خروجی سایفون روی تونل: ${it.groupValues[1]}" },
            { "Выход Psiphon через туннель: ${it.groupValues[1]}" },
            { "隧道内 Psiphon 出口：${it.groupValues[1]}" }),
        Rule(Regex("Could not look up (\\S+).*using last known address (\\S+)", RegexOption.IGNORE_CASE),
            { "خطای DNS برای ${it.groupValues[1]}؛ استفاده از آخرین IP شناخته‌شده (${it.groupValues[2]})" },
            { "Не удалось разрешить DNS для ${it.groupValues[1]}; используется последний IP (${it.groupValues[2]})" },
            { "无法解析 ${it.groupValues[1]}；改用上次已知 IP（${it.groupValues[2]}）" }),
        Rule(Regex("Could not look up (\\S+):.*", RegexOption.IGNORE_CASE),
            { "خطا در یافتن آدرس DNS برای ${it.groupValues[1]} (احتمال مسدودیت DNS یا نبود اینترنت)" },
            { "Ошибка DNS-поиска для ${it.groupValues[1]}" },
            { "无法解析域名 ${it.groupValues[1]}（DNS 超时或被拦截）" }),
        Rule(Regex("trying (\\d+) server\\(s\\),\\s*(\\d+) at a time", RegexOption.IGNORE_CASE),
            { "در حال تست همزمان ${d(it.groupValues[2])} از ${d(it.groupValues[1])} سرور" },
            { "Проверка ${it.groupValues[1]} серверов (по ${it.groupValues[2]} одновременно)" },
            { "正在测试 ${it.groupValues[1]} 个服务器（每次并发 ${it.groupValues[2]} 个）" }),
        Rule(Regex("Testing all servers \\(startup\\)", RegexOption.IGNORE_CASE),
            { "شروع تست پینگ همه سرورها (راه‌اندازی اولیه)" },
            { "Проверка всех серверов (при запуске)" },
            { "正在测试所有服务器延迟（启动检测）" }),
        Rule(Regex("Connecting to (.+)", RegexOption.IGNORE_CASE),
            { "در حال اتصال به ${it.groupValues[1]}" },
            { "Подключение к ${it.groupValues[1]}" },
            { "正在连接到 ${it.groupValues[1]}" }),
        Rule(Regex("Connected in ([\\d.]+)\\s*s", RegexOption.IGNORE_CASE),
            { "اتصال با موفقیت در ${d(it.groupValues[1])} ثانیه برقرار شد" },
            { "Подключено за ${it.groupValues[1]} с" },
            { "已连接，耗时 ${it.groupValues[1]} 秒" }),
        Rule(Regex("Mirror sync started.*", RegexOption.IGNORE_CASE),
            { "شروع همگام‌سازی لیست‌های میرور (کشورها، پل‌های Tor و سرورها)..." },
            { "Запуск синхронизации зеркала (страны, мосты Tor, серверы)..." },
            { "开始同步镜像列表（国家、Tor 网桥与服务器）…" }),
        Rule(Regex("Mirror sync completed:\\s*(\\d+)/(\\d+)\\s*files.*", RegexOption.IGNORE_CASE),
            { "همگام‌سازی میرور تکمیل شد: ${d(it.groupValues[1])} از ${d(it.groupValues[2])} فایل به‌روزرسانی شد" },
            { "Синхронизация зеркала завершена: ${it.groupValues[1]}/${it.groupValues[2]} файлов" },
            { "镜像同步完成：已更新 ${it.groupValues[1]}/${it.groupValues[2]} 个文件" }),
        Rule(Regex("Mirror sync failed:\\s*(.+)", RegexOption.IGNORE_CASE),
            { "خطا در همگام‌سازی میرور: ${it.groupValues[1]}" },
            { "Ошибка синхронизации зеркала: ${it.groupValues[1]}" },
            { "镜像同步失败：${it.groupValues[1]}" }),
        Rule(Regex("Tor bridge test started.*", RegexOption.IGNORE_CASE),
            { "شروع تست پل‌های Tor..." },
            { "Запуск проверки мостов Tor..." },
            { "开始测试 Tor 网桥…" }),
        Rule(Regex("inbound connection from (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال ورودی از ${it.groupValues[1]}" },
            { "Входящее подключение от ${it.groupValues[1]}" },
            { "入站连接来自 ${it.groupValues[1]}" }),
        Rule(Regex("inbound connection to (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال ورودی به ${it.groupValues[1]}" },
            { "Входящее подключение к ${it.groupValues[1]}" },
            { "入站连接目标 ${it.groupValues[1]}" }),
        Rule(Regex("outbound connection to (\\S+)", RegexOption.IGNORE_CASE),
            { "اتصال خروجی به ${it.groupValues[1]}" },
            { "Исходящее подключение к ${it.groupValues[1]}" },
            { "出站连接至 ${it.groupValues[1]}" }),
        Rule(Regex("Real connectivity verified on attempt (\\d+)/(\\d+)\\s*\\((\\d+)\\s*ms\\)", RegexOption.IGNORE_CASE),
            { "اتصال واقعی اینترنت در تلاش ${d(it.groupValues[1])}/${d(it.groupValues[2])} تایید شد (${d(it.groupValues[3])} میلی‌ثانیه)" },
            { "Реальное подключение подтверждено с попытки ${it.groupValues[1]}/${it.groupValues[2]} (${it.groupValues[3]} мс)" },
            { "第 ${it.groupValues[1]}/${it.groupValues[2]} 次验证真实连通性成功（${it.groupValues[3]} 毫秒）" }),
        Rule(Regex("TLS handshake:\\s*context canceled", RegexOption.IGNORE_CASE),
            { "دست‌دهی TLS لغو شد (قطع موقت مسیر)" },
            { "TLS-рукопожатие отменено" },
            { "TLS 握手已取消" }),
        Rule(Regex("connection reset by peer", RegexOption.IGNORE_CASE),
            { "اتصال توسط سرور مقابل ریست شد" },
            { "Соединение сброшено удалённой стороной" },
            { "连接被对端重置" }),
        Rule(Regex("connection refused", RegexOption.IGNORE_CASE),
            { "اتصال رد شد (پورت بسته است)" },
            { "В подключении отказано" },
            { "连接被拒绝" }),
        Rule(Regex("i/o timeout|context deadline exceeded", RegexOption.IGNORE_CASE),
            { "زمان انتظار اتصال به پایان رسید (Timeout)" },
            { "Превышено время ожидания подключения" },
            { "连接超时" }),
        Rule(Regex("no such host", RegexOption.IGNORE_CASE),
            { "نام دامنه پیدا نشد (خطای DNS)" },
            { "Хост не найден (ошибка DNS)" },
            { "找不到主机（DNS 错误）" }),
        Rule(Regex("operation was canceled", RegexOption.IGNORE_CASE),
            { "عملیات اتصال لغو شد" },
            { "Операция отменена" },
            { "操作已取消" }),
        Rule(Regex("already_running", RegexOption.IGNORE_CASE),
            { "هسته از قبل در حال اجرا است" },
            { "Ядро уже запущено" },
            { "核心已在运行" }),
    )

    fun currentLang(): String {
        val l = Locale.getDefault().language.lowercase(Locale.US)
        return when {
            l == "fa" -> "fa"
            l == "ru" -> "ru"
            l.startsWith("zh") -> "zh"
            else -> "en"
        }
    }

    fun instant(line: String, lang: String = currentLang()): Pair<String, Boolean> {
        if (lang == "en" || line.isBlank()) return line to true
        val key = "$lang:$line"
        cache[key]?.let { return it to true }

        val (tag, rawBody) = splitLogTag(line)
        val cleanedBody = leadingMarkerRegex.replace(rawBody, "")
        var out = cleanedBody
        var matched = false
        for (rule in rules) {
            if (rule.regex.containsMatchIn(out)) {
                out = rule.regex.replace(out) { m ->
                    when (lang) {
                        "fa" -> rule.fa(m)
                        "ru" -> rule.ru(m)
                        "zh" -> rule.zh(m)
                        else -> m.value
                    }
                }
                matched = true
                break
            }
        }
        val finalOut = if (matched) (if (tag != null) "$tag $out" else out) else line
        if (matched) {
            if (cache.size >= MAX_CACHE) cache.clear()
            cache[key] = finalOut
        }
        return finalOut to matched
    }

    fun needsRemote(line: String, lang: String = currentLang()): Boolean {
        if (lang == "en") return false
        val (_, rawBody) = splitLogTag(line)
        val stripped = rawBody
            .replace(Regex("\\b\\d{4}[-/]\\d{2}[-/]\\d{2}\\b"), " ")
            .replace(Regex("\\b\\d{1,3}(?:\\.\\d{1,3}){3}(?::\\d+)?\\b"), " ")
            .replace(Regex("https?://\\S+", RegexOption.IGNORE_CASE), " ")
        return Regex("\\b[A-Za-z]{3,}\\b").findAll(stripped).count() >= 2
    }

    suspend fun translateRemote(line: String, lang: String = currentLang()): String = withContext(Dispatchers.IO) {
        if (lang == "en") return@withContext line
        val key = "$lang:$line"
        cache[key]?.let { return@withContext it }

        val (tag, rawBody) = splitLogTag(line)
        val bodyToTranslate = leadingMarkerRegex.replace(rawBody, "")
        val tl = if (lang == "zh") "zh-CN" else lang
        val q = URLEncoder.encode(bodyToTranslate.take(400), "UTF-8")

        val translated = tryGoogleGtx(tl, q)
            ?: tryMyMemory(tl, q)
            ?: tryLingva("https://lingva.ml/api/v1/en/$tl/$q")
            ?: tryLingva("https://lingva.lunar.icu/api/v1/en/$tl/$q")

        if (!translated.isNullOrBlank()) {
            val formatted = if (lang == "fa") PersianDigits.format(translated, true) else translated
            val finalOut = if (tag != null) "$tag $formatted" else formatted
            if (cache.size >= MAX_CACHE) cache.clear()
            cache[key] = finalOut
            finalOut
        } else {
            line
        }
    }

    private fun httpGet(url: String): String? = runCatching {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 3500
            readTimeout = 4000
            requestMethod = "GET"
            setRequestProperty("User-Agent", "OryvexVPN/1.0")
        }
        try {
            if (conn.responseCode in 200..299) conn.inputStream.bufferedReader().use { it.readText() } else null
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun tryGoogleGtx(tl: String, q: String): String? {
        val body = httpGet("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=$tl&dt=t&q=$q") ?: return null
        return runCatching {
            val arr = JSONArray(body).getJSONArray(0)
            buildString {
                for (i in 0 until arr.length()) {
                    append(arr.getJSONArray(i).optString(0, ""))
                }
            }.trim().ifEmpty { null }
        }.getOrNull()
    }

    private fun tryMyMemory(tl: String, q: String): String? {
        val body = httpGet("https://api.mymemory.translated.net/get?q=$q&langpair=en|$tl") ?: return null
        return runCatching {
            val text = JSONObject(body).optJSONObject("responseData")?.optString("translatedText", "")?.trim().orEmpty()
            if (text.isNotEmpty() && !text.contains("MYMEMORY WARNING", ignoreCase = true)) text else null
        }.getOrNull()
    }

    private fun tryLingva(url: String): String? {
        val body = httpGet(url) ?: return null
        return runCatching {
            JSONObject(body).optString("translation", "").trim().ifEmpty { null }
        }.getOrNull()
    }
}
