import { useMemo, useState, useRef } from 'react';
import { useVault } from '../context/VaultContext';
import type { VaultEntry } from '../types';

interface EntryListProps {
  onEdit: (entry: VaultEntry) => void;
  onDelete: (id: string) => Promise<void>;
}

export default function EntryList({ onEdit, onDelete }: EntryListProps) {
  const { state } = useVault();
  const { entries, searchQuery } = state;
  const [visiblePassword, setVisiblePassword] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const clipboardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtered = useMemo(() => {
    if (!searchQuery) return entries;
    const q = searchQuery.toLowerCase();
    return entries.filter(e =>
      e.label.toLowerCase().includes(q) ||
      e.url.toLowerCase().includes(q) ||
      e.username.toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);

  const handleCopyPassword = async (entry: VaultEntry) => {
    try {
      await navigator.clipboard.writeText(entry.password);
      setCopiedId(entry.id);
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current);
      clipboardTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
    } catch { }
  };

  if (entries.length === 0) {
    return <p className="empty-state">No entries yet. Tap "Add Entry" to create one.</p>;
  }

  if (filtered.length === 0) {
    return <p className="empty-state">No entries match your search.</p>;
  }

  return (
    <div className="entry-list">
      {filtered.map(entry => (
        <div key={entry.id} className="entry-card">
          <div className="entry-card__header">
            <span className="entry-card__label">{entry.label}</span>
            <div className="entry-card__actions">
              <button className="btn-sm" onClick={() => onEdit(entry)}>Edit</button>
              <button className="btn-sm btn-danger" onClick={() => onDelete(entry.id)}>Delete</button>
            </div>
          </div>
          {entry.url && <div className="entry-card__detail">{entry.url}</div>}
          <div className="entry-card__detail">{entry.username}</div>
          <div className="entry-card__password-row">
            <span className="entry-card__password">
              {visiblePassword === entry.id ? entry.password : '••••••••'}
            </span>
            <button
              className="btn-sm"
              onClick={() => setVisiblePassword(visiblePassword === entry.id ? null : entry.id)}
            >
              {visiblePassword === entry.id ? 'Hide' : 'Show'}
            </button>
            <button
              className="btn-sm"
              onClick={() => handleCopyPassword(entry)}
            >
              {copiedId === entry.id ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
