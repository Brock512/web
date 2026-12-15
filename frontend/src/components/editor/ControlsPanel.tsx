import { useRef } from "react";
import { ImagePlus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SliderField from "@/components/editor/SliderField";
import type { Anchor, ButtonMode, PopupSettings } from "@/lib/popup/renderer";

interface Props {
  settings: PopupSettings;
  update: (patch: Partial<PopupSettings>) => void;
  onReset: () => void;
  onPfpFile: (file: File) => void;
  onPfpClear: () => void;
  pfpPreview: string | null;
  autoFit: boolean;
}

const fieldLabel = "font-sans text-xs font-semibold uppercase tracking-wider text-zinc-400";
const textInput =
  "h-11 w-full rounded-lg border border-[#2E2E3D] bg-[#0A0A0F] px-3 text-sm text-white outline-none transition-[border-color] duration-150 placeholder:text-zinc-600 focus:border-[#00F2EA]";

function Segmented<T extends string>({ id, value, options, onChange }: {
  id: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void;
}) {
  return (
    <div className="grid gap-1 rounded-lg border border-[#272732] bg-[#0A0A0F] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          data-testid={`${id}-${v}`}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-2 py-2 text-xs font-semibold transition-[background-color,color] duration-150 ${
            value === v ? "bg-[#FF004F] text-white" : "text-zinc-400 hover:bg-[#1A1A22] hover:text-white"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export default function ControlsPanel({ settings: s, update, onReset, onPfpFile, onPfpClear, pfpPreview, autoFit }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-5" data-testid="editor-controls-panel">
      <div className="space-y-2">
        <label htmlFor="username" className={fieldLabel}>Username</label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">@</span>
          <input
            id="username"
            data-testid="editor-username-input"
            value={s.username}
            maxLength={40}
            onChange={(e) => update({ username: e.target.value.replace(/^@+/, "") })}
            placeholder="username"
            className={`${textInput} pl-7`}
          />
        </div>
        {autoFit && (
          <p data-testid="editor-autofit-notice" className="text-xs text-[#FBBF24]">
            This username is wider than the 1400px frame at this scale, so the pop-up was scaled to fit without cropping.
          </p>
        )}
      </div>

      <Tabs defaultValue="pfp" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="pfp" data-testid="editor-tab-pfp">Picture</TabsTrigger>
          <TabsTrigger value="layout" data-testid="editor-tab-layout">Size & position</TabsTrigger>
          <TabsTrigger value="button" data-testid="editor-tab-button">Button</TabsTrigger>
        </TabsList>

        <TabsContent value="pfp" className="space-y-5 pt-4">
          <div className="flex items-center gap-4">
            <div className="size-16 shrink-0 overflow-hidden rounded-full border border-[#272732] bg-[#1A1A22]">
              {pfpPreview ? <img src={pfpPreview} alt="Profile" className="size-full object-cover" data-testid="editor-pfp-thumb" /> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="editor-pfp-file-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPfpFile(f);
                  e.target.value = "";
                }}
              />
              <Button type="button" variant="secondary" data-testid="editor-pfp-upload-btn" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" /> Upload picture
              </Button>
              {pfpPreview && (
                <Button type="button" variant="ghost" data-testid="editor-pfp-remove-btn" onClick={onPfpClear}>
                  <Trash2 className="size-4" /> Remove
                </Button>
              )}
            </div>
          </div>
          <SliderField id="editor-pfp-scale" label="Picture size" value={s.pfpSize} min={30} max={110} unit="px" onChange={(v) => update({ pfpSize: v })} />
          <SliderField id="editor-pfp-zoom" label="Zoom" value={s.pfpZoom} min={1} max={4} step={0.01} unit="×" onChange={(v) => update({ pfpZoom: v })} />
          <SliderField id="editor-pfp-pan-x" label="Crop left / right" value={s.pfpPanX} min={-100} max={100} unit="%" onChange={(v) => update({ pfpPanX: v })} />
          <SliderField id="editor-pfp-pan-y" label="Crop up / down" value={s.pfpPanY} min={-100} max={100} unit="%" onChange={(v) => update({ pfpPanY: v })} />
          <SliderField id="editor-pfp-offset-x" label="Picture position X" value={s.pfpOffsetX} min={-40} max={40} unit="px" onChange={(v) => update({ pfpOffsetX: v })} />
          <SliderField id="editor-pfp-offset-y" label="Picture position Y" value={s.pfpOffsetY} min={-30} max={30} unit="px" onChange={(v) => update({ pfpOffsetY: v })} />
        </TabsContent>

        <TabsContent value="layout" className="space-y-5 pt-4">
          <SliderField id="editor-popup-width" label="Pop-up width (extra)" value={s.widthAdjust} min={-25} max={400} unit="px" onChange={(v) => update({ widthAdjust: v })} />
          <SliderField id="editor-popup-height" label="Pop-up height" value={s.height} min={86} max={170} unit="px" onChange={(v) => update({ height: v })} />
          <SliderField id="editor-popup-scale" label="Overall scale" value={s.scale} min={0.4} max={2} step={0.01} unit="×" onChange={(v) => update({ scale: v })} />
          <SliderField id="editor-pos-x" label="Horizontal position" value={s.posX} min={-700} max={700} unit="px" onChange={(v) => update({ posX: v })} />
          <SliderField id="editor-pos-y" label="Vertical position" value={s.posY} min={-1000} max={160} unit="px" onChange={(v) => update({ posY: v })} />
          <div className="space-y-2">
            <span className={fieldLabel}>When the name gets longer</span>
            <Segmented<Anchor> id="editor-anchor" value={s.anchor} onChange={(v) => update({ anchor: v })}
              options={[["left", "Grow right (logo fixed)"], ["center", "Grow both sides"]]} />
          </div>
        </TabsContent>

        <TabsContent value="button" className="space-y-5 pt-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <label htmlFor="follow-text" className={fieldLabel}>Follow text</label>
              <input id="follow-text" data-testid="editor-follow-text-input" maxLength={20} value={s.followText}
                onChange={(e) => update({ followText: e.target.value })} className={textInput} />
            </div>
            <div className="space-y-2">
              <label htmlFor="following-text" className={fieldLabel}>Following text</label>
              <input id="following-text" data-testid="editor-following-text-input" maxLength={20} value={s.followingText}
                onChange={(e) => update({ followingText: e.target.value })} className={textInput} />
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
            <input type="checkbox" data-testid="editor-show-plus-toggle" checked={s.showPlus}
              onChange={(e) => update({ showPlus: e.target.checked })} className="size-4 accent-[#FF004F]" />
            Show “+” on the Follow button
          </label>
          <div className="space-y-2">
            <span className={fieldLabel}>Follow / Following appearance</span>
            <Segmented<ButtonMode> id="editor-button-mode" value={s.buttonMode} onChange={(v) => update({ buttonMode: v })}
              options={[["animate", "Animate"], ["follow", "Follow only"], ["following", "Following only"]]} />
          </div>
        </TabsContent>
      </Tabs>

      <Button type="button" variant="outline" className="w-full" data-testid="editor-reset-defaults-btn" onClick={onReset}>
        <RotateCcw className="size-4" /> Reset to reference settings
      </Button>
    </div>
  );
}
