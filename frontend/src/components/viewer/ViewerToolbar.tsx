import { RotateCcw, ZoomIn, Hand, Crosshair, Camera } from 'lucide-react';
import { useBioLensStore } from '../../store';
import type { ViewerSettings } from '../../types';

const REPRESENTATIONS: { key: ViewerSettings['representation']; label: string }[] = [
  { key: 'cartoon', label: 'Cartoon' },
  { key: 'surface', label: 'Surface' },
  { key: 'stick', label: 'Stick' },
  { key: 'sphere', label: 'Sphere' },
  { key: 'wire', label: 'Wire' },
];

const COLOR_SCHEMES: { key: ViewerSettings['colorScheme']; label: string }[] = [
  { key: 'byChain', label: 'By Chain' },
  { key: 'byResidue', label: 'By Residue' },
  { key: 'byBfactor', label: 'B-Factor' },
  { key: 'byPlddt', label: 'pLDDT' },
  { key: 'electrostatic', label: 'Electrostatic' },
];

interface Props {
  activeTool: 'rotate' | 'zoom' | 'pan';
  onToolChange: (t: 'rotate' | 'zoom' | 'pan') => void;
  onReset: () => void;
  onScreenshot: () => void;
}

export default function ViewerToolbar({ activeTool, onToolChange, onReset, onScreenshot }: Props) {
  const { viewerSettings, updateViewerSettings } = useBioLensStore();

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-surface border-b border-border shrink-0 flex-wrap">
      {/* Representation toggle */}
      <div className="flex items-center gap-0.5 bg-card rounded-lg p-0.5">
        {REPRESENTATIONS.map((r) => (
          <button
            key={r.key}
            onClick={() => updateViewerSettings({ representation: r.key })}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
              viewerSettings.representation === r.key
                ? 'bg-violet-600 text-white shadow-glow-violet'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="w-px h-5 bg-border" />

      {/* Color scheme */}
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-text-muted">Color</span>
        <select
          value={viewerSettings.colorScheme}
          onChange={(e) => updateViewerSettings({ colorScheme: e.target.value as ViewerSettings['colorScheme'] })}
          className="bg-card border border-border rounded-lg text-xs text-text-primary px-2 py-1 outline-none cursor-pointer hover:border-violet-600/50 transition-colors"
        >
          {COLOR_SCHEMES.map((c) => (
            <option key={c.key} value={c.key}>{c.label}</option>
          ))}
        </select>
      </div>

      {/* Divider */}
      <div className="w-px h-5 bg-border" />

      {/* Navigation tools */}
      <div className="flex items-center gap-0.5 bg-card rounded-lg p-0.5">
        {([
          { key: 'rotate', icon: <RotateCcw size={13} />, label: 'Rotate' },
          { key: 'zoom',   icon: <ZoomIn size={13} />,    label: 'Zoom' },
          { key: 'pan',    icon: <Hand size={13} />,      label: 'Pan' },
        ] as const).map((t) => (
          <button
            key={t.key}
            title={t.label}
            onClick={() => onToolChange(t.key)}
            className={`p-1.5 rounded-md transition-all ${
              activeTool === t.key
                ? 'bg-violet-600/30 text-violet-300'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {t.icon}
          </button>
        ))}
      </div>

      {/* Reset */}
      <button
        onClick={onReset}
        title="Reset Camera"
        className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-muted transition-colors"
      >
        <Crosshair size={13} />
      </button>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Toggle switches */}
      <div className="flex items-center gap-3">
        <Toggle
          label="H₂O"
          value={viewerSettings.showWater}
          onChange={(v) => updateViewerSettings({ showWater: v })}
        />
        <Toggle
          label="Ligands"
          value={viewerSettings.showLigands}
          onChange={(v) => updateViewerSettings({ showLigands: v })}
        />
        <Toggle
          label="AO"
          value={viewerSettings.ambientOcclusion}
          onChange={(v) => updateViewerSettings({ ambientOcclusion: v })}
        />
      </div>

      {/* Screenshot */}
      <button
        onClick={onScreenshot}
        title="Screenshot"
        className="p-1.5 rounded-lg text-text-muted hover:text-violet-400 hover:bg-violet-600/10 transition-colors"
      >
        <Camera size={13} />
      </button>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => onChange(!value)}>
      <div className={`w-7 h-3.5 rounded-full transition-colors relative ${value ? 'bg-violet-600' : 'bg-muted'}`}>
        <div className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white shadow transition-all ${value ? 'left-3.5' : 'left-0.5'}`} />
      </div>
      <span className="text-xs text-text-muted">{label}</span>
    </div>
  );
}
