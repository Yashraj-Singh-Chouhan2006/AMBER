export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const BASE_BUTTON_CLASSES =
  'group inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold tracking-[-0.005em] transition-[translate,scale,transform,background-color,border-color,color,box-shadow,filter] duration-300 ease-out-expo focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun active:scale-[0.97] active:duration-100 disabled:pointer-events-none disabled:opacity-50';

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'btn-sheen btn-solar hover:-translate-y-0.5 active:translate-y-0',
  secondary: 'btn-outline hover:-translate-y-0.5 active:translate-y-0',
  ghost: 'btn-quiet',
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-10 px-4 text-[13px]',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-sm sm:h-14 sm:px-7 sm:text-[15px]',
};

export function buttonStyles({
  variant = 'primary',
  size = 'md',
  className = '',
}: ButtonStyleOptions = {}): string {
  return `${BASE_BUTTON_CLASSES} ${BUTTON_VARIANT_CLASSES[variant]} ${BUTTON_SIZE_CLASSES[size]} ${className}`;
}
