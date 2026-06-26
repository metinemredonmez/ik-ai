/**
 * NativeWind v4 üçüncü-taraf bileşen interop kaydı.
 *
 * NativeWind v4, React Native ÇEKİRDEK bileşenlerinde (View, Text, Pressable,
 * ScrollView, FlatList, Modal, KeyboardAvoidingView, Animated.View, …)
 * `className` desteğini hazır sunar. Ancak `react-native-safe-area-context`
 * gibi ÜÇÜNCÜ-TARAF bileşenlerde `className` varsayılan olarak `style`'a
 * eşlenmez; bu yüzden `cssInterop` ile elle kaydedilmesi gerekir.
 *
 * Bu modül App.tsx içinde global.css'ten hemen sonra import edilir; tüm
 * ekranlardan ÖNCE çalışarak SafeAreaView'da `className`'i etkinleştirir.
 *
 * Bkz. nativewind/nativewind#951.
 */
import { cssInterop } from 'nativewind';
import { SafeAreaView } from 'react-native-safe-area-context';

cssInterop(SafeAreaView, { className: 'style' });
