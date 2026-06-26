import * as React from 'react';
import { TextInput } from 'react-native';

import { cn } from '../../lib/utils';

/**
 * React Native Reusables `Input` — TextInput sarmalayıcı.
 * Koyu temalı varsayılan: card zemini + ince kenarlık. Placeholder rengi
 * NativeWind ile değil (RN TextInput sınırı) doğrudan prop ile verilir;
 * `placeholderTextColor` çağrı yerinden override edilebilir.
 */
type InputProps = React.ComponentPropsWithoutRef<typeof TextInput>;

// fg-faint (#6b7793) — tailwind tokeni ile eşleşir.
const PLACEHOLDER_COLOR = '#6b7793';

const Input = React.forwardRef<React.ElementRef<typeof TextInput>, InputProps>(
  ({ className, placeholderTextColor, ...props }, ref) => {
    return (
      <TextInput
        ref={ref}
        placeholderTextColor={placeholderTextColor ?? PLACEHOLDER_COLOR}
        className={cn(
          'rounded-md border border-card-border bg-card px-4 py-3 text-base text-fg',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export { Input };
export type { InputProps };
