interface Props {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}

/** Range slider + exact numeric input, kept in sync. */
export default function SliderField({ id, label, value, min, max, step = 1, unit, onChange }: Props) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="space-y-2" data-testid={`${id}-field`}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-number`} className="font-sans text-xs font-semibold uppercase tracking-wider text-zinc-400">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={`${id}-number`}
            data-testid={`${id}-number`}
            type="number"
            inputMode="decimal"
            value={Number.isInteger(step) ? value : Number(value.toFixed(2))}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) onChange(clamp(v));
            }}
            className="h-8 w-20 rounded-md border border-[#2E2E3D] bg-[#0A0A0F] px-2 text-right font-mono text-xs text-zinc-200 outline-none transition-colors focus:border-[#00F2EA]"
          />
          {unit && <span className="w-5 font-mono text-[11px] text-zinc-500">{unit}</span>}
        </div>
      </div>
      <input
        id={id}
        data-testid={`${id}-slider`}
        type="range"
        className="studio-range w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(clamp(parseFloat(e.target.value)))}
      />
    </div>
  );
}
