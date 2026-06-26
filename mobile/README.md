# İK-AI — Mobil Uygulama (Expo / React Native)

"İş için Tinder" platformunun mobil istemcisi. Aday iş kartlarını kaydırır,
karşılıklı beğeni olunca eşleşir ve sohbet eder. Arayüz Türkçedir, koyu temalı.

FastAPI backend ile konuşur (`../backend`).

## Stil sistemi

Arayüz **NativeWind v4** (React Native için Tailwind CSS) + **React Native
Reusables** ("React Native için shadcn/ui" deseni) ile yazıldı. Eski elle
yazılmış `StyleSheet`/`theme.ts` katmanı kaldırıldı; tüm ekranlar artık
`className=` ve `src/components/ui/` altındaki yeniden kullanılabilir
ilkelleri (text, button, card, badge, input) kullanır.

**Tasarım belirteçleri (design tokens)** tek bir yerde — `tailwind.config.js`
`theme.extend.colors` — tanımlıdır ve web (shadcn) ile mobil arasında PAYLAŞILIR.
Marka renkleri: `brand` `#ff4d67`, `brand2` `#ff7a45`, `like` `#2ecc71`,
`nope` `#ff5470` ve koyu arka plan paleti (`bg`, `bg-elevated`, `card`,
`card-border`, `fg`/`fg-muted`/`fg-faint`).

## Hızlı başlangıç

```bash
cd mobile
npm install
npx expo start
```

> İlk `npm install` artık şu bağımlılıkları da çeker: `nativewind@^4.1`,
> `tailwindcss@^3.4` (devDependency), `react-native-css-interop`,
> `react-native-reanimated@~3.10` (SDK 51 ile uyumlu) ve `class-variance-authority`,
> `clsx`, `tailwind-merge` (ui ilkellerinin `cn` yardımcısı için).

Çıkan QR kodu **Expo Go** uygulamasıyla telefonda okutun veya `i` (iOS
Simulator) / `a` (Android emülatör) tuşlayın.

## API adresini ayarlama (ÖNEMLİ)

Mobil uygulama varsayılan olarak `http://localhost:8137` adresine bağlanır.
Bu adres yalnızca **iOS Simulator** için çalışır.

`src/config.ts` içindeki `API_BASE_URL` değerini ortamınıza göre değiştirin:

| Ortam | Yazılacak adres |
| --- | --- |
| iOS Simulator | `http://localhost:8137` |
| Android emülatör | `http://10.0.2.2:8137` |
| **Gerçek telefon (Expo Go)** | `http://<MAKİNE-LAN-IP>:8137` örn. `http://192.168.1.34:8137` |

Telefon `localhost`'a erişemez; bilgisayarınızın yerel ağ IP'sini kullanın.
Telefon ve bilgisayar aynı Wi-Fi ağında olmalıdır.

macOS'ta LAN IP'nizi bulmak için:

```bash
ipconfig getifaddr en0     # Wi-Fi
# veya
ipconfig getifaddr en1
```

## Backend'i çalıştırma

Proje kökünden (`..`):

```bash
PORT=8137 ./run.sh
```

> Not: `run.sh` varsayılan portu **8000**'dir. Bu uygulamanın varsayılanı
> **8137** olduğu için backend'i yukarıdaki gibi `PORT=8137` ile başlatın —
> ya da `src/config.ts` içindeki portu `8000` yapın. İki tarafın portu aynı olmalı.

Backend'in `/api/...` uçlarına erişilebildiğini hızlıca doğrulayın:

```bash
curl "http://localhost:8137/api/feed?role=candidate&actor_id=1"
```

## Demo girişleri

Giriş ekranındaki hızlı butonlar bu bilgileri otomatik doldurur:

| Rol | E-posta | Şifre |
| --- | --- | --- |
| Aday (Emre) | `emre@demo.com` | `demo1234` |
| İşveren (Trendyol) | `recruiter@trendyol.com` | `demo1234` |

Ayrıca **"Demo modu (girişsiz)"** butonu kimlik doğrulamayı atlar ve
`actor_id=1` (aday Emre) ile doğrudan akışa girer.

### Auth hakkında not

Görev sözleşmesi bir `POST /api/auth/login` ucu ve Bearer token tanımlar; ancak
mevcut backend kimlik doğrulaması yapmaz ve tüm uçları `actor_id` ile sürer
(bkz. `../backend/main.py`). İstemci iki durumu da destekler:

1. `POST /api/auth/login` varsa onu kullanır ve dönen token'ı
   `Authorization: Bearer <token>` olarak gönderir.
