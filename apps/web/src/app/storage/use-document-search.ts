import { useCallback, useState } from "react";

// Keep a link scoped to its exact row, even when two printed numbers match.
// Typing or clearing the search explicitly returns to the full register.
export function useDocumentSearch() {
  const [{ q, documentId }, set] = useState<{ q: string; documentId?: string }>(
    { q: "" },
  );
  const search = useCallback((q: string) => set({ q }), []);
  const locate = useCallback(
    (id: string, label?: string) =>
      set({ documentId: id, q: label ?? "№ " + id.slice(0, 8) }),
    [],
  );
  return { q, documentId, search, locate };
}
