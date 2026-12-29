<div align="center" dir="rtl">
  <img src="Assets/brand/oryvex-logo.svg" alt="اوریوکس وی‌پی‌ان" width="132" />
  <h1>اوریوکس وی‌پی‌ان (OryvexVPN)</h1>
  <p><strong>کلاینت یکپارچه و مقاوم در برابر محدودیت‌ها برای ویندوز و اندروید</strong></p>
  <p><em>ساخته‌شده توسط Muvixo</em></p>

  <p>
    <a href="https://github.com/TheMcPing/OryvexVPN/releases"><img src="https://img.shields.io/github/v/release/TheMcPing/OryvexVPN?style=for-the-badge&color=2563EB&label=Release" alt="آخرین نسخه" /></a>
    <a href="https://github.com/TheMcPing/OryvexVPN/actions/workflows/windows.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/windows.yml?style=for-the-badge&label=Windows" alt="بیلد ویندوز" /></a>
    <a href="https://github.com/TheMcPing/OryvexVPN/actions/workflows/android.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/android.yml?style=for-the-badge&label=Android" alt="بیلد اندروید" /></a>
    <a href="https://github.com/TheMcPing/OryvexVPN/actions/workflows/update-mirror.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/update-mirror.yml?style=for-the-badge&color=10B981&label=Mirror%206h%20Sync" alt="سینک ۶ ساعته Mirror" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-Proprietary-EF4444?style=for-the-badge" alt="لایسنس اختصاصی" /></a>
  </p>

  <p>
    <a href="README.md"><strong>🇬🇧 English README</strong></a> •
    <a href="https://github.com/TheMcPing/OryvexVPN/releases">دانلود نسخه‌ها</a> •
    <a href="#امکانات-کلیدی">امکانات</a> •
    <a href="#معماری-انحصاری-mirror">معماری Mirror</a> •
    <a href="#راهنمای-بیلد">راهنمای بیلد</a> •
    <a href="LICENSE">لایسنس</a>
  </p>
</div>

<div dir="rtl">

## معرفی

**اوریوکس وی‌پی‌ان (OryvexVPN)** یک مجموعه VPN مدرن و یکپارچه برای **ویندوز** و **اندروید** در قالب یک ریپازیتوری واحد است که هسته‌های قدرتمند (`sing-box`، `Xray-core`، `WARP`، `Psiphon`، `Tor`، `Lantern`، `ProtonVPN`) را با **اسکنر آی‌پی تمیز کلودفلر**، **اشتراک‌گذاری از راه دور (Remote Share)**، **۲۰ تم تیره اختصاصی** و **معماری سینک خودکار ۶ ساعته `Mirror/`** ترکیب می‌کند.

## امکانات کلیدی

| قابلیت | ویندوز (`Electron + React + TS`) | اندروید (`Kotlin + Compose`) |
| :--- | :---: | :---: |
| **پروتکل‌ها** (VLESS، VMess، Trojan، SS، Hysteria2، TUIC، Reality، xhttp) | ✅ | ✅ |
| **لیست کامل کشورهای خروجی** (۱۳ کشور پرسرعت WARP + ۲۴ کشور Psiphon) | ✅ | ✅ |
| **بارگذاری انحصاری از `Mirror/`** (`TheMcPing/OryvexVPN/main/Mirror/`) | ✅ | ✅ |
| **۲۰ تم اختصاصی OryvexVPN** با اعمال زنده روی کل رابط کاربری | ✅ | ✅ |
| **تنظیمات پیشرفته اتصال** (MTU، تایم‌اوت، TCP Fast Open، Mux، فرگمنت TLS، DNS، Kill Switch) | ✅ | ✅ |
| **اسکنر آی‌پی کلودفلر و WARP** (اندازه‌گیری پینگ، جیتر و پکت‌لاس + اعمال تک‌کلیکی) | ✅ | ✅ |
| **اشتراک‌گذاری از راه دور (Remote Share)** (شبکه محلی، هات‌اسپات، Tailscale و تانل + QR) | ✅ | ✅ |
| **عیب‌یابی هوشمند SweetAlert** (تشخیص تداخل TUN، مسدودیت DoH و هایجک DNS) | ✅ | ✅ |
| **مسیریابی برنامه‌محور (Split Tunneling)** (لیست کامل برنامه‌های نصب‌شده و در حال اجرا) | ✅ | ✅ |
| **پشتیبانی کامل ۴ زبان** (فارسی با اعداد `۰-۹` و فونت وزیرمتن، انگلیسی، روسی، چینی) | ✅ | ✅ |
| **هدر بدون فریم اختصاصی، منوی Tray تیره و نصب‌کننده جدید OryvexVPN Setup** | ✅ | — |
| **پشتیبانی از Discord RPC** | ✅ | گزینه Oryvex |

## معماری انحصاری Mirror

در OryvexVPN هیچ درخواستی به APIهای رسمی مسدودشده ارسال نمی‌شود:
1. **ورک‌فلوی خودکار ۶ ساعته (`.github/workflows/update-mirror.yml`)**: هر ۶ ساعت یک‌بار (`0 */6 * * *`) اسکریپت `Scripts/sync_mirror.py` اجرا می‌شود.
2. **مخزن متمرکز `Mirror/`**: فایل‌های `public-configs.txt`، `cloudflare-ip-ranges.json`، `sni.txt`، `warp-countries.json`، `discord-rpc.json` و `mirror-manifest.json` به‌روزرسانی و اعتبارسنجی می‌شوند.
3. **دریافت مقاوم با فالبک CDN**: هر دو نسخه ویندوز و اندروید منحصراً از `Mirror/` در ریپازیتوری `TheMcPing/OryvexVPN` (با فالبک خودکار `jsDelivr`) بارگذاری می‌کنند.

## راهنمای بیلد

### ویندوز
```bash
cd Windows
npm ci
npm run fetch-core
npm run typecheck
npm run dist
```

### اندروید
```bash
cd Android
gradle --no-daemon :app:assembleRelease
```

## لایسنس

**تمامی حقوق برای Muvixo محفوظ است (Copyright © 2026 Muvixo. All Rights Reserved).**  
هرگونه کپی‌برداری، تغییر نام (Rebrand)، فورک برای انتشار، تغییر یا بازنشر بدون اجازه کتبی از **Muvixo** اکیداً ممنوع است. جزئیات کامل در فایل [`LICENSE`](LICENSE).

</div>
