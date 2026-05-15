// src/hooks/useCurrentUser.ts
import { useMemo } from 'react';

const USER_KEY = "@app/user";

export type CurrentUser = {
  uid: string;
  email?: string | null;
  name?: string;
  role: 'admin' | 'garcom' | 'setor';
  sectorId?: string | null;
} | null;

export function useCurrentUser(): CurrentUser {
  return useMemo(() => {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, []);
}

// helper para logout
export function clearCurrentUser() {
  localStorage.removeItem(USER_KEY);
}
