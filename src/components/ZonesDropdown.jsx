import React, { useMemo, useState } from 'react';
import { Globe, Plus, Pin, Pencil, Trash2, Check, X } from 'lucide-react';
import { getAllSupportedTimezones, getWallTimeInZone, pad2 } from '../utils/timeUtils';

export default function ZonesDropdown({
  isOpen,
  onToggle,
  timezones,
  nowDate,
  use24h,
  selectedZone,
  onSelectZone,
  onCreateTimezone,
  onUpdateTimezone,
  onDeleteTimezone
}) {
  const allZones = useMemo(() => getAllSupportedTimezones(), []);

  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [pickedIana, setPickedIana] = useState('America/Los_Angeles');
  const [label, setLabel] = useState('Los Angeles');

  const [editingId, setEditingId] = useState(null);
  const [editLabel, setEditLabel] = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allZones.slice(0, 30);
    return allZones.filter((z) => z.toLowerCase().includes(q)).slice(0, 30);
  }, [allZones, query]);

  function chooseZone(z) {
    setPickedIana(z);
    setLabel(z.split('/').pop().replace(/_/g, ' '));
  }

  async function submitNew(e) {
    e.preventDefault();
    if (!label.trim() || !pickedIana) return;
    await onCreateTimezone({
      label: label.trim(),
      city: label.trim(),
      iana_zone: pickedIana,
      notes: '',
      is_pinned: 0
    });
    setAdding(false);
    setQuery('');
  }

  async function submitRename(e, tz) {
    e.preventDefault();
    if (!editLabel.trim()) return;
    await onUpdateTimezone(tz.id, { label: editLabel.trim(), city: editLabel.trim() });
    setEditingId(null);
  }

  return (
    <div className="menu-anchor">
      <button
        type="button"
        className={`outline-btn ${isOpen || selectedZone ? 'is-engaged' : ''}`}
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <Globe size={14} />
        <span>{selectedZone ? selectedZone.label : 'Zones'}</span>
      </button>

      {isOpen && (
        <div className="dropdown-panel dropdown-panel--medium">
          <div className="dropdown-list">
            {/* Local Time Option */}
            <button
              type="button"
              className={`dropdown-item ${!selectedZone ? 'selected' : ''}`}
              onClick={() => onSelectZone(null)}
            >
              <span>Local</span>
              <span className="mono-dim">
                {(() => {
                  const wt = getWallTimeInZone(nowDate, null);
                  const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
                  return `${h}:${pad2(wt.minutes)}`;
                })()}
              </span>
            </button>

            {/* Saved World Timezones */}
            {timezones.map((tz) => {
              const wt = getWallTimeInZone(nowDate, tz.iana_zone);
              const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
              const timeStr = `${h}:${pad2(wt.minutes)}`;
              const isSel = selectedZone?.id === tz.id;

              if (editingId === tz.id) {
                return (
                  <form
                    key={tz.id}
                    className="inline-edit-row"
                    onSubmit={(e) => submitRename(e, tz)}
                  >
                    <input
                      type="text"
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      className="minimal-input"
                      autoFocus
                      required
                    />
                    <button type="submit" className="mini-icon-btn" title="Save">
                      <Check size={12} />
                    </button>
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => setEditingId(null)}
                      title="Cancel"
                    >
                      <X size={12} />
                    </button>
                  </form>
                );
              }

              return (
                <div
                  key={tz.id}
                  className={`dropdown-row ${isSel ? 'selected' : ''}`}
                >
                  <button
                    type="button"
                    className="dropdown-row__main"
                    onClick={() => onSelectZone(tz)}
                  >
                    <span>{tz.label}</span>
                    <span className="mono-dim">{timeStr}</span>
                  </button>

                  <div className="dropdown-row__actions">
                    <button
                      type="button"
                      className={`mini-icon-btn ${tz.is_pinned ? 'active' : ''}`}
                      onClick={() => onUpdateTimezone(tz.id, { is_pinned: tz.is_pinned ? 0 : 1 })}
                      title="Pin"
                    >
                      <Pin size={11} />
                    </button>
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => {
                        setEditingId(tz.id);
                        setEditLabel(tz.label);
                      }}
                      title="Rename"
                    >
                      <Pencil size={11} />
                    </button>
                    <button
                      type="button"
                      className="mini-icon-btn"
                      onClick={() => onDeleteTimezone(tz.id)}
                      title="Delete"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="dropdown-divider" />

          {!adding ? (
            <button
              type="button"
              className="outline-btn outline-btn--full"
              onClick={() => setAdding(true)}
            >
              <Plus size={13} />
              <span>Add Zone</span>
            </button>
          ) : (
            <form className="compact-form" onSubmit={submitNew}>
              <input
                type="text"
                placeholder="Search city..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="minimal-input"
                autoFocus
              />
              <div className="compact-scroll-chips">
                {matches.map((z) => (
                  <button
                    key={z}
                    type="button"
                    className={`outline-chip ${pickedIana === z ? 'selected' : ''}`}
                    onClick={() => chooseZone(z)}
                  >
                    {z.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              <div className="compact-form__row">
                <input
                  type="text"
                  placeholder="Label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="minimal-input"
                  required
                />
                <button type="submit" className="outline-btn outline-btn--sm">
                  <Check size={12} />
                </button>
                <button
                  type="button"
                  className="outline-btn outline-btn--sm"
                  onClick={() => setAdding(false)}
                >
                  <X size={12} />
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
