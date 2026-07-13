import { useState, useEffect, useRef } from 'react';
import { useVault } from '../context/VaultContext';
import { exportVault, importVault } from '../export';
import { isPRFSupported } from '../biometric';

// Settings panel shown inside VaultView: export/import controls and biometric toggle.
// Uses window.prompt for password entry (no custom modal needed) and
// a hidden <input type="file"> for selecting import files.
export default function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { state, importEntries, setupBiometric, disableBiometric } = useVault();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [prfSupported, setPrfSupported] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Detect PRF support once on mount to decide whether to show the biometric toggle
  useEffect(() => {
    isPRFSupported().then(setPrfSupported);
  }, []);

  const handleEnableBiometric = async () => {
    setBioBusy(true);
    setMessage(null);
    try {
      await setupBiometric();
      setMessage({ type: 'success', text: 'Biometric unlock enabled.' });
    } catch {
      setMessage({ type: 'error', text: 'Failed to enable biometric unlock. Your device may not support it.' });
    } finally {
      setBioBusy(false);
    }
  };

  const handleDisableBiometric = async () => {
    setBioBusy(true);
    setMessage(null);
    try {
      await disableBiometric();
      setMessage({ type: 'success', text: 'Biometric unlock disabled.' });
    } catch {
      setMessage({ type: 'error', text: 'Failed to disable biometric unlock.' });
    } finally {
      setBioBusy(false);
    }
  };

  const handleExport = async () => {
    const password = window.prompt('Enter an export password:');
    if (!password) return;
    setExporting(true);
    setMessage(null);
    try {
      const blob = await exportVault(state.entries, password);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `password-manager-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage({ type: 'success', text: 'Vault exported successfully.' });
    } catch {
      setMessage({ type: 'error', text: 'Export failed.' });
    } finally {
      setExporting(false);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const password = window.prompt('Enter the export file password:');
    if (!password) {
      e.target.value = '';
      return;
    }

    const replace = window.confirm(
      'Click OK to replace all entries with the imported data.\nClick Cancel to merge (add) imported entries into your existing vault.',
    );

    setImporting(true);
    setMessage(null);
    try {
      const imported = await importVault(file, password);
      const merged = replace
        ? imported
        : mergeEntries(state.entries, imported);
      await importEntries(merged);
      setMessage({ type: 'success', text: `Imported ${imported.length} entr${imported.length === 1 ? 'y' : 'ies'}.` });
    } catch {
      setMessage({ type: 'error', text: 'Import failed. Wrong password or invalid file.' });
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="screen settings-panel">
      <div className="settings-panel__header">
        <h1>Settings</h1>
        <button className="btn-sm btn-cancel" onClick={onClose}>Back</button>
      </div>

      <div className="settings-panel__section">
        <h2>Export vault</h2>
        <p className="settings-panel__desc">Download your vault as an encrypted JSON file.</p>
        <button onClick={handleExport} disabled={exporting}>
          {exporting ? 'Exporting…' : 'Export vault'}
        </button>
      </div>

      <div className="settings-panel__section">
        <h2>Import vault</h2>
        <p className="settings-panel__desc">Restore entries from a previously exported file.</p>
        <button onClick={handleImportClick} disabled={importing}>
          {importing ? 'Importing…' : 'Import vault'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
      </div>

      {(prfSupported || state.hasBiometric) && (
        <div className="settings-panel__section">
          <h2>Biometric unlock</h2>
          <p className="settings-panel__desc">
            {state.hasBiometric
              ? 'Face ID / Touch ID is enabled. You can unlock the vault without typing your master password.'
              : 'Enable Face ID / Touch ID to unlock the vault without typing your master password.'}
          </p>
          <button
            onClick={state.hasBiometric ? handleDisableBiometric : handleEnableBiometric}
            disabled={bioBusy}
            className={state.hasBiometric ? 'btn-danger' : ''}
          >
            {bioBusy
              ? 'Working…'
              : state.hasBiometric
                ? 'Disable Face ID / Touch ID'
                : 'Enable Face ID / Touch ID'}
          </button>
        </div>
      )}

      {message && (
        <p className={`settings-panel__message ${message.type === 'error' ? 'error' : 'settings-panel__success'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

// Merge imported entries into existing entries.
// When IDs collide, the imported entry wins (more recent).
function mergeEntries(existing: import('../types').VaultEntry[], imported: import('../types').VaultEntry[]): import('../types').VaultEntry[] {
  const map = new Map(existing.map(e => [e.id, e]));
  for (const entry of imported) {
    map.set(entry.id, entry);
  }
  return Array.from(map.values());
}
