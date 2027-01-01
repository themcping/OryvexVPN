<div align="center">
  <img src=".github/readme/hero-fa.jpg" alt="OryvexVPN — فیلترشکن چندموتوره ضد‌سانسور" width="100%" />
</div>

<div align="center">
  <br />
  <a href="https://github.com/TheMcPing/OryvexVPN/releases"><img src=".github/readme/badge-download.png" alt="دانلود آخرین نسخه" height="56" /></a>&nbsp;&nbsp;
  <a href="#دانلود"><img src=".github/readme/badge-platforms.png" alt="پلتفرم‌ها: اندروید و ویندوز" height="56" /></a>&nbsp;&nbsp;
  <a href="LICENSE"><img src=".github/readme/badge-license.png" alt="لایسنس GPL-3.0" height="56" /></a>&nbsp;&nbsp;
  <a href="https://t.me/oryvexprojects"><img src=".github/readme/badge-telegram.png" alt="تلگرام @oryvexprojects" height="56" /></a>
  <br /><br />
  <a href="README.md">English</a> · <b>فارسی (Persian)</b>
</div>

<br />

<div align="center">
  <img src=".github/readme/line.svg" alt="" width="100%" />
</div>

<div dir="rtl">

## اوریوکس وی‌پی‌ان (OryvexVPN) چیست؟

**اوریوکس وی‌پی‌ان (OryvexVPN)** یک فیلترشکن رایگان، متن‌باز و چندموتورهٔ ضد‌سانسور برای **اندروید** و **ویندوز** است که برای پایداری در سخت‌ترین شرایط فیلترینگ طراحی شده است.

چه به دنبال **اتصال فوری و بدون نیاز به کانفیگ** از طریق شبکه‌های رایگان داخلی باشید و چه بخواهید از کانفیگ‌های شخصی **VLESS، Reality، VMess، Trojan، Hysteria2، TUIC، SOCKS** و اتصال‌های چندمرحله‌ای (Multi-Hop) استفاده کنید، OryvexVPN تمام موتورهای دور زدن سانسور را در یک برنامهٔ سریع، مدرن و امن یکجا در اختیار شما می‌گذارد.

---

## موتورهای اصلی ضد‌سانسور

<table>
  <tr>
    <td width="50%" valign="top" dir="rtl">
      <img src=".github/readme/engine-direct.jpg" alt="OryvexVPN Direct — موتور ۵ روش همزمان WARP" width="100%" />
      <br /><br />
      <b>موتور ۵ مسیرهٔ همزمان WARP</b>
      <ul>
        <li><b>H2V4 و H2V6:</b> پروتکل MASQUE روی HTTP/2 (پورت ۴۴۳) همراه با چرخش SNI و تکه‌تکه‌سازی TLS.</li>
        <li><b>QUIC H3 / H3Scout:</b> اتصال سریع HTTP/3 روی UDP با بازکنندهٔ STUN.</li>
        <li><b>XHope:</b> نگاشت ۵ پیشوند NAT64 IPv6 روی بستر مشترک H2/H3.</li>
        <li><b>WireGuard C6:</b> وایرگارد مستقیم UDP با پروفایل ضد-DPI و کش هوشمند اندپوینت برای هر اپراتور.</li>
      </ul>
    </td>
    <td width="50%" valign="top" dir="rtl">
      <img src=".github/readme/engine-tor.jpg" alt="موتور هوشمند تور" width="100%" />
      <br /><br />
      <b>موتور هوشمند ۵ لایهٔ تور (Smart Tor)</b>
      <ul>
        <li><b>مسابقهٔ چندموجی (Waves 1–5):</b> تست همزمان پل‌های WebTunnel، obfs4 و Snowflake برای اتصال سریع.</li>
        <li><b>تکه‌تکه‌سازی TLS ClientHello:</b> عبور از فیلترینگ SNI DPI روی پل‌های WebTunnel.</li>
        <li><b>امتیازدهی هوشمند بر اساس اپراتور:</b> اولویت‌دهی به پل‌های سالم و استراحت خودکار پل‌های مسدود.</li>
        <li><b>مخزن زندهٔ پل‌ها:</b> همگام‌سازی خودکار پل‌های تست‌شدهٔ WebTunnel، obfs4 و Snowflake.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" dir="rtl">
      <img src=".github/readme/engine-xray.jpg" alt="هسته Xray و sing-box" width="100%" />
      <br /><br />
      <b>هستهٔ دوگانهٔ Xray و sing-box</b>
      <ul>
        <li><b>پشتیبانی کامل از پروتکل‌ها:</b> VLESS، Reality، VMess، Trojan، Shadowsocks، Hysteria2، TUIC، SOCKS و HTTP/HTTPS.</li>
        <li><b>انتخاب هوشمند هسته:</b> اجرای خودکار کانفیگ‌ها روی sing-box یا Xray (از جمله xHTTP و Fragment).</li>
        <li><b>اشتراک‌ها و کانفیگ‌های عمومی:</b> به‌روزرسانی خودکار سابسکریپشن، پرچم فوری کشورها، تست پینگ و بررسی اتصال واقعی.</li>
        <li><b>اسکنر داخلی IP تمیز:</b> پیدا کردن بهترین آی‌پی‌های تمیز کلودفلر و اندپوینت‌های WARP درون خود برنامه.</li>
      </ul>
    </td>
    <td width="50%" valign="top" dir="rtl">
      <img src=".github/readme/engine-free.jpg" alt="مسیرهای رایگان داخلی" width="100%" />
      <br /><br />
      <b>مسیرهای رایگان داخلی بدون نیاز به کانفیگ</b>
      <ul>
        <li><b>شبکه‌های مستقل متعدد:</b> Psiphon (بیش از ۵۲ کشور)، Lantern، Proton VPN (با اکانت شخصی)، Firefox VPN، VeePN، 1VPN و VPN Gate.</li>
        <li><b>حالت حرفه‌ای چندمرحله‌ای (Multi-Hop):</b> ترکیب دو تونل پشت‌سرهم (مثلاً عبور تور یا سرور شخصی از روی WARP).</li>
        <li><b>بازیابی خودکار اتصال:</b> بررسی ۵ مرحله‌ای اتصال واقعی اینترنت و تعویض/اتصال مجدد خودکار هنگام قطعی.</li>
        <li><b>همگام‌سازی زندهٔ میرور:</b> دریافت خودکار لیست سرورها، پل‌های تور و کانفیگ‌های تازه از چندین CDN.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" dir="rtl">
      <img src=".github/readme/engine-orydrive.jpg" alt="OryDrive — تانل رمزنگاری‌شده Google Drive" width="100%" />
      <br /><br />
      <b>اوری‌درایو (OryDrive — تانل رمزنگاری‌شده Google Drive)</b>
      <ul>
        <li><b>تانل کامل TCP و UDP:</b> عبور ترافیک رمزنگاری‌شده از طریق Google Drive API با پروفایل شخصی <code>client.oryvexdt</code>.</li>
        <li><b>uTLS و Domain Fronting:</b> شبیه‌سازی اثرانگشت TLS مرورگرها (Chrome، Firefox، Safari، iOS)، SNI سفارشی و چرخش خودکار SNI.</li>
        <li><b>ضد فیلترینگ و اسکنر IP لبه:</b> اسکنر داخلی آی‌پی لبه گوگل، قطعه‌بندی TLS ClientHello و ۵ حالت مسیر هوشمند (Auto، Front، Edge، Stealth، Direct).</li>
        <li><b>پشتیبانی کامل Multi-Hop:</b> امکان ترکیب <b>WARP ← OryDrive</b>، <b>OryDrive ← WARP</b> یا عبور سرورهای شخصی از داخل OryDrive.</li>
      </ul>
    </td>
    <td width="50%" valign="top" dir="rtl">
      <img src=".github/readme/engine-nimbex.jpg" alt="Nimbex — رله بدون سرور Google Apps Script" width="100%" />
      <br /><br />
      <b>نایمبکس (Nimbex — رله بدون سرور Google Apps Script)</b>
      <ul>
        <li><b>بدون نیاز به سرور مجازی:</b> اجرا روی Google Apps Script شخصی شما (<code>Code.gs</code>) با کلید امنیتی ۲۵۶ بیتی.</li>
        <li><b>چند آدرس همزمان (Failover):</b> افزودن چند آدرس <code>/exec</code> برای پایداری و جابه‌جایی خودکار هنگام اختلال.</li>
        <li><b>تنظیمات ضد-DPI:</b> تثبیت آی‌پی لبه، تغییر SNI سفارشی، قطعه‌بندی TLS و پروکسی محلی HTTPS CA.</li>
        <li><b>پشتیبانی کامل Multi-Hop:</b> ترکیب <b>WARP ← Nimbex</b> یا <b>Nimbex ← WARP</b> در ویندوز و اندروید.</li>
      </ul>
    </td>
  </tr>
