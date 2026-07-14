import { useState, useRef } from 'react';
import { useVault } from '../context/VaultContext';
import type { VaultEntry } from '../types';
import PasswordGenerator from './PasswordGenerator';

interface EntryFormProps {
  initialEntry: VaultEntry | null;
  onSave: (entry: VaultEntry) => Promise<void>;
  onCancel: () => void;
}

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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current);
      clipboardTimerRef.current = setTimeout(async () => {
        try { await navigator.clipboard.writeText(''); } catch { }
        setCopied(false);
      }, 30000);
    } catch { }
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
    <div className="screen ios-screen">
      <div className="ios-nav">
        <div className="ios-nav__top">
          <button className="ios-nav__action" onClick={onCancel} disabled={saving}>Cancel</button>
          <button
            className="ios-nav__action"
            onClick={handleSubmit}
            disabled={saving || !label.trim()}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
        <h1 className="ios-nav__title">{initialEntry ? 'Edit Entry' : 'New Entry'}</h1>
      </div>
      <div className="ios-content">
        <div className="ios-form-section" style={{ marginBottom: 16 }}>
          <div className="ios-form-row">
            <span className="ios-form-row__label">Name</span>
            <input
              className="ios-input"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. GitHub"
              required
              autoFocus
            />
          </div>
          <div className="ios-form-row">
            <span className="ios-form-row__label">URL</span>
            <input
              className="ios-input"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://"
            />
          </div>
          <div className="ios-form-row">
            <span className="ios-form-row__label">Username</span>
            <input
              className="ios-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="email or username"
            />
          </div>
        </div>

        <div className="ios-form-section" style={{ marginBottom: 16 }}>
          <div className="ios-form-row" style={{ padding: '10px 12px' }}>
            <div className="ios-pw-field">
              <input
                className="ios-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
              />
              <button
                type="button"
                className="ios-pw-field__btn"
                onClick={() => setShowPassword(!showPassword)}
                title={showPassword ? 'Hide' : 'Show'}
              >
                {showPassword ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
              <span className="ios-pw-field__divider" />
              <button
                type="button"
                className="ios-pw-field__btn"
                onClick={handleCopy}
                disabled={!password}
                title={copied ? 'Copied!' : 'Copy'}
              >
                {copied ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
              <span className="ios-pw-field__divider" />
              <button
                type="button"
                className="ios-pw-field__btn"
                onClick={() => setShowGenerator(!showGenerator)}
                title="Generate password"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="23 4 23 10 17 10" />
                  <polyline points="1 20 1 14 7 14" />
                  <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {showGenerator && (
          <div style={{ marginBottom: 16 }}>
            <PasswordGenerator onGenerate={handleGenerate} />
          </div>
        )}

        <div className="ios-form-section" style={{ marginBottom: 16 }}>
          <div className="ios-form-row ios-form-row--stacked">
            <span className="ios-form-row__label">Notes</span>
            <textarea
              className="ios-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Optional notes"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
