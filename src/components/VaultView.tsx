import { useState } from 'react';
import { useVault } from '../context/VaultContext';
import type { VaultEntry } from '../types';
import SearchBar from './SearchBar';
import EntryList from './EntryList';
import EntryForm from './EntryForm';
import SettingsPanel from './SettingsPanel';

// Unlocked vault screen: toggles between the entry list, the add/edit form, and settings
export default function VaultView() {
  const { deleteEntry } = useVault();
  const [editingEntry, setEditingEntry] = useState<VaultEntry | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleAdd = () => {
    setEditingEntry(null);
    setShowForm(true);
  };

  const handleEdit = (entry: VaultEntry) => {
    setEditingEntry(entry);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    await deleteEntry(id);
  };

  const handleSave = async (entry: VaultEntry) => {
    setShowForm(false);
    setEditingEntry(null);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingEntry(null);
  };

  if (showSettings) {
    return <SettingsPanel onClose={() => setShowSettings(false)} />;
  }

  if (showForm) {
    return (
      <EntryForm
        key={editingEntry?.id ?? 'new'}
        initialEntry={editingEntry}
        onSave={handleSave}
        onCancel={handleCancel}
      />
    );
  }

  return (
    <div className="screen vault-view">
      <div className="vault-view__header">
        <SearchBar />
        <button className="btn-add" onClick={handleAdd}>Add Entry</button>
      </div>
      <EntryList onEdit={handleEdit} onDelete={handleDelete} />
      <div className="vault-view__footer">
        <button className="btn-sm btn-cancel" onClick={() => setShowSettings(true)}>Settings</button>
      </div>
    </div>
  );
}