2. Uç yoksa (404), demo bilgilerinden **istemci tarafı** bir oturum üretir.

Her iki durumda da oturum (`token` + `user` + `actorId`) hem bellekte hem
`@react-native-async-storage/async-storage` ile kalıcı saklanır; sonraki
açılışlarda otomatik giriş yapılır. feed/swipe/matches çağrıları backend'in
beklediği `actor_id`'yi gönderir.

> İşveren tarafında backend "aktör" olarak bir **ilan (job.id)** bekler;
> Trendyol demosu `job.id = 1` (Senior Backend Developer) adına kaydırır.

## Ekranlar

1. **Giriş** — e-posta/şifre, hızlı demo butonları, girişsiz demo modu.
2. **Keşfet (Swipe)** — iş kartı destesi (el yapımı PanResponder + Animated):
   sağa kaydır = beğen, sola = geç. Buton ile de kaydırılır. Karşılıklı beğenide
   "Eşleştiniz! 🎉" modalı çıkar.
3. **Eşleşmeler** — eşleşme listesi (logo, ilan başlığı, uyum %); satıra
   dokununca **Sohbet** ekranı açılır, mesajları yükler ve mesaj gönderir.

## Klasör yapısı

```
mobile/
├── App.tsx                  # Navigation: Login → Tabs(Swipe, Matches) → Chat
│                            #   (global.css + NativeWind interop burada import edilir)
├── app.json                 # Expo yapılandırması
├── package.json
├── tsconfig.json
├── babel.config.js          # babel-preset-expo (jsxImportSource: nativewind) + nativewind/babel
├── metro.config.js          # withNativeWind(config, { input: "./global.css" })
├── tailwind.config.js       # PAYLAŞILAN tasarım belirteçleri (marka renkleri) + content globları
├── global.css               # @tailwind base/components/utilities
├── nativewind-env.d.ts      # NativeWind className tip referansı
└── src/
    ├── config.ts            # API_BASE_URL, demo actor
    ├── types.ts             # Backend sözleşmesinin TS tipleri
    ├── auth.ts              # Oturum saklama + demo eşlemesi
    ├── api.ts               # Tipli API istemcisi
    ├── navigation.ts        # Rota tipleri
    ├── lib/
    │   ├── utils.ts         # cn() — clsx + tailwind-merge
    │   └── nativewind-interop.ts  # SafeAreaView için cssInterop kaydı
    ├── components/
    │   ├── JobCardView.tsx  # İlan kartı görünümü (Card + Badge ile)
    │   ├── SwipeDeck.tsx    # PanResponder + Animated deste (className ile stillenmiş)
    │   └── ui/              # React Native Reusables ilkelleri
    │       ├── text.tsx     #   TextClassContext'li Text
    │       ├── button.tsx   #   Pressable + cva varyantları
    │       ├── card.tsx     #   View tabanlı Card ailesi
    │       ├── badge.tsx    #   cva varyantlı rozet/çip
    │       └── input.tsx    #   TextInput sarmalayıcı
    └── screens/
        ├── LoginScreen.tsx
        ├── SwipeScreen.tsx
        ├── MatchesScreen.tsx
        └── ChatScreen.tsx
```

## Sürüm varsayımları

- Expo SDK **~51**, React Native **0.74.5**, React **18.2.0**
- React Navigation **v6** (native-stack + bottom-tabs)
- TypeScript **~5.3**, `strict` açık
- **NativeWind `^4.1`** + **`tailwindcss` `^3.4`** (devDependency) — SDK 51 uyumlu.
- **`react-native-reanimated` `~3.10`** — SDK 51 ile gelen sürüm. Babel
  eklentisi (`react-native-reanimated/plugin`) `babel.config.js`'te **en son**
  sırada durur (Reanimated şartı). NativeWind'in çekirdek `className` desteği
  Reanimated gerektirmez; bağımlılık RN Reusables ekosistemiyle uyum için
  eklenmiştir.
- Swipe için ek native bağımlılık YOK — kart destesi hâlâ saf `PanResponder` +
  RN `Animated` kullanır; yalnızca görsel stil `className`'e taşındı.

> `react-native-safe-area-context`'in `SafeAreaView`'ı NativeWind v4'te
> `className`'i otomatik desteklemediği için `src/lib/nativewind-interop.ts`
> içinde `cssInterop(SafeAreaView, { className: "style" })` ile kaydedilir;
> bu modül `App.tsx`'te `global.css`'ten hemen sonra import edilir.
