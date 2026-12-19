import { useState } from 'react';
import { Icon, Modal, Toggle } from './common';
import { useGame } from './hooks';

function Slider({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="setting-row">
      <div>
        <div className="setting-name">{label}</div>
        <div className="setting-desc">{hint}</div>
      </div>
      <div className="simple-slider-wrap">
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          className="simple-range"
        />
        <span className="mono">{Math.round(value * 100)}%</span>
      </div>
    </div>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const game = useGame();
  const s = game.settings;
  const [tab, setTab] = useState<'audio' | 'graphics'>('audio');
  const update = (patch: Partial<typeof s>) => game.updateSettings(patch);

  return (
    <Modal
      kicker="SYSTEM"
      title="Settings"
      onClose={onClose}
      size="md"
      footer={
        <>
          <button className="btn btn-secondary btn-sm" onClick={() => game.resetSettings()}>
            Reset defaults
          </button>
          <button className="btn btn-primary btn-sm" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="simple-tabs">
        <button className={`simple-tab ${tab === 'audio' ? 'active' : ''}`} onClick={() => setTab('audio')}>
          <Icon name="speaker" size={14} /> Audio
        </button>
        <button className={`simple-tab ${tab === 'graphics' ? 'active' : ''}`} onClick={() => setTab('graphics')}>
          <Icon name="monitor" size={14} /> Graphics
        </button>
      </div>
      {tab === 'audio' && (
        <div className="settings-section">
          <p className="lede">
            Audio is generated live in the browser. It stays silent until your first click or key press. Music is a generative
            ambient score; a tension layer follows stability and load.
          </p>
          <div className="setting-row">
            <div>
              <div className="setting-name">Master mute</div>
              <div className="setting-desc">Silence music, effects and interface sounds.</div>
            </div>
            <Toggle checked={s.muted} onChange={(v) => update({ muted: v })} label="Master mute" />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Music style</div>
              <div className="setting-desc">Full plays pads, bells, pulse and ambience. Soft plays only the slow pads.</div>
            </div>
            <div className="simple-seg">
              {(['full', 'soft'] as const).map((m) => (
                <button
                  key={m}
                  className={`simple-seg-btn ${s.musicStyle === m ? 'active' : ''}`}
                  onClick={() => update({ musicStyle: m })}
                >
                  {m === 'full' ? 'FULL' : 'SOFT'}
                </button>
              ))}
            </div>
          </div>
          <Slider label="Music & ambience" hint="Chords, pads, bells and tension layer. Soft plays pads only." value={s.music} disabled={s.muted} onChange={(v) => update({ music: v })} />
          <Slider label="Effects" hint="Creation, stabilisation, anomalies, termination." value={s.sfx} disabled={s.muted} onChange={(v) => update({ sfx: v })} />
          <Slider label="Interface" hint="Clicks, tabs and terminal feedback." value={s.ui} disabled={s.muted} onChange={(v) => update({ ui: v })} />
        </div>
      )}
      {tab === 'graphics' && (
        <div className="settings-section">
          <div className="setting-row">
            <div>
              <div className="setting-name">Visual quality</div>
              <div className="setting-desc">Lower quality reduces glow and canvas resolution.</div>
            </div>
            <div className="simple-seg">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button key={q} className={`simple-seg-btn ${s.quality === q ? 'active' : ''}`} onClick={() => update({ quality: q })}>
                  {q.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Reduce motion</div>
              <div className="setting-desc">Stops pulsing, star drift and camera easing.</div>
            </div>
            <Toggle checked={s.reduceMotion} onChange={(v) => update({ reduceMotion: v })} label="Reduce motion" />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Show FPS</div>
              <div className="setting-desc">Shows the canvas frame rate in the timeline corner.</div>
            </div>
            <Toggle checked={s.showFps} onChange={(v) => update({ showFps: v })} label="Show FPS" />
          </div>
        </div>
      )}
    </Modal>
  );
}
