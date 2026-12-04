import { Clock, MoonStar, Sunrise, Sunset } from 'lucide-react';
import { VI } from '../i18n/vi';
import { useSkyPreset, type SkyTimePreset } from '../store/skyPresetStore';

const SKY_PRESET_OPTIONS: Array<{
  id: SkyTimePreset;
  label: string;
  Icon: typeof Sunset;
}> = [
  { id: 'sunset', label: VI.worldMap.skyPresets.sunset, Icon: Sunset },
  { id: 'dawn', label: VI.worldMap.skyPresets.dawn, Icon: Sunrise },
  { id: 'twilight-night', label: VI.worldMap.skyPresets['twilight-night'], Icon: MoonStar },
  { id: 'auto', label: VI.worldMap.skyPresets.auto, Icon: Clock },
];

export function SkyPresetSwitcher() {
  const [skyPreset, setSkyPreset] = useSkyPreset();

  return (
    <div
      role="group"
      aria-label={VI.worldMap.skyPresetAria}
      className="inline-flex flex-nowrap items-center whitespace-nowrap rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 p-0.5 shadow-sm backdrop-blur-md"
    >
      {SKY_PRESET_OPTIONS.map(({ id, label, Icon }) => {
        const active = skyPreset === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setSkyPreset(id)}
            aria-pressed={active}
            title={label}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
              active
                ? 'bg-[#426B62] text-white shadow-xs'
                : 'text-[#516B64] hover:text-[#233834]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
