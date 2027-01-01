import type { Lang } from './i18n'
import { toLocalizedDigits } from './i18n'

type PatternRule = [RegExp, Record<Exclude<Lang, 'en'>, string | ((...args: string[]) => string)>]

const RULES: PatternRule[] = [
  [/^Disconnected$/i, {
    fa: 'اتصال قطع شد',
    ru: 'Отключено',
    zh: '已断开连接',
  }],
  [/^Free WARP:\s*looking for a way through \((.+)\)$/i, {
    fa: (_, m) => `وارپ رایگان: جستجوی مسیر اتصال (${m})`,
    ru: (_, m) => `Free WARP: поиск рабочего пути (${m})`,
    zh: (_, m) => `免费 WARP：正在寻找可用连接方式（${m}）`,
  }],
  [/^Free WARP:\s*trying endpoint (\S+)\s*\((.+)\)$/i, {
    fa: (_, ep, m) => `وارپ رایگان: تست اندپوینت ${ep} (${m})`,
    ru: (_, ep, m) => `Free WARP: проверка эндпоинта ${ep} (${m})`,
    zh: (_, ep, m) => `免费 WARP：正在测试端点 ${ep}（${m}）`,
  }],
  [/^Free WARP:\s*exit in (\S+) at full speed\..*/i, {
    fa: (_, cc) => `وارپ رایگان: خروج از ${cc} با حداکثر سرعت (دست‌دهی اولیه از طریق سایفون و سپس روی خط شما)`,
    ru: (_, cc) => `Free WARP: выход через ${cc} на полной скорости (рукопожатие через Psiphon, затем напрямую)`,
    zh: (_, cc) => `免费 WARP：全速从 ${cc} 出口（握手经 Psiphon，随后切换为直连）`,
  }],
  [/^Free WARP connected with (.+)$/i, {
    fa: (_, rest) => `وارپ رایگان متصل شد با ${rest}`,
    ru: (_, rest) => `Free WARP подключён через ${rest}`,
    zh: (_, rest) => `免费 WARP 已连接：${rest}`,
  }],
  [/^Free WARP:\s*connecting Psiphon through WARP$/i, {
    fa: 'وارپ رایگان: در حال اتصال سایفون از طریق تونل WARP',
    ru: 'Free WARP: подключение Psiphon через WARP',
    zh: '免费 WARP：正在通过 WARP 连接 Psiphon',
  }],
  [/^Free WARP:\s*Psiphon connected,\s*exit (\S+)\s*\((.+)\)$/i, {
    fa: (_, cc, info) => `وارپ رایگان: سایفون متصل شد، خروجی ${cc} (${info})`,
    ru: (_, cc, info) => `Free WARP: Psiphon подключён, выход ${cc} (${info})`,
    zh: (_, cc, info) => `免费 WARP：Psiphon 已连接，出口 ${cc}（${info}）`,
  }],
  [/^Free WARP:\s*Cloudflare registers this exit address in Iran\..*/i, {
    fa: 'وارپ رایگان: کلودفلر این IP خروجی را در ایران ثبت کرده است (فیلترینگ عبور می‌کند اما سایت‌های تحریمی ممکن است خطا دهند؛ کشور دیگری انتخاب کنید)',
    ru: 'Free WARP: Cloudflare регистрирует этот выходной IP в Иране (выберите другую страну для зарубежного выхода)',
    zh: '免费 WARP：Cloudflare 将此出口 IP 标记为伊朗（如需海外出口请选择其他国家）',
  }],
  [/loaded existing (masque|warp) identity from .+/i, {
    fa: (_, k) => `هویت ذخیره‌شده ${k.toUpperCase()} با موفقیت بارگذاری شد`,
    ru: (_, k) => `Загружен сохранённый профиль ${k.toUpperCase()}`,
    zh: (_, k) => `已加载本地保存的 ${k.toUpperCase()} 身份配置`,
  }],
  [/identity ready:\s*device=(\S+)\s+ipv4=(\S+)\s+ipv6=(\S+)/i, {
    fa: (_, _d, v4) => `هویت WARP آماده است (IPv4 داخلی: ${v4})`,
    ru: (_, _d, v4) => `Профиль WARP готов (внутренний IPv4: ${v4})`,
    zh: (_, _d, v4) => `WARP 身份就绪（内网 IPv4：${v4}）`,
  }],
  [/performance profile:\s*(\w+)\s*\(cpus=(\d+)\s+mem=(\d+)MB\).*/i, {
    fa: (_, prof, cpu, mem) => `پروفایل عملکرد سیستم: ${prof} (${toLocalizedDigits(cpu)} هسته · ${toLocalizedDigits(mem)} مگابایت رم)`,
    ru: (_, prof, cpu, mem) => `Профиль производительности: ${prof} (CPU: ${cpu}, ОЗУ: ${mem} МБ)`,
    zh: (_, prof, cpu, mem) => `性能配置：${prof}（${cpu} 核 · ${mem}MB 内存）`,
  }],
  [/ECH off; the server name goes out in cleartext/i, {
    fa: 'ECH غیرفعال است؛ نام سرور (SNI) به‌صورت عادی ارسال می‌شود',
    ru: 'ECH отключён; имя сервера (SNI) передаётся открыто',
    zh: 'ECH 已关闭；服务器名称（SNI）以明文发送',
  }],
  [/using forced peer (\S+)\s*\(probe skipped\)/i, {
    fa: (_, ep) => `استفاده مستقیم از اندپوینت ${ep} (بدون پروب اولیه)`,
    ru: (_, ep) => `Используется заданный узел ${ep} (проверка пропущена)`,
    zh: (_, ep) => `直接使用指定节点 ${ep}（跳过探测）`,
  }],
  [/using cloudflare edge (\S+)/i, {
    fa: (_, ep) => `اتصال به لبه کلودفلر ${ep}`,
    ru: (_, ep) => `Подключение к узлу Cloudflare ${ep}`,
    zh: (_, ep) => `正在连接 Cloudflare 边缘节点 ${ep}`,
  }],
  [/obfuscation profile:\s*(\S+)/i, {
    fa: (_, p) => `پروفایل مخفی‌سازی ترافیک: ${p}`,
    ru: (_, p) => `Профиль обфускации: ${p}`,
    zh: (_, p) => `混淆配置：${p}`,
  }],
  [/aethernoize primary profile:\s*(\S+)/i, {
    fa: (_, p) => `پروفایل ضد‌فیلتر AetherNoize: ${p}`,
    ru: (_, p) => `Основной профиль AetherNoize: ${p}`,
    zh: (_, p) => `AetherNoize 主配置：${p}`,
  }],
  [/\[masque\] MASQUE transport:\s*(.+)/i, {
    fa: (_, rest) => `انتقال MASQUE: ${rest}`,
    ru: (_, rest) => `Транспорт MASQUE: ${rest}`,
    zh: (_, rest) => `MASQUE 传输：${rest}`,
  }],
  [/\[h2\] connecting tcp to (\S+)/i, {
    fa: (_, ep) => `برقراری اتصال TCP (HTTP/2) به ${ep}`,
    ru: (_, ep) => `TCP-подключение (HTTP/2) к ${ep}`,
    zh: (_, ep) => `正在建立 TCP（HTTP/2）连接到 ${ep}`,
  }],
  [/\[h2\] fragmenting client hello:\s*(.+)/i, {
    fa: (_, rest) => `تکه‌تکه‌سازی بسته ClientHello (Fragment): ${rest}`,
    ru: (_, rest) => `Фрагментация ClientHello: ${rest}`,
    zh: (_, rest) => `分片 ClientHello：${rest}`,
  }],
  [/tls verification:\s*disabled.*/i, {
    fa: 'بررسی گواهی TLS: غیرفعال (حالت سریع بدون پینینگ)',
    ru: 'Проверка TLS-сертификата: отключена',
    zh: 'TLS 证书验证：已禁用',
  }],
  [/dialling out through the socks5 proxy at (\S+)/i, {
    fa: (_, ep) => `عبور اتصال از طریق پروکسی محلی SOCKS5 در ${ep}`,
    ru: (_, ep) => `Подключение через локальный SOCKS5-прокси ${ep}`,
    zh: (_, ep) => `正通过本地 SOCKS5 代理 ${ep} 拨号`,
  }],
  [/hunting for a working MASQUE gateway.*/i, {
    fa: 'در حال جستجوی درگاه سالم MASQUE (تست کامل تونل و انتقال دیتا)...',
    ru: 'Поиск рабочего шлюза MASQUE (глубокая проверка)...',
    zh: '正在搜索可用 MASQUE 网关（深度连通性验证）…',
  }],
  [/hunting for a working WireGuard endpoint.*/i, {
    fa: 'در حال جستجوی اندپوینت سالم WireGuard (تست دست‌دهی و انتقال دیتا)...',
    ru: 'Поиск рабочего эндпоинта WireGuard (рукопожатие + проверка трафика)...',
    zh: '正在搜索可用 WireGuard 端点（握手与数据面验证）…',
  }],
  [/(?:wireguard )?scan mode=(\w+).*?candidates=(\d+).*/i, {
    fa: (_, m, n) => `شروع اسکن WARP (حالت ${m} · ${toLocalizedDigits(n)} کاندیدا)`,
    ru: (_, m, n) => `Запуск сканирования WARP (режим ${m} · ${n} кандидатов)`,
    zh: (_, m, n) => `开始扫描 WARP（模式 ${m} · ${n} 个候选）`,
  }],
  [/wg candidate ok\s+(?:endpoint=)?(\S+:\d+)(?:.*?rtt=([\d.]+)(ms|s))?/i, {
    fa: (_, ep, rtt, u) => `اندپوینت سالم WARP پیدا شد: ${ep}${rtt ? ` (پینگ ${toLocalizedDigits(rtt)} ${u === 's' ? 'ثانیه' : 'میلی‌ثانیه'})` : ''}`,
    ru: (_, ep, rtt, u) => `Найден рабочий эндпоинт WARP: ${ep}${rtt ? ` (${rtt} ${u === 's' ? 'с' : 'мс'})` : ''}`,
    zh: (_, ep, rtt, u) => `发现可用 WARP 端点：${ep}${rtt ? `（延迟 ${rtt}${u === 's' ? '秒' : '毫秒'}）` : ''}`,
  }],
  [/selected WireGuard endpoint (\S+) using aethernoize profile '([^']+)'/i, {
    fa: (_, ep, p) => `اندپوینت WireGuard انتخاب شد: ${ep} (پروفایل ${p})`,
    ru: (_, ep, p) => `Выбран эндпоинт WireGuard ${ep} (профиль ${p})`,
    zh: (_, ep, p) => `已选择 WireGuard 端点 ${ep}（配置 ${p}）`,
  }],
  [/validating WireGuard tunnel with (\S+).*/i, {
    fa: (_, ep) => `در حال تایید صحت تونل WireGuard با ${ep}...`,
    ru: (_, ep) => `Проверка туннеля WireGuard с ${ep}...`,
    zh: (_, ep) => `正在验证 WireGuard 隧道 ${ep}…`,
  }],
  [/wireguard tunnel validated.*; serving socks5/i, {
    fa: 'تونل WireGuard تایید شد (انتقال دیتا موفق)؛ راه‌اندازی SOCKS5 محلی',
    ru: 'Туннель WireGuard подтверждён; запуск локального SOCKS5',
    zh: 'WireGuard 隧道验证通过；已启动本地 SOCKS5',
  }],
  [/socks5 server listening on (\S+)/i, {
    fa: (_, ep) => `پروکسی محلی SOCKS5 آماده شد روی ${ep}`,
    ru: (_, ep) => `Локальный SOCKS5-сервер слушает на ${ep}`,
    zh: (_, ep) => `本地 SOCKS5 服务已监听 ${ep}`,
  }],
  [/WireGuard tunnel ended:\s*(.+)/i, {
    fa: (_, r) => `تونل WireGuard قطع شد (${r})؛ در حال اتصال مجدد`,
    ru: (_, r) => `Туннель WireGuard завершён (${r}); переподключение`,
    zh: (_, r) => `WireGuard 隧道已断开（${r}）；正在重连`,
  }],
  [/retrying last known-good WireGuard endpoint (\S+).*/i, {
    fa: (_, ep) => `تلاش مجدد روی آخرین اندپوینت سالم WireGuard: ${ep}`,
    ru: (_, ep) => `Повторная попытка через последний рабочий эндпоинт ${ep}`,
    zh: (_, ep) => `正在重试上次可用的 WireGuard 端点 ${ep}`,
  }],
  [/last known-good endpoint (\S+) no longer responds.*/i, {
    fa: (_, ep) => `اندپوینت قبلی ${ep} دیگر پاسخ نمی‌دهد؛ شروع اسکن مجدد`,
    ru: (_, ep) => `Прежний эндпоинт ${ep} не отвечает; повторное сканирование`,
    zh: (_, ep) => `上次可用端点 ${ep} 无响应；重新扫描`,
  }],
  [/scan deadline reached with no gateway/i, {
    fa: 'مهلت اسکن تمام شد و درگاه سالمی پیدا نشد',
    ru: 'Время сканирования истекло, рабочий шлюз не найден',
    zh: '扫描超时，未找到可用网关',
  }],
  [/no usable MASQUE gateway found:.*/i, {
    fa: 'درگاه قابل‌استفاده MASQUE پیدا نشد؛ اسکن مجدد به‌زودی انجام می‌شود',
    ru: 'Подходящий шлюз MASQUE не найден; скоро повторный поиск',
    zh: '未找到可用的 MASQUE 网关；稍后重新扫描',
  }],
  [/psiphon is waiting for the tunnel on (\S+)/i, {
    fa: (_, ep) => `سایفون در انتظار آماده شدن تونل روی ${ep}`,
    ru: (_, ep) => `Psiphon ожидает туннель на ${ep}`,
    zh: (_, ep) => `Psiphon 正在等待 ${ep} 上的隧道就绪`,
  }],
  [/starting psiphon through the tunnel at (\S+)/i, {
    fa: (_, ep) => `راه‌اندازی سایفون از طریق تونل روی ${ep}`,
    ru: (_, ep) => `Запуск Psiphon через туннель на ${ep}`,
    zh: (_, ep) => `正通过 ${ep} 隧道启动 Psiphon`,
  }],
  [/psiphon is ready;\s*(\S+) leaves through psiphon.*/i, {
    fa: (_, ep) => `سایفون آماده شد؛ ترافیک روی ${ep} از طریق سایفون خارج می‌شود`,
    ru: (_, ep) => `Psiphon готов; трафик на ${ep} идёт через Psiphon`,
    zh: (_, ep) => `Psiphon 已就绪；${ep} 流量经由 Psiphon 出口`,
  }],
  [/wireguard exit:\s*(.+)/i, {
    fa: (_, rest) => `خروجی WireGuard: ${rest}`,
    ru: (_, rest) => `Выход WireGuard: ${rest}`,
    zh: (_, rest) => `WireGuard 出口：${rest}`,
  }],
  [/psiphon through the tunnel exit:\s*(.+)/i, {
    fa: (_, rest) => `خروجی سایفون روی تونل: ${rest}`,
    ru: (_, rest) => `Выход Psiphon через туннель: ${rest}`,
    zh: (_, rest) => `隧道内 Psiphon 出口：${rest}`,
  }],
  [/Could not look up (\S+).*using last known address (\S+)/i, {
    fa: (_, host, ip) => `خطای DNS برای ${host}؛ استفاده از آخرین IP شناخته‌شده (${ip})`,
    ru: (_, host, ip) => `Не удалось разрешить DNS для ${host}; используется последний IP (${ip})`,
    zh: (_, host, ip) => `无法解析 ${host}；改用上次已知 IP（${ip}）`,
  }],
  [/Could not look up (\S+):.*/i, {
    fa: (_, host) => `خطا در یافتن آدرس DNS برای ${host} (احتمال مسدودیت DNS یا نبود اینترنت)`,
    ru: (_, host) => `Ошибка DNS-поиска для ${host}`,
    zh: (_, host) => `无法解析域名 ${host}（DNS 超时或被拦截）`,
  }],
  [/trying (\d+) server\(s\),\s*(\d+) at a time/i, {
    fa: (_, total, batch) => `در حال تست همزمان ${toLocalizedDigits(batch)} از ${toLocalizedDigits(total)} سرور`,
    ru: (_, total, batch) => `Проверка ${total} серверов (по ${batch} одновременно)`,
    zh: (_, total, batch) => `正在测试 ${total} 个服务器（每次并发 ${batch} 个）`,
  }],
  [/Testing all servers \(startup\)/i, {
    fa: 'شروع تست پینگ همه سرورها (راه‌اندازی اولیه)',
    ru: 'Проверка всех серверов (при запуске)',
    zh: '正在测试所有服务器延迟（启动检测）',
  }],
  [/Update check failed:\s*(.+)/i, {
    fa: (_, r) => `بررسی بروزرسانی ناموفق بود: ${r}`,
    ru: (_, r) => `Проверка обновлений не удалась: ${r}`,
    zh: (_, r) => `检查更新失败：${r}`,
  }],
  [/Real connectivity check \(attempt (\d+)\/(\d+)\)…?/i, {
    fa: (_, a, b) => `بررسی اتصال واقعی اینترنت (تلاش ${toLocalizedDigits(a)}/${toLocalizedDigits(b)})...`,
    ru: (_, a, b) => `Проверка реального подключения (попытка ${a}/${b})…`,
    zh: (_, a, b) => `正在验证真实连通性（第 ${a}/${b} 次）…`,
  }],
  [/Real connectivity verified on attempt (\d+)\/(\d+)\s*\((\d+)\s*ms\)/i, {
    fa: (_, a, b, ms) => `اتصال واقعی اینترنت در تلاش ${toLocalizedDigits(a)}/${toLocalizedDigits(b)} تایید شد (${toLocalizedDigits(ms)} میلی‌ثانیه)`,
    ru: (_, a, b, ms) => `Реальное подключение подтверждено с попытки ${a}/${b} (${ms} мс)`,
    zh: (_, a, b, ms) => `第 ${a}/${b} 次尝试验证真实连通性成功（${ms} 毫秒）`,
  }],
  [/Connected in ([\d.]+) s\s*\((.+)\)/i, {
    fa: (_, s, rest) => `متصل شد در ${toLocalizedDigits(s)} ثانیه (${rest})`,
    ru: (_, s, rest) => `Подключено за ${s} с (${rest})`,
    zh: (_, s, rest) => `已连接，用时 ${s} 秒（${rest}）`,
  }],
  [/^VPN exit:\s*(.+)$/i, {
    fa: (_, rest) => `آی‌پی و کشور خروجی VPN: ${rest}`,
    ru: (_, rest) => `Выходной адрес VPN: ${rest}`,
    zh: (_, rest) => `VPN 出口：${rest}`,
  }],
  [/^Starting sing-box:\s*(.+)$/i, {
    fa: (_, rest) => `راه‌اندازی هسته sing-box: ${rest}`,
    ru: (_, rest) => `Запуск ядра sing-box: ${rest}`,
    zh: (_, rest) => `正在启动 sing-box 核心：${rest}`,
  }],
  [/sing-box started \(([\d.]+)s\)/i, {
    fa: (_, s) => `هسته sing-box آماده شد (${toLocalizedDigits(s)} ثانیه)`,
    ru: (_, s) => `Ядро sing-box запущено (${s} с)`,
    zh: (_, s) => `sing-box 已启动（${s} 秒）`,
  }],
  [/Using Xray core for (\d+) other server\(s\)/i, {
    fa: (_, n) => `استفاده از هسته Xray برای ${toLocalizedDigits(n)} سرور دیگر`,
    ru: (_, n) => `Использование ядра Xray для ещё ${n} серверов`,
    zh: (_, n) => `使用 Xray 核心处理另外 ${n} 个服务器`,
  }],
  [/(\d+) more server\(s\) ready; switching to them needs no reconnect/i, {
    fa: (_, n) => `${toLocalizedDigits(n)} سرور دیگر آماده است؛ جابه‌جایی بین آن‌ها بدون قطع اتصال انجام می‌شود`,
    ru: (_, n) => `Готово ещё ${n} серверов; переключение без переподключения`,
    zh: (_, n) => `另外 ${n} 个服务器已就绪；切换无需重连`,
  }],
  [/Tor:\s*connecting (.+)/i, {
    fa: (_, rest) => `تور: در حال اتصال (${rest})`,
    ru: (_, rest) => `Tor: подключение (${rest})`,
    zh: (_, rest) => `Tor：正在连接（${rest}）`,
  }],
  [/Bootstrapped (\d+)% \(([^)]+)\):\s*(.+)/i, {
    fa: (_, p, _k, s) => `راه‌اندازی تور ${toLocalizedDigits(p)}٪ — ${s}`,
    ru: (_, p, _k, s) => `Загрузка Tor ${p}% — ${s}`,
    zh: (_, p, _k, s) => `Tor 引导进度 ${p}% — ${s}`,
  }],
  [/inbound connection from (\S+)/i, {
    fa: (_, a) => `اتصال ورودی از ${a}`,
    ru: (_, a) => `Входящее подключение от ${a}`,
    zh: (_, a) => `入站连接来自 ${a}`,
  }],
  [/inbound connection to (\S+)/i, {
    fa: (_, a) => `اتصال ورودی به ${a}`,
    ru: (_, a) => `Входящее подключение к ${a}`,
    zh: (_, a) => `入站连接目标 ${a}`,
  }],
  [/outbound connection to (\S+)/i, {
    fa: (_, a) => `اتصال خروجی به ${a}`,
    ru: (_, a) => `Исходящее подключение к ${a}`,
    zh: (_, a) => `出站连接至 ${a}`,
  }],
  [/found process path:\s*(.+)/i, {
    fa: (_, p) => `مسیر برنامه شناسایی شد: ${p}`,
    ru: (_, p) => `Найден путь процесса: ${p}`,
    zh: (_, p) => `检测到进程路径：${p}`,
  }],
  [/TLS handshake:\s*context canceled/i, {
    fa: 'دست‌دهی TLS لغو شد (قطع موقت مسیر)',
    ru: 'TLS-рукопожатие отменено',
    zh: 'TLS 握手已取消',
  }],
  [/Access is denied\.?\s*\(os error 5\)/i, {
    fa: 'خطای دسترسی فایل در ویندوز (os error 5)',
    ru: 'Отказано в доступе (os error 5)',
    zh: '拒绝访问（os error 5）',
  }],
  [/connection reset by peer/i, {
    fa: 'اتصال توسط سرور مقابل ریست شد',
    ru: 'Соединение сброшено удалённой стороной',
    zh: '连接被对端重置',
  }],
  [/connection refused/i, {
    fa: 'اتصال رد شد (پورت بسته است)',
    ru: 'В подключении отказано',
    zh: '连接被拒绝',
  }],
  [/i\/o timeout|context deadline exceeded/i, {
    fa: 'زمان انتظار اتصال به پایان رسید (Timeout)',
    ru: 'Превышено время ожидания подключения',
    zh: '连接超时',
  }],
  [/no such host/i, {
    fa: 'نام دامنه پیدا نشد (خطای DNS)',
    ru: 'Хост не найден (ошибка DNS)',
    zh: '找不到主机（DNS 错误）',
  }],
  [/operation was canceled/i, {
    fa: 'عملیات اتصال لغو شد',
    ru: 'Операция отменена',
    zh: '操作已取消',
  }],
  [/Connecting was cancelled/i, {
    fa: 'فرآیند اتصال لغو شد',
    ru: 'Подключение отменено',
    zh: '连接已取消',
  }],
  [/core started \(local API port (\d+)\)/i, {
    fa: (_, p) => `هسته اجرا شد (پورت محلی API: ${toLocalizedDigits(p)})`,
    ru: (_, p) => `Ядро запущено (локальный порт API: ${p})`,
    zh: (_, p) => `核心已启动（本地 API 端口 ${p}）`,
  }],
  [/the core stopped \(exit code (\d+)\)/i, {
    fa: (_, c) => `هسته متوقف شد (کد خروج ${toLocalizedDigits(c)})`,
    ru: (_, c) => `Ядро остановлено (код выхода ${c})`,
    zh: (_, c) => `核心已停止（退出码 ${c}）`,
  }],
  [/^Connecting to (.+)$/i, {
    fa: (_, x) => `در حال اتصال به ${x}`,
    ru: (_, x) => `Подключение к ${x}`,
    zh: (_, x) => `正在连接到 ${x}`,
  }],
  [/^Connected to (.+)$/i, {
    fa: (_, x) => `متصل شد به ${x}`,
    ru: (_, x) => `Подключено к ${x}`,
    zh: (_, x) => `已连接到 ${x}`,
  }],
  [/^Starting the VPN adapter$/i, {
    fa: 'در حال راه‌اندازی آداپتور شبکه VPN',
    ru: 'Запуск сетевого адаптера VPN',
    zh: '正在启动 VPN 虚拟网卡',
  }],
  [/^Starting the VPN$/i, {
    fa: 'در حال راه‌اندازی VPN',
    ru: 'Запуск VPN',
    zh: '正在启动 VPN',
  }],
  [/^Checking your network$/i, {
    fa: 'در حال بررسی وضعیت شبکه شما',
    ru: 'Проверка вашей сети',
    zh: '正在检测您的网络',
  }],
  [/^Mirror sync:\s*(.+)$/i, {
    fa: (_, r) => `همگام‌سازی میرور: ${r}`,
    ru: (_, r) => `Синхронизация зеркала: ${r}`,
    zh: (_, r) => `镜像同步：${r}`,
  }],
  [/^Import:\s*(.+)$/i, {
    fa: (_, r) => `افزودن کانفیگ: ${r}`,
    ru: (_, r) => `Импорт: ${r}`,
    zh: (_, r) => `导入配置：${r}`,
  }],
  [/^WARP scan:\s*(.+)$/i, {
    fa: (_, r) => `اسکن WARP: ${r}`,
    ru: (_, r) => `Сканирование WARP: ${r}`,
    zh: (_, r) => `WARP 扫描：${r}`,
  }],
  [/^Tor bridge test:\s*(.+)$/i, {
    fa: (_, r) => `تست بریج‌های Tor: ${r}`,
    ru: (_, r) => `Тест мостов Tor: ${r}`,
    zh: (_, r) => `Tor 网桥测试：${r}`,
  }],
]

