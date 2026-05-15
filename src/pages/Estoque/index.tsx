import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  CardMedia,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  Alert,
  TextField,
  Typography,
  Chip,
  Grid,
} from "@mui/material";
import { Add, Delete, Edit, Image as ImageIcon, WarningAmber } from "@mui/icons-material";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
  Timestamp,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "../../../firebase-config";

const RED = "#b71c1c";
const RED_DARK = "#7f0000";
const BROWN = "#4e342e";
const BEIGE = "#fff5f2";

type Categoria = {
  id: string;
  name: string; // se na sua base for "nome", troque aqui e onde exibe
  description?: string;
  imageUrl?: string;
  sectorId?: string;
};

type Uom = "UN" | "g" | "ml";

type EstoqueItem = {
  id?: string;
  nome: string;
  descricao: string;
  categoriaId: string;
  imagem?: string;         // URL (opcional)
  uomBase: Uom;            // UN | g | ml
  currentQty: number;      // saldo atual
  minQty?: number;         // opcional (alerta de baixo estoque)
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

export default function Estoque() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [itens, setItens] = useState<EstoqueItem[]>([]);

  // filtros
  const [busca, setBusca] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState<string>("");

  // modal form
  const [open, setOpen] = useState(false);
  const [editando, setEditando] = useState<EstoqueItem | null>(null);
  const [formNome, setFormNome] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formCategoriaId, setFormCategoriaId] = useState("");
  const [formUom, setFormUom] = useState<Uom>("UN");
  const [formCurrentQty, setFormCurrentQty] = useState<string>("0");
  const [formMinQty, setFormMinQty] = useState<string>("");
  const [formFile, setFormFile] = useState<File | null>(null);
  const [formPreview, setFormPreview] = useState<string>("");

  // snackbar
  const [toast, setToast] = useState<{ open: boolean; msg: string; type: "success" | "error" }>({
    open: false,
    msg: "",
    type: "success",
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const catsSnap = await getDocs(collection(db, "categories"));
      const cats: Categoria[] = catsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setCategorias(cats);

      const estSnap = await getDocs(collection(db, "estoque"));
      const list: EstoqueItem[] = estSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setItens(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const itensFiltrados = useMemo(() => {
    return itens.filter((i) => {
      const byText =
        i.nome.toLowerCase().includes(busca.toLowerCase()) ||
        i.descricao.toLowerCase().includes(busca.toLowerCase());
      const byCat = !filtroCategoria || i.categoriaId === filtroCategoria;
      return byText && byCat;
    });
  }, [itens, busca, filtroCategoria]);

  const abrirNovo = () => {
    setEditando(null);
    setFormNome("");
    setFormDescricao("");
    setFormCategoriaId("");
    setFormUom("UN");
    setFormCurrentQty("0");
    setFormMinQty("");
    setFormFile(null);
    setFormPreview("");
    setOpen(true);
  };

  const abrirEditar = (item: EstoqueItem) => {
    setEditando(item);
    setFormNome(item.nome);
    setFormDescricao(item.descricao);
    setFormCategoriaId(item.categoriaId);
    setFormUom((item.uomBase as Uom) || "UN");
    setFormCurrentQty(String(item.currentQty ?? 0));
    setFormMinQty(item.minQty != null ? String(item.minQty) : "");
    setFormFile(null);
    setFormPreview(item.imagem || "");
    setOpen(true);
  };

  const salvar = async () => {
    // validação básica
    const nome = formNome.trim();
    const descricao = formDescricao.trim();
    const categoriaId = formCategoriaId;
    const uomBase = formUom;
    const currentQty = Number(formCurrentQty);
    const minQty = formMinQty === "" ? 0 : Number(formMinQty);

    if (!nome || !descricao || !categoriaId || !uomBase) {
      setToast({ open: true, msg: "Preencha nome, descrição, categoria e unidade.", type: "error" });
      return;
    }
    if (Number.isNaN(currentQty) || currentQty < 0) {
      setToast({ open: true, msg: "Quantidade atual inválida.", type: "error" });
      return;
    }
    if (minQty != null && (Number.isNaN(minQty) || minQty < 0)) {
      setToast({ open: true, msg: "Estoque mínimo inválido.", type: "error" });
      return;
    }

    setSaving(true);
    try {
      let imageUrl = formPreview;

      if (formFile) {
        const path = `estoque/${Date.now()}-${formFile.name}`;
        const storageRef = ref(storage, path);
        await uploadBytes(storageRef, formFile);
        imageUrl = await getDownloadURL(storageRef);
      }

      const payload: Omit<EstoqueItem, "id"> = {
        nome,
        descricao,
        categoriaId,
        uomBase,
        currentQty,
        minQty,
        imagem: imageUrl || "",
        updatedAt: serverTimestamp() as unknown as Timestamp,
      };

      if (editando?.id) {
        await updateDoc(doc(db, "estoque", editando.id), payload);
        setToast({ open: true, msg: "Item atualizado.", type: "success" });
      } else {
        await addDoc(collection(db, "estoque"), { ...payload, createdAt: serverTimestamp() });
        setToast({ open: true, msg: "Item cadastrado.", type: "success" });
      }

      setOpen(false);
      await loadAll();
    } catch (e) {
      console.error(e);
      setToast({ open: true, msg: "Erro ao salvar item.", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const excluir = async (id?: string) => {
    if (!id) return;
    if (!confirm("Excluir este item do estoque?")) return;
    try {
      await deleteDoc(doc(db, "estoque", id));
      setToast({ open: true, msg: "Item excluído.", type: "success" });
      await loadAll();
    } catch (e) {
      console.error(e);
      setToast({ open: true, msg: "Erro ao excluir item.", type: "error" });
    }
  };

  const estoqueBaixo = (item: EstoqueItem) =>
    item.minQty != null && item.currentQty <= item.minQty;

  return (
    <Box>
      {/* Header */}
      <Box display="flex" gap={1} alignItems="center" justifyContent="space-between" mb={3}>
        <Typography variant="h4" fontWeight="800" sx={{ color: RED }}>
          Estoque
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={abrirNovo}
          sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK }, borderRadius: 1.5, px: 2.5, py: 1 }}
        >
          Novo item
        </Button>
      </Box>

      {/* Filtros */}
      <Box
        display="flex"
        gap={1.5}
        flexWrap="wrap"
        mb={3}
        sx={{ p: 1.5, bgcolor: BEIGE, borderRadius: 2, border: "1px solid #f1e0dc" }}
      >
        <TextField
          label="Buscar por nome/descrição"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          size="small"
          sx={{ minWidth: 260 }}
        />
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel>Categoria</InputLabel>
          <Select
            label="Categoria"
            value={filtroCategoria}
            onChange={(e) => setFiltroCategoria(String(e.target.value))}
          >
            <MenuItem value="">
              <em>Todas</em>
            </MenuItem>
            {categorias.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {/* Lista */}
      {loading ? (
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      ) : itensFiltrados.length === 0 ? (
        <Typography color="text.secondary">Nenhum item encontrado.</Typography>
      ) : (
        <Grid container spacing={2}>
          {itensFiltrados.map((item) => {
            const cat = categorias.find((c) => c.id === item.categoriaId);
            const isLow = estoqueBaixo(item);

            return (
              <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                <Card
                  sx={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    borderRadius: 2,
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    transition: "transform .15s ease, box-shadow .15s ease, border-color .15s ease",
                    border: `1px solid ${isLow ? "#ffcc80" : "#eee"}`,
                    "&:hover": {
                      transform: "translateY(-3px)",
                      boxShadow: "0 8px 22px rgba(0,0,0,0.15)",
                    },
                  }}
                >
                  <Box sx={{ height: 164, bgcolor: "#f7f7f7", overflow: "hidden", borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
                    {item.imagem ? (
                      <CardMedia
                        component="img"
                        image={item.imagem}
                        alt={item.nome}
                        sx={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <Box sx={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "text.secondary" }}>
                        <ImageIcon />
                      </Box>
                    )}
                  </Box>

                  <CardContent sx={{ flexGrow: 1 }}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5} gap={1}>
                      <Typography fontWeight="700" noWrap title={item.nome} sx={{ color: BROWN }}>
                        {item.nome}
                      </Typography>
                      <Chip
                        label={`${item.currentQty} ${item.uomBase}`}
                        size="small"
                        color={isLow ? "warning" : "default"}
                        icon={isLow ? <WarningAmber fontSize="small" /> : undefined}
                        sx={{
                          "& .MuiChip-label": { fontWeight: 700 },
                          bgcolor: isLow ? "warning.light" : undefined,
                        }}
                      />
                    </Box>

                    <Typography variant="body2" color="text.secondary" noWrap title={item.descricao}>
                      {item.descricao}
                    </Typography>

                    <Typography variant="caption" color="text.secondary">
                      {cat ? `Categoria: ${cat.name}` : "Sem categoria"}
                    </Typography>

                    {isLow && (
                      <Typography variant="caption" color="warning.main" display="block" mt={0.5} fontWeight={700}>
                        Estoque baixo {item.minQty != null ? `(mín.: ${item.minQty})` : ""}.
                      </Typography>
                    )}
                  </CardContent>

                  <CardActions sx={{ justifyContent: "space-between", px: 2, pb: 2 }}>
                    <Button startIcon={<Edit />} onClick={() => abrirEditar(item)} sx={{ color: BROWN }}>
                      Editar
                    </Button>
                    <Button color="error" startIcon={<Delete />} onClick={() => excluir(item.id)}>
                      Excluir
                    </Button>
                  </CardActions>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* Modal de Cadastro/Edição */}
      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontSize: "1.5rem", fontWeight: 800, color: RED }}>
          {editando ? "Editar item" : "Novo item"}
        </DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="Nome"
            value={formNome}
            onChange={(e) => setFormNome(e.target.value)}
            margin="dense"
          />
          <TextField
            fullWidth
            label="Descrição"
            value={formDescricao}
            onChange={(e) => setFormDescricao(e.target.value)}
            margin="dense"
            multiline
            minRows={2}
          />

          <FormControl fullWidth margin="dense">
            <InputLabel>Categoria</InputLabel>
            <Select
              label="Categoria"
              value={formCategoriaId}
              onChange={(e) => setFormCategoriaId(String(e.target.value))}
            >
              {categorias.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Box display="flex" gap={1} mt={1} flexWrap="wrap">
            <FormControl sx={{ minWidth: 160 }}>
              <InputLabel>Unidade</InputLabel>
              <Select
                label="Unidade"
                value={formUom}
                onChange={(e) => setFormUom(e.target.value as Uom)}
              >
                <MenuItem value="UN">Unidade (UN)</MenuItem>
                <MenuItem value="g">Gramas (g)</MenuItem>
                <MenuItem value="ml">Mililitros (ml)</MenuItem>
              </Select>
            </FormControl>

            <TextField
              label="Quantidade atual"
              type="number"
              value={formCurrentQty}
              onChange={(e) => setFormCurrentQty(e.target.value)}
              inputProps={{ min: 0, step: "0.01" }}
            />

            <TextField
              label="Estoque mínimo (opcional)"
              type="number"
              value={formMinQty}
              onChange={(e) => setFormMinQty(e.target.value)}
              inputProps={{ min: 0, step: "0.01" }}
            />
          </Box>

          <Box mt={2} display="flex" alignItems="center" gap={2}>
            <Button variant="outlined" component="label">
              Selecionar foto
              <input
                hidden
                accept="image/*"
                type="file"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setFormFile(f);
                  setFormPreview(f ? URL.createObjectURL(f) : "");
                }}
              />
            </Button>
            {formPreview ? (
              <img
                src={formPreview}
                alt="preview"
                style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8 }}
              />
            ) : (
              <Typography variant="caption" color="text.secondary">
                (foto opcional)
              </Typography>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button disabled={saving} onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button variant="contained" onClick={salvar} disabled={saving} sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK } }}>
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={toast.type} variant="filled" sx={{ width: "100%" }}>
          {toast.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
}
