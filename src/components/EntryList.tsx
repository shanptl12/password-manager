import { useMemo, useState, useRef, useCallback } from 'react';
import { useVault } from '../context/VaultContext';
import type { VaultEntry } from '../types';

interface EntryListProps {
  onEdit: (entry: VaultEntry) => void;
  onDelete: (id: string) => Promise<void>;
}

function SwipeableEntry({
  entry,
  onEdit,
  onDelete,
}: {
  entry: VaultEntry;
  onEdit: (e: VaultEntry) => void;
  onDelete: (id: string) => Promise<void>;
}) {
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const clipboardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    startTimeRef.current = Date.now();
    setSwiping(true);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = e.touches[0].clientY - startYRef.current;
    if (Math.abs(dy) > Math.abs(dx) && swipeX === 0) return;
    setSwipeX(Math.min(0, dx));
  }, [swipeX]);

  const handleTouchEnd = useCallback(() => {
    const elapsed = Date.now() - startTimeRef.current;
    const velocity = Math.abs(swipeX) / elapsed;
    if (swipeX < -80 || (swipeX < -30 && velocity > 0.3)) {
      setSwipeX(-88);
    } else {
      setSwipeX(0);
    }
    setSwiping(false);
  }, [swipeX]);

  const handleCopyPassword = async () => {
    try {
      await navigator.clipboard.writeText(entry.password);
      setCopied(true);
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current);
      clipboardTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch { }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    await onDelete(entry.id);
  };

  return (
    <div className="ios-entry-wrapper">
      <div className="ios-entry-delete-bg">
        <button
          className="ios-entry-delete-btn"
          onClick={handleConfirmDelete}
          disabled={deleting}
        >
          Delete
        </button>
      </div>
      <div
        className={`ios-entry ${swiping ? 'ios-entry--swiping' : ''}`}
        style={{ transform: `translateX(${swipeX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className="ios-entry__main" onClick={() => onEdit(entry)}>
          <div className="ios-entry__icon">
            {entry.label.charAt(0).toUpperCase()}
          </div>
          <div className="ios-entry__info">
            <span className="ios-entry__label">{entry.label}</span>
            <span className="ios-entry__detail">
              {entry.username || entry.url || '—'}
            </span>
          </div>
          <span className="ios-entry__chevron">›</span>
        </div>
        <div className="ios-entry__password">
          <span className="ios-entry__password-text">
            {visiblePassword ? entry.password : '••••••••'}
          </span>
          <button
            className="ios-entry__pw-btn"
            onClick={(e) => { e.stopPropagation(); setVisiblePassword(!visiblePassword); }}
          >
            {visiblePassword ? 'Hide' : 'Show'}
          </button>
          <button
            className="ios-entry__pw-btn"
            onClick={(e) => { e.stopPropagation(); handleCopyPassword(); }}
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EntryList({ onEdit, onDelete }: EntryListProps) {
  const { state } = useVault();
  const { entries, searchQuery } = state;

  const filtered = useMemo(() => {
    if (!searchQuery) return entries;
    const q = searchQuery.toLowerCase();
    return entries.filter(e =>
      e.label.toLowerCase().includes(q) ||
      e.url.toLowerCase().includes(q) ||
      e.username.toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);

  if (entries.length === 0) {
    return (
      <div className="ios-empty-state">
        <div className="ios-empty-state__icon">🔐</div>
        <p className="ios-empty-state__title">No Passwords Yet</p>
        <p className="ios-empty-state__desc">Tap + to add your first entry</p>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="ios-empty-state">
        <div className="ios-empty-state__icon">🔍</div>
        <p className="ios-empty-state__title">No Results</p>
        <p className="ios-empty-state__desc">No entries match your search</p>
      </div>
    );
  }

  return (
    <div className="ios-entry-list">
      {filtered.map(entry => (
        <SwipeableEntry
          key={entry.id}
          entry={entry}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
