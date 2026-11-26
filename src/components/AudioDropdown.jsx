import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { SOUND_CHANNELS } from '../audio/soundEngine';

export default function AudioDropdown({
  isOpen,
  onToggle,
  activeSound,
  volume,
  onSelectSound,
  onChangeVolume
}) {
  const activeObj = SOUND_CHANNELS.find((s) => s.id === activeSound);

  return (
    <div className="menu-anchor">
      <button
        type="button"
        className={`outline-btn ${isOpen || activeSound !== 'off' ? 'is-engaged' : ''}`}
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        {activeSound === 'off' ? <VolumeX size={14} /> : <Volume2 size={14} />}
        <span>{activeObj ? activeObj.name : 'Audio'}</span>
      </button>

      {isOpen && (
        <div className="dropdown-panel dropdown-panel--narrow">
          <div className="dropdown-list">
            <button
              type="button"
              className={`dropdown-item ${activeSound === 'off' ? 'selected' : ''}`}
              onClick={() => onSelectSound('off')}
            >
              <span>Off</span>
            </button>

            {SOUND_CHANNELS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className={`dropdown-item ${activeSound === ch.id ? 'selected' : ''}`}
                onClick={() => onSelectSound(ch.id)}
              >
                <span>{ch.name}</span>
              </button>
            ))}
          </div>

          {activeSound !== 'off' && (
            <div className="dropdown-volume-row">
              <Volume2 size={13} />
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.01"
                value={volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                className="minimal-range"
                aria-label="Volume"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
