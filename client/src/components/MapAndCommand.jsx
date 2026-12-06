import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  LayoutDashboard,
  MapPin,
  PackageSearch,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

const CAMPUS_ZONES = [
  { id: 'library', name: 'Main Library', x: 24, y: 28, keywords: ['library', 'lib', 'study', 'reading'] },
  { id: 'union', name: 'Student Union', x: 52, y: 36, keywords: ['union', 'center', 'hall', 'auditorium'] },
  { id: 'cafeteria', name: 'Campus Cafe', x: 74, y: 26, keywords: ['cafe', 'cafeteria', 'food', 'dining', 'canteen'] },
  { id: 'science', name: 'Science Quad', x: 32, y: 66, keywords: ['science', 'lab', 'eng', 'cs', 'block'] },
  { id: 'sports', name: 'Sports Complex', x: 72, y: 68, keywords: ['gym', 'sport', 'field', 'court', 'track'] },
  { id: 'dorms', name: 'Hostel & Dorms', x: 18, y: 80, keywords: ['dorm', 'hostel', 'gate', 'parking'] },
];

export function CampusMapView({ items, onInspect }) {
  const [selectedZone, setSelectedZone] = useState(null);

  const zoneData = useMemo(() => {
    return CAMPUS_ZONES.map((zone) => {
      const matched = items.filter((item) => {
        const loc = String(item.location?.name || '').toLowerCase();
        return zone.keywords.some((kw) => loc.includes(kw));
      });
      return {
        ...zone,
        items: matched,
        lostCount: matched.filter((i) => i.type === 'lost').length,
        foundCount: matched.filter((i) => i.type === 'found').length,
      };
    });
  }, [items]);

  const activeZone = zoneData.find((z) => z.id === selectedZone) || null;
  const displayedItems = activeZone ? activeZone.items : items.slice(0, 6);

  return (
    <div className="page fade-in">
      <div className="browse-intro">
        <div>
          <span className="eyebrow">SPATIAL PULSE</span>
          <h1>
            Campus
            <br />
            <em>hotspots.</em>
          </h1>
        </div>
        <p>
          Explore where items are most frequently lost and found across campus zones.
        </p>
      </div>

      <div className="map-layout">
        <div className="campus-map-board">
          <svg viewBox="0 0 100 100" className="campus-map-svg" aria-label="Campus map">
            {/* Subtle campus paths */}
            <path d="M12 28 Q 48 18 86 30" stroke="#d4d2c6" strokeWidth="1.2" fill="none" strokeDasharray="2 2" />
            <path d="M24 28 L 32 66 L 72 68 L 74 26" stroke="#d4d2c6" strokeWidth="1" fill="none" />
            <path d="M18 80 Q 45 55 52 36" stroke="#d4d2c6" strokeWidth="1" fill="none" />
            <circle cx="52" cy="36" r="14" fill="rgba(51, 88, 75, 0.05)" stroke="#d7d5c9" strokeWidth="0.6" />
          </svg>

          {zoneData.map((zone) => {
            const total = zone.items.length;
            const isSelected = selectedZone === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                className={`map-pin ${isSelected ? 'selected' : ''} ${total > 0 ? 'has-items' : ''}`}
                style={{ left: `${zone.x}%`, top: `${zone.y}%` }}
                onClick={() => setSelectedZone(isSelected ? null : zone.id)}
              >
                <span className="pin-dot">
                  <MapPin size={13} />
                  {total > 0 && <b>{total}</b>}
                </span>
                <span className="pin-label">{zone.name}</span>
              </button>
            );
          })}
        </div>

        <div className="map-sidebar-list">
          <div className="panel-head-inline">
            <div>
              <span className="eyebrow">
                {activeZone ? activeZone.name : 'ALL ZONES'}
              </span>
              <h3>
                {activeZone
                  ? `${activeZone.items.length} reports here`
                  : 'Recent campus activity'}
              </h3>
            </div>
            {activeZone && (
              <button className="text-btn" onClick={() => setSelectedZone(null)}>
                Show all
              </button>
            )}
          </div>

          <div className="feature-list compact">
            {displayedItems.length === 0 ? (
              <div className="empty-state" style={{ padding: 36 }}>
                <Compass size={26} />
                <h3>Quiet zone</h3>
                <p>No reports logged in this zone yet.</p>
              </div>
            ) : (
              displayedItems.map((item) => (
                <div
                  className="feature-row clickable-card"
                  key={item._id}
                  onClick={() => onInspect(item)}
                >
                  <div>
                    <span className={`type-pill ${item.type}`}>{item.type}</span>
                    <h3>{item.title}</h3>
                    <small>{item.location?.name || 'Campus'}</small>
                  </div>
                  <ArrowRight size={16} className="muted" />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CommandPalette({ open, onClose, items, setView, onInspect }) {
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  if (!open) return null;

  const actions = [
    { id: 'dashboard', label: 'Go to Overview', icon: LayoutDashboard },
    { id: 'browse', label: 'Explore All Items', icon: PackageSearch },
    { id: 'map', label: 'Open Campus Map', icon: MapPin },
    { id: 'create', label: 'Post a Lost or Found Item', icon: Plus },
    { id: 'matches', label: 'View Smart Matches & Chat', icon: Sparkles },
    { id: 'claims', label: 'Manage My Claims', icon: ShieldCheck },
    { id: 'rewards', label: 'Good Deeds & Leaderboard', icon: Trophy },
  ].filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));

  const matchingItems = q.trim()
    ? items
        .filter((it) =>
          `${it.title} ${it.category} ${it.location?.name || ''}`
            .toLowerCase()
            .includes(q.toLowerCase())
        )
        .slice(0, 5)
    : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-search">
          <Search size={17} />
          <input
            autoFocus
            placeholder="Jump to a page or search campus items..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="cmd-results">
          {matchingItems.length > 0 && (
            <div className="cmd-group">
              <span className="eyebrow">ITEMS</span>
              {matchingItems.map((it) => (
                <button
                  key={it._id}
                  className="cmd-item"
                  onClick={() => {
                    onInspect(it);
                    onClose();
                  }}
                >
                  <span className={`type-pill ${it.type}`}>{it.type}</span>
                  <strong>{it.title}</strong>
                  <small>{it.location?.name || 'Campus'}</small>
                </button>
              ))}
            </div>
          )}

          <div className="cmd-group">
            <span className="eyebrow">NAVIGATION</span>
            {actions.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className="cmd-item"
                onClick={() => {
                  setView(id);
                  onClose();
                }}
              >
                <Icon size={15} />
                <span>{label}</span>
                <ArrowRight size={13} className="cmd-arrow" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
