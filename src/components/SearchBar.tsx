import { useVault } from '../context/VaultContext';

// Persistent search input that dispatches filter queries to VaultContext
export default function SearchBar() {
  const { setSearchQuery } = useVault();

  return (
    <input
      className="search-input"
      type="search"
      placeholder="Search entries…"
      onChange={(e) => setSearchQuery(e.target.value)}
    />
  );
}
