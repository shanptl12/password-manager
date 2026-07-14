import { useState } from 'react';
import { useVault } from '../context/VaultContext';
import type { VaultEntry } from '../types';
import SearchBar from './SearchBar';
import EntryList from './EntryList';
import EntryForm from './EntryForm';
import SettingsPanel from './SettingsPanel';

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

  const handleSave = async (_entry: VaultEntry) => {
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
    <div className="screen ios-screen">
      <div className="ios-nav">
        <div className="ios-nav__top">
          <button className="ios-nav__action" onClick={() => setShowSettings(true)}>
            Settings
          </button>
          <button className="ios-nav__add" onClick={handleAdd}>+</button>
        </div>
        <h1 className="ios-nav__title">Passwords</h1>
        <SearchBar />
      </div>
      <div className="ios-content">
        <EntryList onEdit={handleEdit} onDelete={handleDelete} />
      </div>
    </div>
  );
}
