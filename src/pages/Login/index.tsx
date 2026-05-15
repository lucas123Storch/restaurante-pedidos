import { useState } from "react";
import {
  Container, TextField, Button, Typography, Box, Alert, Paper,
} from "@mui/material";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../../../firebase-config";
import { useNavigate } from "react-router-dom";
import type { UserDoc } from "../../types/auth"; // ajuste o caminho

const USER_KEY = "@app/user"; // onde vamos persistir

export default function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async () => {
    setError("");
    setLoading(true);
    try {
      // 1) autentica
      const userCred = await signInWithEmailAndPassword(auth, email.trim(), senha);
      const userId = userCred.user.uid;

      // 2) busca doc em users/{uid}
      const snap = await getDoc(doc(db, "users", userId));
      if (!snap.exists()) {
        setError("Usuário não cadastrado no sistema.");
        return;
      }

      const data = snap.data() as UserDoc;

      // validações básicas
      if (!data.role) {
        setError("Usuário sem perfil (role) definido. Contate o administrador.");
        return;
      }
      if (data.isActive === false) {
        setError("Usuário inativo.");
        return;
      }

      // 3) persiste localmente (use localStorage para manter após refresh)
      localStorage.setItem(
        USER_KEY,
        JSON.stringify({
          uid: userId,
          email: userCred.user.email,
          name: data.name ?? "",
          role: data.role,
          sectorId: data.sectorId ?? null,
        })
      );

      // 4) redireciona (opcional: com base na role)
      // if (data.role === 'setor') navigate('/setor');
      // else if (data.role === 'garcom') navigate('/mesas');
      // else navigate('/');
      navigate("/");

    } catch (err: any) {
      setError(err?.message || "Erro ao fazer login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container maxWidth="sm">
      <Paper elevation={4} sx={{ padding: 4, mt: 10 }}>
        <Typography variant="h5" mb={2}>
          Login - Churrascaria
        </Typography>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <TextField
          fullWidth
          label="E-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          margin="normal"
          autoComplete="username"
        />
        <TextField
          fullWidth
          label="Senha"
          type="password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          margin="normal"
          autoComplete="current-password"
          onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
        />

        <Box mt={2}>
          <Button variant="contained" fullWidth onClick={handleLogin} disabled={loading}>
            {loading ? "Entrando..." : "Entrar"}
          </Button>
        </Box>
      </Paper>
    </Container>
  );
}
