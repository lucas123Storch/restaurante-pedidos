import { useEffect, useState } from "react";
import {
  Box, Button, Card, CardContent, Container, Dialog, DialogActions,
  DialogContent, DialogTitle, Grid, IconButton, MenuItem,
  Select, TextField, Typography, FormControl, InputLabel, CircularProgress,
  Chip, Tooltip
} from "@mui/material";
import { Add, Delete } from "@mui/icons-material";
import {
  collection, getDocs, doc, setDoc, serverTimestamp, query, orderBy
} from "firebase/firestore";
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { db } from "../../../firebase-config";

type Role = "admin" | "garcom" | "setor";

interface UserRow {
  id: string; // uid
  name?: string;
  email?: string;
  role?: Role;
  sectorId?: string | null;
  createdAt?: any;
}

interface Sector {
  id: string;
  name: string;
  description?: string;
}

/** Inicializa (ou retorna) um app secundário só para criar usuários sem mexer na sessão atual */
function getSecondaryAuth(): ReturnType<typeof getAuth> {
  const name = "secondary-app-for-user-creation";
  let secondary: FirebaseApp | undefined = getApps().find(a => a.name === name);
  if (!secondary) {
    // importa a mesma config do seu firebase-config (dependendo de como exportou)
    // Se no seu firebase-config você exporta o objeto "firebaseConfig", importe e use aqui.
    // Exemplo:
    // import { firebaseConfig } from "../../firebase-config";
    // secondary = initializeApp(firebaseConfig, name);

    // Caso seu firebase-config já execute initializeApp, pegue a config do app default:
    const defaultApp = getApps()[0];
    const options = defaultApp?.options;
    secondary = initializeApp(options, name);
  }
  return getAuth(secondary);
}

export default function Usuarios() {
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [sectors, setSectors] = useState<Sector[]>([]);
  const [loadingSectors, setLoadingSectors] = useState(true);

  // form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [role, setRole] = useState<Role>("garcom");
  const [sectorId, setSectorId] = useState<string>("");

  const roleNeedsSector = role === "setor";

  // carrega users (apenas Firestore)
  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const snap = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc")));
        const rows: UserRow[] = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        setUsers(rows);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // carrega sectors
  useEffect(() => {
    (async () => {
      setLoadingSectors(true);
      try {
        const snap = await getDocs(collection(db, "sectors"));
        const rows: Sector[] = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        rows.sort((a, b) => a.name.localeCompare(b.name));
        setSectors(rows);
      } finally {
        setLoadingSectors(false);
      }
    })();
  }, []);

  const resetForm = () => {
    setName("");
    setEmail("");
    setPwd("");
    setRole("garcom");
    setSectorId("");
  };

  const handleCreate = async () => {
    if (!name.trim() || !email.trim() || !pwd) {
      alert("Preencha nome, e-mail e senha.");
      return;
    }
    if (roleNeedsSector && !sectorId) {
      alert("Selecione o setor para a role 'setor'.");
      return;
    }

    try {
      const auth2 = getSecondaryAuth();

      // 1) cria usuário no Auth (no app secundário)
      const cred = await createUserWithEmailAndPassword(auth2, email.trim(), pwd);
      const uid = cred.user.uid;

      // 2) cria documento em users/{uid}
      await setDoc(doc(db, "users", uid), {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        sectorId: roleNeedsSector ? sectorId : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // opcional: sair do app secundário (só por limpeza)
      try { await signOut(auth2); } catch {}

      // feedback local: adiciona na lista sem precisar recarregar tudo
      setUsers(prev => [
        {
          id: uid,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          sectorId: roleNeedsSector ? sectorId : null,
          createdAt: new Date(), // só pra exibir; o real é serverTimestamp
        },
        ...prev,
      ]);

      setOpen(false);
      resetForm();
    } catch (e: any) {
      console.error(e);
      alert(e?.message ?? "Erro ao criar usuário.");
    }
  };

  return (
    <Container sx={{ py: 3 }}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Typography variant="h4" fontWeight={800}>Usuários</Typography>
        <Button variant="contained" startIcon={<Add />} onClick={() => setOpen(true)}>
          Novo usuário
        </Button>
      </Box>

      {loading ? (
        <Box display="flex" justifyContent="center" mt={4}><CircularProgress /></Box>
      ) : users.length === 0 ? (
        <Box textAlign="center" py={6} sx={{ bgcolor: "#fff5f2", borderRadius: 2, border: "1px dashed #f1e0dc" }}>
          <Typography variant="h6" fontWeight={700} sx={{ color: "#4e342e", mb: 1 }}>
            Nenhum usuário
          </Typography>
          <Typography color="text.secondary">Clique em “Novo usuário” para cadastrar.</Typography>
        </Box>
      ) : (
        <Grid container spacing={2}>
          {users.map(u => (
            <Grid key={u.id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
              <Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
                <CardContent sx={{ display: "flex", flexDirection: "column", gap: 1, flexGrow: 1 }}>
                  <Box display="flex" alignItems="center" justifyContent="space-between">
                    <Typography variant="h6" fontWeight={800}>{u.name ?? "Sem nome"}</Typography>
                    <Chip size="small" label={u.role ?? "-"} />
                  </Box>
                  <Typography variant="body2" color="text.secondary">{u.email}</Typography>
                  {u.role === "setor" && (
                    <Typography variant="body2" color="text.secondary">SectorID: {u.sectorId ?? "-"}</Typography>
                  )}
                  <Box sx={{ flexGrow: 1 }} />
                  <Box display="flex" justifyContent="flex-end">
                    <Tooltip title="(exemplo) remover/desativar">
                      <span>
                        <IconButton disabled><Delete /></IconButton>
                      </span>
                    </Tooltip>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Dialog de criação */}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Novo usuário</DialogTitle>
        <DialogContent dividers>
          <Box display="grid" gridTemplateColumns="1fr" gap={2} mt={1}>
            <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
            <TextField label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <TextField label="Senha" type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} />

            <FormControl>
              <InputLabel id="role-label">Perfil</InputLabel>
              <Select
                labelId="role-label"
                label="Perfil"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                <MenuItem value="admin">admin</MenuItem>
                <MenuItem value="garcom">garçom</MenuItem>
                <MenuItem value="setor">setor</MenuItem>
              </Select>
            </FormControl>

            {roleNeedsSector && (
              <FormControl>
                <InputLabel id="sector-label">Setor</InputLabel>
                <Select
                  labelId="sector-label"
                  label="Setor"
                  value={sectorId}
                  onChange={(e) => setSectorId(e.target.value)}
                >
                  {loadingSectors && <MenuItem disabled value="">Carregando...</MenuItem>}
                  {!loadingSectors && sectors.length === 0 && <MenuItem disabled value="">Nenhum setor</MenuItem>}
                  {sectors.map(s => (
                    <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleCreate}>Criar</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
