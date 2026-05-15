// src/hooks/useAuthRole.ts
import { useEffect, useState } from 'react';
import { getAuth, onIdTokenChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase-config';

export type Role = 'admin' | 'garcom' | 'setor' | 'super_admin';
type RoleInfo = { role?: Role; admin?: boolean; super_admin?: boolean };

export function useAuthRole() {
  const [user, setUser] = useState<any | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getAuth();
    let unsubUserDoc: (() => void) | undefined;

    const unsubAuth = onIdTokenChanged(auth, async (u) => {
      // limpa qualquer listener anterior
      if (unsubUserDoc) { unsubUserDoc(); unsubUserDoc = undefined; }

      setUser(u);
      setRole(null);

      if (!u) {
        setLoading(false);
        return;
      }

      setLoading(true);

      // 1) tenta custom claims primeiro
      try {
        const token = await u.getIdTokenResult(true);
        const claims = token.claims as RoleInfo;

        if (claims.role) {
          setRole(claims.role);
          setLoading(false);
          return;
        }

        if (claims.admin === true) {
          setRole('admin');
          setLoading(false);
          return;
        }
      } catch (e) {
        console.warn('Falha ao ler custom claims:', e);
      }

      // 2) fallback: observa users/{uid} em tempo real
      const ref = doc(db, 'users', u.uid);
      unsubUserDoc = onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as RoleInfo & Record<string, any>;
            const r: Role | null =
              (data.role as Role | undefined) ?? (data.admin ? 'admin' : null);
            setRole(r);
          } else {
            setRole(null);
          }
          setLoading(false);
        },
        (err) => {
          console.error('onSnapshot(users/{uid})', err);
          setRole(null);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
    };
  }, []);

  return { user, role, isAdmin: role === 'admin' || role === 'super_admin', loading };
}
