import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { Bot, Bug, Globe2, MoreHorizontal, Orbit, type LucideIcon } from 'lucide-react';
import type { FrontTag } from '../types/loadout';

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

export type ButtonVariant = 'primary' | 'secondary' | 'poison' | 'danger' | 'ghost' | 'info';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    'bg-hd-yellow text-hd-bg font-semibold hover:bg-hd-yellow-hover border border-hd-yellow',
  secondary:
    'bg-hd-bg text-gray-200 border border-hd-border hover:border-gray-400 hover:text-white',
  poison:
    'bg-hd-hazard/15 text-hd-yellow border border-hd-hazard/70 hover:bg-hd-hazard/25 hover:border-hd-hazard font-semibold',
  danger: 'bg-hd-hazard text-white border border-hd-hazard hover:bg-hd-hazard-hover font-semibold',
  ghost: 'bg-transparent text-gray-300 border border-transparent hover:text-white hover:bg-hd-surface-2',
  info: 'bg-hd-blue text-hd-bg border border-hd-blue font-semibold hover:brightness-110',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'min-h-8 px-2.5 py-1 text-xs gap-1.5',
  md: 'min-h-9 px-3 py-1.5 text-sm gap-1.5',
  lg: 'min-h-11 px-4 py-2.5 text-sm sm:text-base gap-2',
};

const ICON_SIZE: Record<ButtonSize, string> = {
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-4.5 h-4.5',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconClassName?: string;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    iconClassName,
    block,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center rounded whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {Icon && <Icon className={`${ICON_SIZE[size]} shrink-0 ${iconClassName ?? ''}`} />}
      {children}
    </button>
  );
});

/* ------------------------------------------------------------------ */
/* IconButton — always requires an accessible label                    */
/* ------------------------------------------------------------------ */

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  tone?: 'default' | 'danger' | 'yellow';
  iconClassName?: string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, active, tone = 'default', iconClassName, className = '', type = 'button', ...rest },
  ref
) {
  const toneClass =
    tone === 'danger'
      ? 'text-gray-400 hover:text-hd-danger hover:bg-hd-danger/10'
      : active
        ? 'text-hd-yellow bg-hd-yellow/15'
        : 'text-gray-400 hover:text-gray-100 hover:bg-hd-surface-2';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded size-10 sm:size-8 shrink-0 transition-colors cursor-pointer ${toneClass} ${className}`}
      {...rest}
    >
      <Icon className={`w-4 h-4 ${iconClassName ?? ''}`} />
    </button>
  );
});

/* ------------------------------------------------------------------ */
/* Chip — selection rule:                                              */
/*   single-select segment  => solid yellow                            */
/*   multi-select tag       => outlined blue                           */
/*   hazard / poison        => solid hazard                            */
/* ------------------------------------------------------------------ */

export type ChipTone = 'single' | 'multi' | 'hazard';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  tone?: ChipTone;
  icon?: LucideIcon;
}

export function Chip({
  selected,
  tone = 'single',
  icon: Icon,
  className = '',
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  const on =
    tone === 'multi'
      ? 'bg-hd-blue/15 border-hd-blue text-hd-blue'
      : tone === 'hazard'
        ? 'bg-hd-hazard border-hd-hazard text-white font-semibold'
        : 'bg-hd-yellow border-hd-yellow text-hd-bg font-semibold';
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={`inline-flex items-center gap-1.5 min-h-8 px-2.5 py-1 rounded border text-xs whitespace-nowrap cursor-pointer transition-colors ${
        selected ? on : 'bg-hd-bg border-hd-border text-gray-300 hover:border-gray-500 hover:text-white'
      } ${className}`}
      {...rest}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented control                                                   */
/* ------------------------------------------------------------------ */

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  title?: string;
  tone?: 'default' | 'hazard';
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className = '',
  ariaLabel,
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex rounded border border-hd-border bg-hd-bg p-0.5 ${className}`}
    >
      {options.map((o) => {
        const active = o.id === value;
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.id)}
            className={`inline-flex items-center justify-center gap-1.5 min-h-8 px-2.5 py-1 rounded text-xs whitespace-nowrap cursor-pointer transition-colors ${
              active
                ? o.tone === 'hazard'
                  ? 'bg-hd-hazard text-white font-semibold'
                  : 'bg-hd-yellow text-hd-bg font-semibold'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  icon: Icon,
  actions,
  children,
  className = '',
  bodyClassName = 'space-y-3',
  tone = 'default',
}: {
  title?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  tone?: 'default' | 'accent' | 'hazard';
}) {
  const border =
    tone === 'accent' ? 'border-hd-yellow/50' : tone === 'hazard' ? 'border-hd-hazard/60' : 'border-hd-border';
  return (
    <section className={`rounded-lg border ${border} bg-hd-surface p-4 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          {title && (
            <h3 className="font-tactical font-semibold text-sm tracking-wide text-hd-yellow flex items-center gap-1.5">
              {Icon && <Icon className="w-4 h-4" />}
              {title}
            </h3>
          )}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function FieldLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`text-xs font-medium text-gray-400 shrink-0 ${className}`}>{children}</span>;
}

