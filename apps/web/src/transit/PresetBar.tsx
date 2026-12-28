import type { TransitPreset } from "@home/shared";

export function PresetBar({
  presets,
  activeId,
  onActivate,
}: {
  presets: TransitPreset[];
  activeId: string;
  onActivate: (id: string) => void;
}) {
  return (
    <div className="preset-bar">
      {presets.map((preset) => (
        <button
          key={preset.id}
          className={preset.id === activeId ? "chip active" : "chip"}
          onClick={() => onActivate(preset.id)}
        >
          {preset.name}
        </button>
      ))}
    </div>
  );
}