const cache = new Map<string, string>()
const inflight = new Map<string, Promise<string>>()
const MAX_CACHE = 1200
let activeRequests = 0
const queue: Array<() => void> = []

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeRequests++
      task()
        .then(resolve, reject)
        .finally(() => {
          activeRequests--
          const next = queue.shift()
          if (next) next()
        })
    }
    if (activeRequests < 2) run()
    else queue.push(run)
  })
}

function apiLangCode(lang: Lang): string {
  if (lang === 'zh') return 'zh-CN'
  return lang
}

/** Splits an optional leading `[tag]` (and `[+]/[*]/[-]`) prefix so translation & UI badges stay clean. */
export function splitLogTag(line: string): { tag?: string; body: string } {
  const m = /^(\[[^\]]+\])\s*(?:\[[+*-]\]\s*)?(.*)$/.exec(line)
  if (!m) return { body: line }
  return { tag: m[1].slice(1, -1), body: m[2] }
}

/** Instant offline rule-based translation. Returns { text, matched }. */
export function translateLogInstant(line: string, lang: Lang): { text: string; matched: boolean } {
  if (lang === 'en' || !line.trim()) return { text: line, matched: true }
  const cacheKey = `${lang}:${line}`
  const cached = cache.get(cacheKey)
  if (cached) return { text: cached, matched: true }

  const { tag, body } = splitLogTag(line)
  let out = body
  let matched = false
  for (const [re, map] of RULES) {
    if (re.test(out)) {
      const repl = map[lang]
      out = typeof repl === 'function' ? out.replace(re, repl) : out.replace(re, repl)
      matched = true
    }
  }
  const finalOut = tag ? `[${tag}] ${out}` : out
  if (matched) {
    if (cache.size >= MAX_CACHE) {
      const first = cache.keys().next().value
      if (first) cache.delete(first)
    }
    cache.set(cacheKey, finalOut)
  }
  return { text: finalOut, matched }
}

