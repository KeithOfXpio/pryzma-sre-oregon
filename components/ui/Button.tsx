'use client';

import { forwardRef, ButtonHTMLAttributes, ReactNode } from 'react';

/* ═══════════════════════════════════════════════════════════
   Button — Pryzma SRE shared button component

   Uses CSS variable tokens from globals.css via Tailwind.
   Variants map to the semantic color system:
     primary  → actions, submissions, navigation
     success  → accept, release, confirm positive
     danger   → reject, delete, flag for review
     warning  → extend hold, attention needed
     ghost    → secondary actions, cancel
     outline  → tertiary, less emphasis

   Sizes: sm (table actions), md (default), lg (page actions)
   ═══════════════════════════════════════════════════════════ */

export type ButtonVariant = 'primary' | 'success' | 'danger' | 'warning' | 'neutral' | 'ghost' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
}

/* ── Style maps ── */

const variantStyles: Record<ButtonVariant, string> = {
  primary: [
    'bg-primary text-white',
    'hover:bg-primary-hover',
    'focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  ].join(' '),

  success: [
    'bg-success text-white',
    'hover:bg-success-hover',
    'focus-visible:ring-2 focus-visible:ring-success focus-visible:ring-offset-2',
  ].join(' '),

  danger: [
    'bg-danger text-white',
    'hover:bg-danger-hover',
    'focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2',
  ].join(' '),

  warning: [
    'bg-warning text-white',
    'hover:bg-warning-hover',
    'focus-visible:ring-2 focus-visible:ring-warning focus-visible:ring-offset-2',
  ].join(' '),

  neutral: [
    'bg-gray-200 text-gray-800 border border-gray-300',
    'hover:bg-gray-300 hover:text-gray-900',
    'focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  ].join(' '),

  ghost: [
    'bg-transparent text-[var(--text-secondary)]',
    'hover:bg-surface-muted hover:text-[var(--text-primary)]',
    'focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  ].join(' '),

  outline: [
    'bg-transparent text-primary border border-primary',
    'hover:bg-primary-surface hover:text-primary-hover',
    'focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  ].join(' '),
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1 text-xs gap-1',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-6 py-2.5 text-base gap-2',
};

/* ── Spinner ── */

function Spinner({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`animate-spin h-4 w-4 ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12" cy="12" r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

/* ── Component ── */

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      icon,
      iconPosition = 'left',
      fullWidth = false,
      disabled,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={[
          // Base styles
          'inline-flex items-center justify-center font-medium',
          'rounded-md transition-colors duration-fast',
          'outline-none',
          // Disabled
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          // Variant + size
          variantStyles[variant],
          sizeStyles[size],
          // Full width
          fullWidth ? 'w-full' : '',
          // Consumer overrides (last so they can win specificity)
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {loading && iconPosition === 'left' && <Spinner />}
        {!loading && icon && iconPosition === 'left' && icon}
        {children}
        {!loading && icon && iconPosition === 'right' && icon}
        {loading && iconPosition === 'right' && <Spinner />}
      </button>
    );
  }
);

Button.displayName = 'Button';

export default Button;
