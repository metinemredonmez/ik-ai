import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * className birleştirici (React Native Reusables / shadcn idiyomu).
 * clsx ile koşullu sınıfları birleştirir, tailwind-merge ile çakışan
 * Tailwind sınıflarını sadeleştirir.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