/** Returns true if a log line still has untranslated English prose worth sending to a free translate API. */
export function needsRemoteTranslation(line: string, lang: Lang): boolean {
  if (lang === 'en') return false
  const { body } = splitLogTag(line)
  const stripped = body
    .replace(/\b\d{4}[-/]\d{2}[-/]\d{2}\b/g, ' ')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, ' ')
    .replace(/[a-f0-9]{8}-[a-f0-9-]{27}/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
  const words = stripped.match(/\b[A-Za-z]{3,}\b/g)
  return Boolean(words && words.length >= 2)
}

async function fetchWithTimeout(url: string, ms = 4500): Promise<Response> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { signal: ctrl.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

/** Multi-API free translation fallback: Google GTX -> MyMemory -> Lingva (ml) -> Lingva (lunar). */
export async function translateLogRemote(line: string, lang: Lang): Promise<string> {
  if (lang === 'en') return line
  const cacheKey = `${lang}:${line}`
  const existing = cache.get(cacheKey)
  if (existing) return existing
  const pending = inflight.get(cacheKey)
  if (pending) return pending

  const { tag, body } = splitLogTag(line)
  const tl = apiLangCode(lang)
  const q = encodeURIComponent(body.slice(0, 420))

  const promise = enqueue(async () => {
    const providers: Array<() => Promise<string | null>> = [
      async () => {
        const res = await fetchWithTimeout(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${tl}&dt=t&q=${q}`)
        if (!res.ok) return null
        const data = (await res.json()) as unknown
        if (!Array.isArray(data) || !Array.isArray(data[0])) return null
        const joined = (data[0] as Array<[string]>).map((p) => p?.[0] ?? '').join('').trim()
        return joined || null
      },
      async () => {
        const res = await fetchWithTimeout(`https://api.mymemory.translated.net/get?q=${q}&langpair=en|${tl}`)
        if (!res.ok) return null
        const data = (await res.json()) as { responseData?: { translatedText?: string } }
        const text = data?.responseData?.translatedText?.trim()
        return text && !/MYMEMORY WARNING/i.test(text) ? text : null
      },
      async () => {
        const res = await fetchWithTimeout(`https://lingva.ml/api/v1/en/${tl}/${q}`)
        if (!res.ok) return null
        const data = (await res.json()) as { translation?: string }
        return data?.translation?.trim() || null
      },
      async () => {
        const res = await fetchWithTimeout(`https://lingva.lunar.icu/api/v1/en/${tl}/${q}`)
        if (!res.ok) return null
        const data = (await res.json()) as { translation?: string }
        return data?.translation?.trim() || null
      },
    ]

    for (const provider of providers) {
      try {
        const translated = await provider()
        if (translated) {
          const localized = lang === 'fa' ? toLocalizedDigits(translated) : translated
          const finalOut = tag ? `[${tag}] ${localized}` : localized
          if (cache.size >= MAX_CACHE) {
            const first = cache.keys().next().value
            if (first) cache.delete(first)
          }
          cache.set(cacheKey, finalOut)
          return finalOut
        }
      } catch {
        // try next free provider
      }
    }
    return line
  }).finally(() => {
    inflight.delete(cacheKey)
  })

  inflight.set(cacheKey, promise)
  return promise
}
