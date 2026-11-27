import React, { useMemo, useState } from 'react';
import { Globe, Plus, Star, Pencil, Trash2, Check, X, Columns2 } from 'lucide-react';
import { getSearchableTimezones, getWallTimeInZone, pad2 } from '../utils/timeUtils';

export default function ZonesDropdown({
  isOpen,
  onToggle,
  timezones,
  nowDate,
  use24h,
  activeZoneKey,      // 'local' | number (timezone id)
  defaultTimezoneKey, // 'local' | string/number (timezone id)
  splitActive,
  onToggleSplit,
  onSelectZone,       // (tzOrNull) => void
  onMakeDefault,      // (tzOrNull) => void
  onCreateTimezone,   // (payload) => Promise<created>
  onUpdateTimezone,
  onDeleteTimezone
}) {
  const catalog = useMemo(() => getSearchableTimezones(), []);

  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editLabel, setEditLabel] = useState('');

  const showSearch = adding || timezones.length === 0;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const existingIanas = new Set(timezones.map((t) => t.iana_zone));
    const pool = catalog.filter((item) => !existingIanas.has(item.iana));
    if (!q) return pool.slice(0, 14);
    return pool.filter((item) => item.searchText.includes(q)).slice(0, 20);
  }, [catalog, query, timezones]);

  async function handleQuickAdd(item) {
    if (!item) return;
    const existing = timezones.find((t) => t.iana_zone === item.iana);
    if (existing) {
      onSelectZone(existing);
      setQuery('');
      setAdding(false);
      return;
    }
    const created = await onCreateTimezone({
      label: item.label,
      city: item.label,
      iana_zone: item.iana,
      notes: '',
      is_pinned: 0
    });
    setQuery('');
    setAdding(false);
    if (created) {
      onSelectZone(created);
    }
  }

  async function handleSearchSubmit(e) {
    e.preventDefault();
    if (matches.length > 0) {
      await handleQuickAdd(matches[0]);
    }
  }

  async function submitRename(e, tz) {
    e.preventDefault();
    if (!editLabel.trim()) return;
    await onUpdateTimezone(tz.id, { label: editLabel.trim(), city: editLabel.trim() });
    setEditingId(null);
  }

  // Button label in top bar
  const currentSelectedTz =
    activeZoneKey === 'local'
      ? null
      : timezones.find((t) => String(t.id) === String(activeZoneKey));

  const buttonText = splitActive
    ? '2 Zones'
    : currentSelectedTz
    ? currentSelectedTz.label
    : 'Zones';

  const isLocalDefault = !defaultTimezoneKey || defaultTimezoneKey === 'local';

  return (
    <div className="menu-anchor">
      <button
        type="button"
        className={`outline-btn ${isOpen || currentSelectedTz || splitActive ? 'is-engaged' : ''}`}
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <Globe size={14} />
        <span>{buttonText}</span>
      </button>

      {isOpen && (
        <div className="dropdown-panel dropdown-panel--medium">
          {/* Top Split Toggle & Default Hint when multiple zones exist */}
          {timezones.length >= 1 && (
            <div className="subsection-bar">
              <span className="micro-label">Timezones</span>
              <button
                type="button"
                className={`outline-chip outline-chip--xs ${splitActive ? 'selected' : ''}`}
                onClick={onToggleSplit}
                title="Toggle Split Screen (2 Timezones)"
              >
                <Columns2 size={11} style={{ marginRight: 4 }} />
                <span>{splitActive ? 'Split ON' : 'Split'}</span>
              </button>
            </div>
          )}

          <div className="dropdown-list">
            {/* Local Time Row */}
            <div className={`dropdown-row ${activeZoneKey === 'local' ? 'selected' : ''}`}>
              <button
                type="button"
                className="dropdown-row__main"
                onClick={() => onSelectZone(null)}
              >
                <span>
                  Local {isLocalDefault ? '★' : ''}
                </span>
                <span className="mono-dim">
                  {(() => {
                    const wt = getWallTimeInZone(nowDate, null);
                    const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
                    return `${h}:${pad2(wt.minutes)}`;
                  })()}
                </span>
              </button>

              <div className="dropdown-row__actions">
                <button
                  type="button"
                  className={`mini-icon-btn ${isLocalDefault ? 'active' : ''}`}
                  onClick={() => onMakeDefault(null)}
                  title={isLocalDefault ? 'Default Timezone' : 'Make Local Default'}
                >
                  <Star size={11} fill={isLocalDefault ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>

            {/* Saved World Timezones */}
            {timezones.map((tz) => {
              const wt = getWallTimeInZone(nowDate, tz.iana_zone);
              const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
              const timeStr = `${h}:${pad2(wt.minutes)}`;
              const isSel = String(activeZoneKey) === String(tz.id);
              const isDef = Boolean(tz.is_default) || String(defaultTimezoneKey) === String(tz.id);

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
                    <span>
                      {tz.label} {isDef ? '★' : ''}
                    </span>
                    <span className="mono-dim">{timeStr}</span>
                  </button>

                  <div className="dropdown-row__actions">
                    <button
                      type="button"
                      className={`mini-icon-btn ${isDef ? 'active' : ''}`}
                      onClick={() => onMakeDefault(tz)}
                      title={isDef ? 'Default Timezone' : 'Make Default'}
                    >
                      <Star size={11} fill={isDef ? 'currentColor' : 'none'} />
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

          {!showSearch ? (
            <button
              type="button"
              className="outline-btn outline-btn--full"
              onClick={() => setAdding(true)}
            >
              <Plus size={13} />
              <span>Add Timezone</span>
            </button>
          ) : (
            <div className="compact-form">
              <form className="compact-form__row" onSubmit={handleSearchSubmit}>
                <input
                  type="text"
                  placeholder="Search city or zone (e.g. Tokyo, IST, EST)..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="minimal-input"
                  autoFocus={adding}
                />
                {timezones.length > 0 && (
                  <button
                    type="button"
                    className="mini-icon-btn"
                    onClick={() => {
                      setAdding(false);
                      setQuery('');
                    }}
                    title="Close search"
                  >
                    <X size={12} />
                  </button>
                )}
              </form>

              <div className="dropdown-list dropdown-list--compact">
                {matches.map((item) => {
                  const wt = getWallTimeInZone(nowDate, item.iana);
                  const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
                  return (
                    <button
                      key={item.iana}
                      type="button"
                      className="dropdown-item"
                      onClick={() => handleQuickAdd(item)}
                    >
                      <span>{item.label}</span>
                      <span className="mono-dim">
                        {h}:{pad2(wt.minutes)} +
                      </span>
                    </button>
                  );
                })}
                {matches.length === 0 && (
                  <div className="empty-mini">No matching timezone</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
