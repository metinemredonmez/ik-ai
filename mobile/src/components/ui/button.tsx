import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { Pressable } from 'react-native';

import { cn } from '../../lib/utils';
import { TextClassContext } from './text';

/**
 * React Native Reusables `Button` — Pressable tabanlı, cva ile varyantlı.
 * Metin stili `TextClassContext` üzerinden çocuk <Text>'e aktarılır.
 */
const buttonVariants = cva(
  'flex-row items-center justify-center rounded-[999px]',
  {
    variants: {
      variant: {
        default: 'bg-brand active:opacity-90',
        outline: 'border border-card-border bg-card active:opacity-80',
        ghost: 'bg-transparent active:opacity-70',
        like: 'border-2 border-like bg-card active:opacity-80',
        nope: 'border-2 border-nope bg-card active:opacity-80',
      },
      size: {
        default: 'px-6 py-4',
        sm: 'px-4 py-2',
        lg: 'px-8 py-4',
        icon: 'h-[68px] w-[68px] rounded-[999px]',
        send: 'h-[46px] w-[46px] rounded-[999px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

const buttonTextVariants = cva('text-base font-extrabold', {
  variants: {
    variant: {
      default: 'text-white',
      outline: 'text-fg',
      ghost: 'text-fg-muted',
      like: 'text-like',
      nope: 'text-nope',
    },
    size: {
      default: '',
      sm: 'text-sm',
      lg: 'text-base',
      icon: '',
      send: '',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

type ButtonProps = React.ComponentPropsWithoutRef<typeof Pressable> &
  VariantProps<typeof buttonVariants>;

const Button = React.forwardRef<React.ElementRef<typeof Pressable>, ButtonProps>(
  ({ className, variant, size, disabled, ...props }, ref) => {
    return (
      <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
        <Pressable
          ref={ref}
          role="button"
          disabled={disabled}
          className={cn(
            buttonVariants({ variant, size }),
            disabled && 'opacity-50',
            className,
          )}
          {...props}
        />
      </TextClassContext.Provider>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