</table>

<br />

## طراحی‌شده برای اندروید و ویندوز

<div align="center">
  <img src=".github/readme/platforms-showcase.jpg" alt="امکانات اندروید و ویندوز OryvexVPN" width="100%" />
</div>

<br />

- **تونل هوشمند برنامه‌ها (Per-App / Split Tunnel):** انتخاب دقیق اینکه هر برنامه از VPN عبور کند، مستقیم وصل شود یا به VPN دیگر سپرده شود.
- **اشتراک‌گذاری VPN روی هات‌اسپات و شبکه محلی (LAN / Hotspot):** اشتراک‌گذاری سریع اتصال VPN با سایر دستگاه‌ها و اتصال آسان با کد QR.
- **۲۰ تم اختصاصی و ۴ زبان کامل:** پشتیبانی بومی و کامل از **فارسی (راست‌به‌چپ با فونت وزیرمتن)**، **انگلیسی**، **روسی** و **چینی**.
- **نمایش وضعیت در دیسکورد (Discord Rich Presence):** نمایش زندهٔ وضعیت اتصال، کشور، پروتکل و تایمر در پروفایل دیسکورد (اندروید و ویندوز) بدون افشای آدرس IP.
- **حریم خصوصی واقعی و بدون ردیابی:** بدون تبلیغات، بدون تله‌متری و ذخیره‌سازی کاملاً محلی تمام تنظیمات و توکن‌ها روی دستگاه خود شما.

<br />

## دانلود

آخرین نسخهٔ امضاشدهٔ **اندروید (APK)** و **نصاب ویندوز (x64)** را مستقیماً از صفحهٔ [**انتشارهای گیت‌هاب (GitHub Releases)**](https://github.com/TheMcPing/OryvexVPN/releases) دریافت کنید.

<br />

## سازنده و لایسنس

- **سازنده:** ساخته‌شده توسط **Muvixo**
- **کانال رسمی تلگرام:** [@oryvexprojects](https://t.me/oryvexprojects)
- **لایسنس:** منتشرشده تحت مجوز متن‌باز [**GNU General Public License v3.0 (GPL-3.0)**](LICENSE).

</div>

<br />

<div align="center">
  <a href="https://t.me/oryvexprojects">
    <img src=".github/readme/footer-muvixo.jpg" alt="OryvexVPN — ساخته‌شده توسط Muvixo • GPL-3.0" width="100%" />
  </a>
</div>
