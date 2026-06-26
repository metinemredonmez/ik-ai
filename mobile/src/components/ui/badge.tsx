import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { View } from 'react-native';

import { cn } from '../../lib/utils';
import { TextClassContext } from './text';

/**
 * React Native Reusables `Badge` — küçük durum/etiket rozetleri.
 * Pill biçimli; metin tonu varyantla `TextClassContext` üzerinden aktarılır.
 * Bu uygulamada uyum %'si, "şirket seni beğendi" rozeti ve yetenek çipleri
 * için kullanılır.
 */
const badgeVariants = cva(
  'flex-row items-center self-start rounded-[999px] px-3 py-1.5',
  {
    variants: {
      variant: {
        default: 'bg-brand',
        // Yeşil "uyum %" rozeti.
        score: 'bg-like-soft',
        // Kehribar "⚡ Bu şirket seni beğendi" rozeti.
        liked: 'border border-amber bg-amber-soft',
        // Zorunlu yetenek çipi (marka kenarlıklı).
        must: 'border border-brand bg-chip-bg',
        // Tercih edilen yetenek çipi (nötr kenarlıklı).
        nice: 'border border-chip-border bg-chip-bg',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const badgeTextVariants = cva('text-sm font-bold', {
  variants: {
    variant: {
      default: 'text-white',
      score: 'text-like',
      liked: 'text-amber',
      must: 'text-fg font-semibold',
      nice: 'text-fg font-semibold',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type BadgeProps = React.ComponentPropsWithoutRef<typeof View> &
  VariantProps<typeof badgeVariants>;

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <TextClassContext.Provider value={badgeTextVariants({ variant })}>
      <View className={cn(badgeVariants({ variant }), className)} {...props} />
    </TextClassContext.Provider>
  );
}

export { Badge, badgeTextVariants, badgeVariants };
export type { BadgeProps };
