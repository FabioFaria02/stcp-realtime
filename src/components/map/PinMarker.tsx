import { Flag, MapPin, CircleDot } from 'lucide-react';

export function PinMarker({ kind, label }: { kind: 'origin' | 'destination' | 'place'; label?: string }) {
  const Icon = kind === 'origin' ? CircleDot : kind === 'destination' ? Flag : MapPin;
  const bg = kind === 'origin' ? 'bg-emerald-600' : kind === 'destination' ? 'bg-accent' : 'bg-sky-600';
  return (
    <div className="flex flex-col items-center drop-shadow-md" title={label}>
      <div className={`grid h-9 w-9 place-items-center rounded-full border-[3px] border-white text-white ${bg}`}>
        <Icon size={17} strokeWidth={2.5} />
      </div>
      <div className={`-mt-1 h-3 w-1 rounded-b ${bg}`} />
    </div>
  );
}
