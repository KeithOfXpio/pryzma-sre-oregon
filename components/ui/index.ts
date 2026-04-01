/* ═══════════════════════════════════════════════════════════
   Pryzma SRE — Shared UI Components

   Import from here:
     import { Button, Card, StatusBadge } from '@/components/ui';

   Add new components as the Pending page (and future pages) need them.
   ═══════════════════════════════════════════════════════════ */

export { default as Button } from './Button';
export type { ButtonProps, ButtonVariant, ButtonSize } from './Button';

export { default as StatusBadge } from './StatusBadge';
export type { StatusBadgeProps, BadgeSize } from './StatusBadge';

export { default as Card } from './Card';
export type { CardProps } from './Card';

export { default as InteractionModal, ConfirmDialog } from './InteractionModal';
export type { InteractionModalProps, ConfirmDialogProps } from './InteractionModal';

export { default as Drawer } from './Drawer';
export type { DrawerProps, DrawerWidth } from './Drawer';

export { default as Pagination } from './Pagination';
export type { PaginationProps } from './Pagination';

export { default as SearchInput, matchesSearch } from './SearchInput';
export type { SearchInputProps } from './SearchInput';

export { default as AlertBanner } from './AlertBanner';
export type { AlertBannerProps, AlertVariant } from './AlertBanner';
