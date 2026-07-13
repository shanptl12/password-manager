import { useState, useRef } from 'react';
import { useVault } from '../context/VaultContext';
import type { VaultEntry } from '../types';
import PasswordGenerator from './PasswordGenerator';

interface EntryFormProps {
  initialEntry: VaultEntry | null;  // null = adding, non-null = editing
  onSave: (entry: VaultEntry) => Promise<void>;
  onCancel: () => void;
}

// Add/edit form for a single vault entry
// Includes masked password field with reveal toggle, copy-to-clipboard, and password generator
export default function EntryForm({ initialEntry, onSave, onCancel }: EntryFormProps) {
  const { addEntry, updateEntry } = useVault();
  const [label, setLabel] = useState(initialEntry?.label ?? '');
  const [url, setUrl] = useState(initialEntry?.url ?? '');
  const [username, setUsername] = useState(initialEntry?.username ?? '');
  const [password, setPassword] = useState(initialEntry?.password ?? '');
  const [notes, setNotes] = useState(initialEntry?.notes ?? '');
  const [showPassword, setShowPassword] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const clipboardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleGenerate = (pwd: string) => {
    setPassword(pwd);
    setShowGenerator(false);
  };

  // Copy password to clipboard and clear after 30 seconds
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current);
      clipboardTimerRef.current = setTimeout(async () => {
        try {
          await navigator.clipboard.writeText('');
        } catch { /* clearing clipboard is best-effort */ }
        setCopied(false);
      }, 30000);
    } catch { /* clipboard API may be unavailable */ }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || saving) return;
    setSaving(true);
    try {
      const now = Date.now();
      const entry: VaultEntry = {
        id: initialEntry?.id ?? crypto.randomUUID(),
        label: label.trim(),
        url: url.trim(),
        username: username.trim(),
        password,
        notes,
        createdAt: initialEntry?.createdAt ?? now,
        updatedAt: now,
      };
      if (initialEntry) {
        await updateEntry(entry);
      } else {
        await addEntry(entry);
      }
      await onSave(entry);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen">
      <h1>{initialEntry ? 'Edit Entry' : 'Add Entry'}</h1>
      <form className="entry-form" onSubmit={handleSubmit}>
        <label>
          Label
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label>
          URL
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <label>
          Username
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label>
          Password
          <div className="password-field">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" className="btn-sm" onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? 'Hide' : 'Show'}
            </button>
            <button type="button" className="btn-sm" onClick={handleCopy} disabled={!password}>
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button type="button" className="btn-sm" onClick={() => setShowGenerator(!showGenerator)}>
              Generate
            </button>
          </div>
        </label>
        {showGenerator && <PasswordGenerator onGenerate={handleGenerate} />}
        <label>
          Notes
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
          />
        </label>
        <div className="entry-form__actions">
          <button type="submit" disabled={saving || !label.trim()}>
            {saving ? 'Saving…' : (initialEntry ? 'Save' : 'Add')}
          </button>
          <button type="button" className="btn-cancel" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
