import clsx from 'clsx';
import type { ComponentProps, ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function IconButton({ className, label, children, ...rest }: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={clsx('grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg transition hover:bg-surface-2 active:scale-95', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function BackButton({ fallback = '/' }: { fallback?: string }) {
  const navigate = useNavigate();
  return (
    <IconButton
      label="Voltar"
      className="-ml-2"
      onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback))}
    >
      <ChevronLeft size={26} />
    </IconButton>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-5 pt-5 pb-2">
      <h2 className="text-[13px] font-semibold tracking-wide text-muted uppercase">{children}</h2>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton rounded-xl', className)} />;
}

export function SkeletonRows({ n = 4 }: { n?: number }) {
  return (
    <div className="space-y-2 px-4 py-2" aria-busy="true" aria-label="A carregar">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-16" />
      ))}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-10 text-center">
      {icon && <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-muted">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Chip({ active, className, children, ...rest }: ComponentProps<'button'> & { active?: boolean }) {
  return (
    <button
      className={clsx(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition active:scale-[.97]',
        active ? 'border-transparent bg-fg text-bg' : 'border-line bg-surface text-fg hover:bg-surface-2',
        className,
      )}
      aria-pressed={active}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={clsx(
        'mx-4 my-2 rounded-2xl px-4 py-3 text-sm',
        tone === 'info' && 'bg-surface-2 text-muted',
        tone === 'warn' && 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
        tone === 'error' && 'bg-red-500/10 text-red-700 dark:text-red-300',
      )}
    >
      {children}
    </div>
  );
}
