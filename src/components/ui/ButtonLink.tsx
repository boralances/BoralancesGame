import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import { buttonClass, type ButtonSize, type ButtonVariant } from './Button';

interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
}

/** Kept apart from Button: the standalone IDE has no router and must not import next/link. */
export function ButtonLink({ variant, size, icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
