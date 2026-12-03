import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Confidence, Evidence } from '../../shared/types.ts';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Icon({ name, className, fill, size = 20 }: { name: string; className?: string; fill?: boolean; size?: number }) {
  return (
    <span aria-hidden className={cx('material-symbols-outlined', fill && 'icon-fill', className)} style={{ fontSize: size }}>
      {name}
    </span>
  );
}

export function Card({ children, className, tone = 'low' }: { children: ReactNode; className?: string; tone?: 'low' | 'plain' | 'outline' }) {
  return (
    <section
      className={cx(
        'rounded-xl p-6',
        tone === 'low' && 'bg-surface-low',
        tone === 'plain' && 'bg-surface',
        tone === 'outline' && 'bg-surface border border-outline-variant',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-headline-sm font-semibold tracking-tight">{children}</h2>
      {right}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: string; size?: 'sm' | 'md' };
export function Button({ variant = 'primary', icon, size = 'md', className, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        size === 'md' ? 'px-4 py-2 text-body' : 'px-3 py-1.5 text-body-sm',
        variant === 'primary' && 'bg-primary-container text-on-primary hover:bg-primary',
        variant === 'secondary' && 'border border-outline-variant bg-surface text-on-surface hover:bg-surface-low',
        variant === 'ghost' && 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface',
        variant === 'danger' && 'border border-error/40 bg-surface text-error hover:bg-error-container',
        className,
      )}
    >
      {icon && <Icon name={icon} size={18} fill={variant === 'primary'} />}
      {children}
    </button>
  );
}

export function Chip({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'teal' | 'warn' | 'error' | 'solid'; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-label font-medium',
        tone === 'neutral' && 'bg-surface-container text-on-surface-variant',
        tone === 'teal' && 'bg-secondary-container text-on-secondary-container',
        tone === 'warn' && 'bg-warn-container text-on-warn-container',
        tone === 'error' && 'bg-error-container text-on-error-container',
        tone === 'solid' && 'bg-primary-container text-on-primary',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ConfidenceChip({ c }: { c: Confidence }) {
  return <Chip tone={c === 'high' ? 'teal' : c === 'medium' ? 'warn' : 'neutral'}>{c[0].toUpperCase() + c.slice(1)} confidence</Chip>;
}

export function EvidenceTags({ evidence }: { evidence: Evidence[] }) {
  const label: Record<Evidence, string> = { audio: 'audio', transcript: 'transcript', llm: 'AI reasoning' };
  return (
    <span className="inline-flex flex-wrap gap-1">
      {evidence.map((e) => (
        <Chip key={e} tone="neutral">
          {label[e]}
        </Chip>
      ))}
    </span>
  );
}

export function DemoBadge({ show = true }: { show?: boolean }) {
  if (!show) return null;
  return (
    <Chip tone="warn" className="uppercase tracking-wide">
      <Icon name="science" size={14} /> Demo data
    </Chip>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-body-sm text-on-surface-variant" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-outline-variant border-t-primary-container" />
      {label}
    </span>
  );
}

export function ErrorBox({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg bg-error-container p-4 text-body text-on-error-container">
      <Icon name="error" size={20} />
      <div className="flex-1">{error}</div>
      {onRetry && (
        <button className="font-medium underline" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function PageHeader({ eyebrow, title, right }: { eyebrow?: ReactNode; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="flex flex-col gap-1">
        {eyebrow && <span className="text-label uppercase tracking-wider text-on-surface-variant">{eyebrow}</span>}
        <h1 className="text-headline-lg font-semibold tracking-tight">{title}</h1>
      </div>
      {right}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg bg-surface p-4">
      <div className="text-label text-on-surface-variant">{label}</div>
      <div className="mt-1 text-headline-sm font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-label text-on-surface-variant">{sub}</div>}
    </div>
  );
}

export function Empty({ icon = 'inbox', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-outline-variant p-10 text-center">
      <Icon name={icon} size={28} className="text-on-surface-variant" />
      <div className="text-title font-medium">{title}</div>
      {children && <div className="max-w-md text-body-sm text-on-surface-variant">{children}</div>}
    </div>
  );
}

export function tagLabel(tag: string) {
  return tag.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}
