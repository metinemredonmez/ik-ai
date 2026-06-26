import * as React from 'react';
import { Text as RNText } from 'react-native';

import { cn } from '../../lib/utils';

/**
 * React Native Reusables `Text` idiyomu.
 *
 * `TextClassContext` üst bileşenlerin (örn. Button) alt metnin varsayılan
 * className'ini ayarlamasını sağlar; böylece `<Button><Text>…</Text></Button>`
 * deseninde metin otomatik olarak buton varyantına uygun stillenir.
 */
const TextClassContext = React.createContext<string | undefined>(undefined);

type TextProps = React.ComponentPropsWithoutRef<typeof RNText>;

const Text = React.forwardRef<React.ElementRef<typeof RNText>, TextProps>(
  ({ className, ...props }, ref) => {
    const textClass = React.useContext(TextClassContext);
    return (
      <RNText
        ref={ref}
        className={cn('text-base text-fg', textClass, className)}
        {...props}
      />
    );
  },
);
Text.displayName = 'Text';

export { Text, TextClassContext };
