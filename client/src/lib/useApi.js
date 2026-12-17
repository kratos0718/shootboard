import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// Loads data for a page: const { data, error, loading, reload } = useApi('/crew').
// Pass null to skip loading (for example, the booking form when creating).
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    // If the path changes before the answer arrives, ignore the old answer.
    let ignore = false;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    api(path)
      .then((data) => !ignore && setState({ data, error: null, loading: false }))
      .catch((error) => !ignore && setState({ data: null, error, loading: false }));
    return () => {
      ignore = true;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
