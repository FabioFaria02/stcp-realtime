/** Ícone de "tempo real" (ondas de sinal animadas). */
export function LiveIcon({ size = 12, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" className={`live-wave ${className}`} aria-label="Tempo real" role="img">
      <path d="M3 9a6 6 0 0 1 6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6 9a3 3 0 0 1 3-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
