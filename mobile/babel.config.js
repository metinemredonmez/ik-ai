// Expo + NativeWind v4 Babel yapılandırması.
//
// - babel-preset-expo'ya `jsxImportSource: "nativewind"` verilir; böylece JSX
//   `className` desteği NativeWind v4 ile çalışır.
// - "nativewind/babel" preset olarak eklenir.
// Not: Reanimated kullanılmıyor (deste core RN Animated ile yazıldı); eklentisi
// kaldırıldı, böylece react-native-worklets/plugin aranmıyor ve bundle temiz.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
  };
};
