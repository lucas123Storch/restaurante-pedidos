// hooks/useUserRole.ts
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../../firebase-config";

type Role = "admin" | "garcom" | null;

export function useUserRole(externalUserId?: string) {
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRole = async () => {
      let uid = externalUserId;
      if (!uid) {
        if (!auth.currentUser) {
          setError("Usuário não autenticado");
          setLoading(false);
          return;
        }
        uid = auth.currentUser.uid;
      }

      try {
        const userDocRef = doc(db, "users", uid);
        const userSnap = await getDoc(userDocRef);
        if (!userSnap.exists()) {
          setError("Perfil de usuário não encontrado");
          setLoading(false);
          return;
        }
        const data = userSnap.data();
        const r = data?.role;
        
        if (r === "admin" || r === "garcom") {
          setRole(r);
        } else {
          setRole(null);
          setError("Role inválida");
        }
      } catch (e) {
        console.error("Erro ao buscar role:", e);
        setError("Erro ao buscar role");
      } finally {
        setLoading(false);
      }
    };

    fetchRole();
  }, [externalUserId]);

  return { role, loading, error };
}
