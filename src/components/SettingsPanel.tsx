import { useState, useEffect, useRef } from 'react';
import { useVault } from '../context/VaultContext';
import { exportVault, importVault } from '../export';
import { isPRFSupported } from '../biometric';

export default function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { state, importEntries, setupBiometric, disableBiometric } = useVault();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [prfSupported, setPrfSupported] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    <div className="screen ios-screen">
      <div className="ios-nav">
        <div className="ios-nav__top">
          <span />
          <button className="ios-nav__action" onClick={onClose}>Done</button>
        </div>
        <h1 className="ios-nav__title">Settings</h1>
      </div>

      <div className="ios-content">
        {message && (
          <div className={`ios-settings-alert ${message.type === 'error' ? 'ios-settings-alert--error' : 'ios-settings-alert--success'}`}>
            {message.text}
          </div>
        )}

        <div className="ios-settings-group">
          <h3 className="ios-settings-group__header">Data</h3>
          <div className="ios-settings-group__card">
            <button className="ios-settings-row" onClick={handleExport} disabled={exporting}>
              <span className="ios-settings-row__icon">📤</span>
              <div className="ios-settings-row__info">
                <span className="ios-settings-row__label">Export Vault</span>
                <span className="ios-settings-row__desc">Download as encrypted JSON</span>
              </div>
              <span className="ios-settings-row__action">
                {exporting ? 'Exporting…' : 'Export'}
              </span>
            </button>
            <div className="ios-settings-row__divider" />
            <button className="ios-settings-row" onClick={handleImportClick} disabled={importing}>
              <span className="ios-settings-row__icon">📥</span>
              <div className="ios-settings-row__info">
                <span className="ios-settings-row__label">Import Vault</span>
                <span className="ios-settings-row__desc">Restore from exported file</span>
              </div>
              <span className="ios-settings-row__action">
                {importing ? 'Importing…' : 'Import'}
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
        </div>

        {(prfSupported || state.hasBiometric) && (
          <div className="ios-settings-group">
            <h3 className="ios-settings-group__header">Security</h3>
            <div className="ios-settings-group__card">
              <div className="ios-settings-row">
                <span className="ios-settings-row__icon">🔒</span>
                <div className="ios-settings-row__info">
                  <span className="ios-settings-row__label">
                    {state.hasBiometric ? 'Biometric Unlock' : 'Enable Biometrics'}
                  </span>
                  <span className="ios-settings-row__desc">
                    {state.hasBiometric
                      ? 'Face ID / Touch ID is active'
                      : 'Unlock with Face ID / Touch ID'}
                  </span>
                </div>
                <button
                  className={`ios-settings-row__toggle ${state.hasBiometric ? 'ios-settings-row__toggle--on' : ''}`}
                  onClick={state.hasBiometric ? handleDisableBiometric : handleEnableBiometric}
                  disabled={bioBusy}
                >
                  {bioBusy ? '…' : state.hasBiometric ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="ios-settings-footer">
          Password Manager v2
        </div>
      </div>
    </div>
  );
}

function mergeEntries(existing: import('../types').VaultEntry[], imported: import('../types').VaultEntry[]): import('../types').VaultEntry[] {
  const map = new Map(existing.map(e => [e.id, e]));
  for (const entry of imported) {
    map.set(entry.id, entry);
  }
  return Array.from(map.values());
}