/* ------------------------------------------------------------------ */
/* Toggle (styled checkbox)                                            */
/* ------------------------------------------------------------------ */

export function Toggle({
  checked,
  onChange,
  children,
  title,
  className = '',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <label
      title={title}
      className={`inline-flex items-center gap-2 min-h-8 text-xs text-gray-200 cursor-pointer select-none ${className}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-hd-yellow w-4 h-4 shrink-0"
      />
      <span>{children}</span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

export function useEscape(handler: () => void, active = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ref.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

export function useBodyScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);
}

/* ------------------------------------------------------------------ */
/* Dropdown menu                                                       */
/* ------------------------------------------------------------------ */

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}

export function Menu({
  items,
  label,
  trigger,
  align = 'right',
  direction = 'down',
}: {
  items: MenuItem[];
  label: string;
  trigger?: (props: { open: boolean; toggle: () => void }) => ReactNode;
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEscape(() => setOpen(false), open);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  const toggle = () => setOpen((v) => !v);
  const visible = items.filter((i) => !i.hidden);

  return (
    <div ref={rootRef} className="relative inline-flex">
      {trigger ? (
        trigger({ open, toggle })
      ) : (
        <IconButton icon={MoreHorizontal} label={label} onClick={toggle} active={open} aria-expanded={open} />
      )}
      {open && (
        <div
          role="menu"
          className={`absolute z-40 min-w-48 rounded-lg border border-hd-border-strong bg-hd-surface shadow-2xl py-1 animate-reveal ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${direction === 'down' ? 'top-full mt-1' : 'bottom-full mb-1'}`}
        >
          {visible.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 min-h-10 sm:min-h-9 text-left text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  item.danger
                    ? 'text-hd-danger hover:bg-hd-danger/10'
                    : 'text-gray-200 hover:bg-hd-surface-2 hover:text-white'
                }`}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" />}
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Front icon                                                          */
/* ------------------------------------------------------------------ */

export const FRONT_ICONS: Record<FrontTag, LucideIcon> = {
  any: Globe2,
  terminids: Bug,
  automatons: Bot,
  illuminate: Orbit,
};

export function FrontIcon({ front, className = 'w-3.5 h-3.5' }: { front: FrontTag; className?: string }) {
  const Icon = FRONT_ICONS[front];
  return <Icon className={className} />;
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon: Icon,
  children,
  actions,
  className = '',
}: {
  icon?: LucideIcon;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-dashed border-hd-border-strong bg-hd-bg/50 p-6 text-center space-y-3 ${className}`}
    >
      {Icon && <Icon className="w-7 h-7 mx-auto text-gray-500" />}
      <div className="text-sm text-gray-300 leading-relaxed">{children}</div>
      {actions && <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}
