// Expo + NativeWind v4 Metro yapılandırması.
// global.css girişini NativeWind'e bağlar (Tailwind derlemesi burada koşar).
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
