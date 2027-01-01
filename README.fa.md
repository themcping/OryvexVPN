<div align="center" dir="rtl">

<picture>
  <img src=".github/readme/hero-fa.svg" alt="OryvexVPN — فیلترشکن کراس‌پلتفرم ضد‌سانسور" width="100%" />
</picture>

<br />

[![انتشار](https://img.shields.io/github/v/release/TheMcPing/OryvexVPN?style=for-the-badge&color=2563EB)](https://github.com/TheMcPing/OryvexVPN/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/ci.yml?style=for-the-badge&label=CI)](https://github.com/TheMcPing/OryvexVPN/actions/workflows/ci.yml)
[![همگام‌سازی میرور](https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/update-mirror.yml?style=for-the-badge&label=Mirror%20Sync)](https://github.com/TheMcPing/OryvexVPN/actions/workflows/update-mirror.yml)

[English](README.md) · **فارسی**

</div>

<p align="center">
  <img src=".github/readme/line.svg" alt="" width="100%" />
</p>

<div dir="rtl">

## معرفی

**OryvexVPN** یک فیلترشکن کراس‌پلتفرم و آماده انتشار با **هم‌ترازی کامل (`1:1 Parity`)** بین **اندروید (`Kotlin + Jetpack Compose`)** و **ویندوز دسکتاپ (`Electron + React` همراه با نصاب اختصاصی بومی Go)** است که از هسته‌های مشترک شبکه به زبان Go (`Core/`) بهره می‌برد.

این مخزن از قانون **سورس ۱۰۰٪ خالص** پیروی می‌کند: هیچ فایل باینری یا باندل آماده‌ای داخل Git ذخیره نشده است و تمام هسته‌های اجرایی (`sing-box`، `xray`، `tor`، `oryvex-direct`، `oryvex-pt`، `oryvex-free`، `wintun.dll`) به‌صورت خودکار در **GitHub Actions** کامپایل و در خروجی نهایی APK/AAB و نصاب ویندوز بسته‌بندی می‌شوند.

---

## موتورهای اصلی شبکه

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-direct.svg" alt="OryvexVPN Direct" width="100%" />
      <br /><br />
      <strong>موتور ۵-لایه هم‌زمان OryvexVPN Direct:</strong>
      <ul>
        <li><strong>H2V4:</strong> پروتکل MASQUE HTTP/2 روی IPv4 (پورت ۴۴۳) با چرخش SNI و تکه‌تکه‌سازی TLS.</li>
        <li><strong>H2V6:</strong> پروتکل MASQUE HTTP/2 روی IPv6 (حذف خودکار روی شبکه‌های فاقد IPv6).</li>
        <li><strong>H3 / H3Scout:</strong> پروتکل MASQUE روی UDP/QUIC با بازکننده STUN.</li>
        <li><strong>XHope:</strong> نگاشت ۵-پیشوندی NAT64 روی IPv6 با حامل مشترک H2/H3.</li>
        <li><strong>WireGuard C6:</strong> وایرگارد مستقیم UDP با پروفایل ضد-DPI <code>stun-c0</code> و <strong>کش هوشمند اندپوینت‌ها</strong> به‌ازای هر اپراتور (حذف کامل قفل شدن روی اسکن ۷٬۱۱۲ کاندیدا).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-tor.svg" alt="موتور هوشمند تور" width="100%" />
      <br /><br />
      <strong>موتور هوشمند ۵-لایه تور (Smart Tor):</strong>
      <ul>
        <li><strong>مسابقه چندموجی (موج ۱ تا ۵):</strong> اجرای موازی ۸ تا ۱۶ پل WebTunnel + ۳ تا ۴ پل obfs4 + ۲ پل Snowflake.</li>
        <li><strong>تکه‌تکه‌سازی TLS ClientHello:</strong> پروکسی محلی SOCKS5 (<code>oryvex-pt</code> / <code>TorFragmentProxy</code>) برای عبور از DPI روی WebTunnel.</li>
        <li><strong>امتیازدهی و کول‌داون اختصاصی هر شبکه:</strong> ارتقای پل‌های سریع به موج ۱ و انتقال پل‌های ناموفق به کول‌داون ۳۰ دقیقه‌ای پس از ۲ خطای متوالی.</li>
        <li><strong>پایپ‌لاین خودکار پل‌ها:</strong> همگام‌سازی خودکار پل‌های تست‌شده WebTunnel، obfs4 و Snowflake با AMP Cache هر ۶ ساعت در <code>Mirror/tor-bridges.{json,txt}</code>.</li>
        <li><strong>تشخیص دقیق کشور خروجی:</strong> فیلتر کردن کد <code>T1</code> کلودفلر برای نمایش کشور واقعی خروجی و نمایش «شبکه تور» با آیکون وکتور تور در حالت ناشناس.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-xray.svg" alt="sing-box و Xray" width="100%" />
      <br /><br />
      <strong>پشتیبانی کامل از پروتکل‌ها و اشتراک‌ها:</strong>
      <ul>
        <li>پروتکل‌های VLESS، VMess، Trojan، Shadowsocks، Hysteria2، TUIC و WireGuard.</li>
        <li>تونل‌زنی برنامه‌محور (Per-App) در اندروید و ویندوز (با درایور Windows Packet Filter).</li>
        <li>دور زدن ترافیک ایران، روسیه و چین، پشتیبانی FakeIP و تست اتصال واقعی (Real Check).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-free.svg" alt="مسیرهای رایگان و چندمرحله‌ای" width="100%" />
      <br /><br />
      <strong>مسیرهای رایگان و اتصال چندمرحله‌ای (Multi-Hop):</strong>
      <ul>
        <li>شامل Free WARP، Psiphon، Lantern، Proton VPN، VeePN، 1VPN، VPN Gate، Firefox VPN و Tor.</li>
        <li>انتخاب خودکار بهترین مسیر برای هر اپراتور و امکان زنجیره‌سازی (مانند WARP → Psiphon یا WARP → VeePN).</li>
        <li>پشتیبانی کامل ۴ زبانه (<strong>انگلیسی</strong>، <strong>فارسی</strong>، <strong>روسی</strong> و <strong>چینی</strong>) با نمایش صحیح ارقام متناسب با زبان برنامه.</li>
      </ul>
    </td>
  </tr>
</table>

---

## ساختار مخزن

</div>

```text
OryvexVPN/
├── Android/                  # نسخه بومی اندروید (Kotlin + Jetpack Compose + Material 3)
├── Windows/                  # نسخه دسکتاپ ویندوز (Electron + React + Vite + Tailwind)
│   ├── native/setup/         # نصاب اختصاصی بومی Go + WebView2 (OryvexVPN Setup)
│   ├── native/perapp/        # مسیریاب برنامه‌محور ویندوز (Go)
│   └── build/installer.nsh   # اسکریپت NSIS نصب، ارتقا و مدیریت درایور
├── Core/                     # هسته‌های مشترک شبکه به زبان Go
│   ├── oryvex-direct/        # موتور ۵-لایه OryvexVPN Direct و نگاشت NAT64
│   ├── oryvex-pt/            # پروکسی SOCKS5 تکه‌تکه‌سازی TLS و Pluggable Transport
│   ├── free/                 # کلاینت مسیرهای VeePN، 1VPN، VPN Gate و تست پل‌های تور
│   ├── hello/                # رله مخفی‌سازی TLS ClientHello
│   └── lantern/              # هسته Lantern
├── Mirror/                   # لیست‌های به‌روز (tor-bridges.json/txt، sni.txt، warp.txt و...)
├── Scripts/                  # پایپ‌لاین همگام‌سازی میرور و تست‌های واحد (Python)
├── Assets/                   # آیکون‌های برند، فایل ico چندسایزی، ۲۶۴ پرچم SVG و فونت وزیرمتن
└── .github/workflows/        # ورک‌فلوهای CI، همگام‌سازی میرور و انتشار خودکار
```

<div dir="rtl">

## مجوز

این پروژه تحت مجوز [LICENSE](LICENSE) منتشر شده است.

</div>
