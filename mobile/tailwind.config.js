/** @type {import('tailwindcss').Config} */
// İK-AI tasarım belirteçleri (design tokens).
//
// Bu palet web (shadcn/ui) ve mobil (NativeWind + React Native Reusables)
// tarafında PAYLAŞILIR — marka renkleri tek kaynaktan beslenir. Renkler hem
// hex hem de NativeWind `className` üzerinden (`bg-brand`, `text-fg`, …)
// kullanılabilir.
module.exports = {
  // app + src altındaki tüm RN dosyalarını tara.
  content: [
    './App.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Marka (Tinder esintili sıcak kırmızı → turuncu degrade için ikili).
        brand: {
          DEFAULT: '#ff4d67',
          soft: '#ff8a8d',
        },
        brand2: '#ff7a45',

        // Kaydırma geri bildirimi.
        like: '#2ecc71',
        nope: '#ff5470',

        // Koyu arka plan paleti.
        bg: {
          DEFAULT: '#0b0f19', // ana zemin
          elevated: '#141a28', // yükseltilmiş yüzey (tab bar, composer, header)
        },
        card: {
          DEFAULT: '#1b2335',
          border: '#28324a',
        },

        // Metin tonları.
        fg: {
          DEFAULT: '#f5f7fb',
          muted: '#9aa6bf',
          faint: '#6b7793',
        },

        // Yardımcı tonlar (soft = arka plan rozetleri için).
        'like-soft': '#244235',
        'nope-soft': '#3a2330',
        amber: {
          DEFAULT: '#ffb020',
          soft: '#3a301a',
        },
        chip: {
          bg: '#222c42',
          border: '#33405e',
        },
      },
      borderRadius: {
        // theme.ts radius karşılıkları.
        sm: '8px',
        md: '14px',
        lg: '22px',
        xl: '28px',
      },
    },
  },
  plugins: [],
};
