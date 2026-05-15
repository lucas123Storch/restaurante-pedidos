import {
  Box,
  Button,
  Card,
  CardContent,
  CardMedia,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  TextField,
  Typography,
  FormControl,
  InputLabel,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";
import { db, storage } from "../../../firebase-config";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";

/** ===== Tipos ===== */
type Uom = "UN" | "g" | "ml";

interface Ingredient {
  estoqueItemId: string; // id do item em /estoque
  qtyPerUnit: number;    // consumo por 1 unidade vendida
  uom: Uom;              // deve bater com uomBase do estoque
}

interface ItemCardapio {
  id?: string;
  nome: string;
  descricao: string;
  preco: number;
  imagem: string;
  sectorId: string;
  ingredients?: Ingredient[];
}

interface Sector {
  id: string;
  name: string;
}

interface EstoqueItem {
  id: string;
  nome: string;
  uomBase: Uom;
}

/** ===== Cores ===== */
const RED = "#b71c1c";
const RED_DARK = "#7f0000";
const BROWN = "#4e342e";

export default function Cardapio() {
  const [itens, setItens] = useState<ItemCardapio[]>([]);
  const [loading, setLoading] = useState(false);

  const [sectors, setSectors] = useState<Sector[]>([]);
  const [estoque, setEstoque] = useState<EstoqueItem[]>([]);

  // modal de novo item
  const [open, setOpen] = useState(false);

  // edição
  const PASSCODE = "1030";
  const [editAuth, setEditAuth] = useState<{
    open: boolean;
    itemId: string | null;
    senha: string;
    working: boolean;
    error?: string;
  }>({ open: false, itemId: null, senha: "", working: false });

  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);


  const [form, setForm] = useState<ItemCardapio>({
    nome: "",
    descricao: "",
    preco: 0,
    imagem: "",
    sectorId: "",
    ingredients: [],
  });
  const [imagemFile, setImagemFile] = useState<File | null>(null);

  /** ===== Fetch ===== */
  const fetchSectors = async () => {
    const snap = await getDocs(collection(db, "sectors"));
    const data: Sector[] = [];
    snap.forEach((d) => data.push({ id: d.id, ...(d.data() as any) }));
    setSectors(data);
  };

  const fetchItens = async () => {
    const querySnapshot = await getDocs(collection(db, "cardapio"));
    const data: ItemCardapio[] = [];
    querySnapshot.forEach((docSnap) => {
      data.push({ id: docSnap.id, ...docSnap.data() } as ItemCardapio);
    });
    setItens(data);
  };

  const fetchEstoque = async () => {
    const snap = await getDocs(collection(db, "estoque"));
    const list: EstoqueItem[] = snap.docs.map((d) => {
      const v = d.data() as any;
      return { id: d.id, nome: v.nome, uomBase: (v.uomBase as Uom) || "UN" };
    });
    setEstoque(list);
  };

  useEffect(() => {
    fetchItens();
    fetchSectors();
    fetchEstoque();
  }, []);

  /** ===== Handlers: adicionar novo item ===== */
  // const handleAdd = async () => {
  //   if (!form.nome || !form.descricao || !form.preco || !form.sectorId || !imagemFile) return;

  //   // força ter pelo menos um ingrediente válido
  //   const ingredients = (form.ingredients || []).filter(
  //     (ing) =>
  //       ing.estoqueItemId &&
  //       !Number.isNaN(ing.qtyPerUnit) &&
  //       ing.qtyPerUnit > 0
  //   );
  //   if (ingredients.length === 0) {
  //     alert("Adicione pelo menos um ingrediente com quantidade > 0.");
  //     return;
  //   }

  //   setLoading(true);
  //   try {
  //     // const imgRef = ref(storage, `cardapio/${Date.now()}-${imagemFile.name}`);
  //     debugger
  //     // await uploadBytes(imgRef, imagemFile);
  //     // const downloadURL = await getDownloadURL(imgRef);

  //     await addDoc(collection(db, "cardapio"), {
  //       nome: form.nome,
  //       descricao: form.descricao,
  //       preco: Number(form.preco),
  //       imagem: "",
  //       sectorId: form.sectorId,
  //       ingredients,
  //     });

  //     // reset
  //     setForm({
  //       nome: "",
  //       descricao: "",
  //       preco: 0,
  //       imagem: "",
  //       sectorId: "",
  //       ingredients: [],
  //     });
  //     setImagemFile(null);
  //     setOpen(false);
  //     fetchItens();
  //   } catch (error) {
  //     debugger

  //     console.error("Erro ao cadastrar item:", error);
  //   } finally {
  //     setLoading(false);
  //   }
  // };

  const handleAdd = async () => {
    if (!form.nome || !form.descricao || !form.preco || !form.sectorId || !form.imagem) return;

    const ingredients = (form.ingredients || []).filter(
      (ing) =>
        ing.estoqueItemId &&
        !Number.isNaN(ing.qtyPerUnit) &&
        ing.qtyPerUnit > 0
    );
    if (ingredients.length === 0) {
      alert("Adicione pelo menos um ingrediente com quantidade > 0.");
      return;
    }

    setLoading(true);
    try {
      await addDoc(collection(db, "cardapio"), {
        nome: form.nome,
        descricao: form.descricao,
        preco: Number(form.preco),
        imagem: form.imagem, // 👈 usa a URL direto
        sectorId: form.sectorId,
        ingredients,
      });

      // reset
      setForm({
        nome: "",
        descricao: "",
        preco: 0,
        imagem: "",
        sectorId: "",
        ingredients: [],
      });
      setOpen(false);
      fetchItens();
    } catch (error) {
      console.error("Erro ao cadastrar item:", error);
    } finally {
      setLoading(false);
    }
  };


  const handleDelete = async (id: string) => {
    const confirm = window.confirm(
      "Tem certeza que deseja remover este item do cardápio?"
    );
    if (!confirm) return;

    try {
      setLoading(true);
      await deleteDoc(doc(db, "cardapio", id));

      // atualiza estado local sem precisar refazer fetch
      setItens((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      console.error("Erro ao remover item do cardápio:", err);
      alert("Erro ao remover item. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  /** ===== Handlers: ingredientes no formulário ===== */
  const addIngredientRow = () => {
    setForm((f) => ({
      ...f,
      ingredients: [
        ...(f.ingredients || []),
        { estoqueItemId: "", qtyPerUnit: 1, uom: "UN" },
      ],
    }));
  };

  const updateIngredient = (idx: number, patch: Partial<Ingredient>) => {
    setForm((f) => {
      const arr = [...(f.ingredients || [])];
      arr[idx] = { ...arr[idx], ...patch };
      return { ...f, ingredients: arr };
    });
  };

  const removeIngredient = (idx: number) => {
    setForm((f) => {
      const arr = [...(f.ingredients || [])];
      arr.splice(idx, 1);
      return { ...f, ingredients: arr };
    });
  };

  /** ===== Edição ===== */

  // quando clica "Editar" no card -> abre diálogo de senha
  const askEdit = (itemId: string) => {
    setEditAuth({
      open: true,
      itemId,
      senha: "",
      working: false,
      error: "",
    });
  };

  const closeEditAuth = () => {
    setEditAuth({
      open: false,
      itemId: null,
      senha: "",
      working: false,
      error: "",
    });
  };

  // valida senha e abre modal de edição já preenchido
  const confirmEditAuth = async () => {
    if ((editAuth.senha || "") !== PASSCODE) {
      setEditAuth((s) => ({ ...s, error: "Senha inválida." }));
      return;
    }

    const item = itens.find((i) => i.id === editAuth.itemId);
    if (!item) {
      setEditAuth((s) => ({ ...s, error: "Item não encontrado." }));
      return;
    }

    // carrega dados atuais no form
    setForm({
      nome: item.nome,
      descricao: item.descricao,
      preco: item.preco,
      imagem: item.imagem,
      sectorId: item.sectorId,
      ingredients: item.ingredients || [],
    });
    setImagemFile(null);
    setEditingId(item.id || null);

    // fecha auth e abre editor
    setEditAuth({
      open: false,
      itemId: null,
      senha: "",
      working: false,
      error: "",
    });
    setEditOpen(true);
  };

  // salva edição no Firestore
  const handleSaveEdit = async () => {
    if (!editingId) return;
    if (!form.nome || !form.descricao || !form.preco || !form.sectorId) return;

    const ingredients = (form.ingredients || []).filter(
      (ing) =>
        ing.estoqueItemId &&
        !Number.isNaN(ing.qtyPerUnit) &&
        ing.qtyPerUnit > 0
    );
    if (ingredients.length === 0) {
      alert("Adicione pelo menos um ingrediente com quantidade > 0.");
      return;
    }

    setLoading(true);
    try {
      // se escolheu nova imagem, sobe e troca URL
      let finalImageURL = form.imagem || "";
      if (imagemFile) {
        const imgRef = ref(storage, `cardapio/${Date.now()}-${imagemFile.name}`);
        await uploadBytes(imgRef, imagemFile);
        finalImageURL = await getDownloadURL(imgRef);
      }

      await updateDoc(doc(db, "cardapio", editingId), {
        nome: form.nome,
        descricao: form.descricao,
        preco: Number(form.preco),
        imagem: finalImageURL,
        sectorId: form.sectorId,
        ingredients,
      });

      // limpa estado de edição
      setEditOpen(false);
      setEditingId(null);
      setForm({
        nome: "",
        descricao: "",
        preco: 0,
        imagem: "",
        sectorId: "",
        ingredients: [],
      });
      setImagemFile(null);

      fetchItens();
    } catch (err) {
      console.error("Erro ao atualizar item:", err);
    } finally {
      setLoading(false);
    }
  };

  /** ===== Agrupamento por setor ===== */
  const groupedBySector = sectors.map((sector) => ({
    ...sector,
    itens: itens.filter((i) => i.sectorId === sector.id),
  }));

  return (
    <Container>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mt={2}>
        <Typography variant="h4" fontWeight="bold" sx={{ color: RED }}>
          Cardápio
        </Typography>
        <Button
          variant="contained"
          onClick={() => {
            // reset form antes de abrir "Novo Item"
            setForm({
              nome: "",
              descricao: "",
              preco: 0,
              imagem: "",
              sectorId: "",
              ingredients: [],
            });
            setImagemFile(null);
            setOpen(true);
          }}
          sx={{
            bgcolor: RED,
            "&:hover": { bgcolor: RED_DARK },
            borderRadius: "8px",
            px: 3,
            py: 1,
            fontWeight: "bold",
          }}
        >
          Novo Item
        </Button>
      </Box>

      {/* Listagem */}
      {groupedBySector.map((g) => (
        <Box key={g.id} mt={4}>
          <Typography variant="h5" fontWeight="bold" mb={2} sx={{ color: BROWN }}>
            {g.name}
          </Typography>
          <Grid container spacing={2}>
            {g.itens.map((item) => (
              <Grid key={item.id} size={{ xs: 12, md: 4, sm: 6, lg: 3 }}>
                <Card
                  sx={{
                    borderRadius: "12px",
                    boxShadow: "0 3px 8px rgba(0,0,0,0.15)",
                    transition: "transform 0.2s, box-shadow 0.2s",
                    "&:hover": {
                      transform: "translateY(-4px)",
                      boxShadow: "0 6px 14px rgba(0,0,0,0.25)",
                    },
                  }}
                >
                  <Box
                    sx={{
                      width: "100%",
                      height: 180,
                      overflow: "hidden",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: "#f9f9f9",
                      borderTopLeftRadius: "12px",
                      borderTopRightRadius: "12px",
                    }}
                  >
                    <CardMedia
                      component="img"
                      image={item.imagem || "https://via.placeholder.com/400x300"}
                      alt={item.nome}
                      sx={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </Box>
                  <CardContent>
                    <Typography variant="h6" fontWeight="600">
                      {item.nome}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ minHeight: 40 }}
                    >
                      {item.descricao}
                    </Typography>
                    <Typography fontWeight="bold" mt={1} sx={{ color: RED }}>
                      R$ {item.preco.toFixed(2)}
                    </Typography>

                    {/* Botão Editar */}
                    <Box mt={2} display="flex" justifyContent="flex-end">
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => askEdit(item.id!)}
                        sx={{
                          textTransform: "none",
                          borderColor: RED,
                          color: RED,
                          "&:hover": { borderColor: RED_DARK, color: RED_DARK },
                        }}
                      >
                        Editar
                      </Button>

                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        onClick={() => handleDelete(item.id!)}
                        sx={{
                          textTransform: "none",
                          ml: 1,
                        }}
                        disabled={loading}
                      >
                        Remover
                      </Button>
                    </Box>

                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>
      ))}

      {/* Modal NOVO Item */}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontSize: "1.5rem", fontWeight: "bold", color: RED }}>
          Novo Item do Cardápio
        </DialogTitle>
        <DialogContent>
          {/* Campos básicos */}
          <TextField
            fullWidth
            label="Nome"
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
            margin="dense"
          />
          <TextField
            fullWidth
            label="Descrição"
            value={form.descricao}
            onChange={(e) => setForm({ ...form, descricao: e.target.value })}
            margin="dense"
            multiline
            minRows={2}
          />
          <TextField
            fullWidth
            label="Preço"
            type="number"
            value={form.preco}
            onChange={(e) =>
              setForm({ ...form, preco: parseFloat(e.target.value) || 0 })
            }
            margin="dense"
          />

          <FormControl fullWidth margin="dense">
            <InputLabel>Setor</InputLabel>
            <Select
              label="Setor"
              value={form.sectorId}
              onChange={(e) =>
                setForm({ ...form, sectorId: e.target.value as string })
              }
              displayEmpty
            >
              <MenuItem value="">
                <em>Selecione um setor</em>
              </MenuItem>
              {sectors.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Upload imagem */}
          {/* <Button variant="outlined" component="label" sx={{ mt: 1 }}>
            Selecionar Imagem
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setImagemFile(e.target.files[0]);
                }
              }}
            />
          </Button> */}
          {/* {imagemFile && (
            <Typography variant="body2" mt={1}>
              Imagem: {imagemFile.name}
            </Typography>
          )} */}

          <TextField
            fullWidth
            label="Imagem (URL)"
            value={form.imagem}
            onChange={(e) => setForm({ ...form, imagem: e.target.value })}
            margin="dense"
            helperText="Cole aqui a URL da imagem do prato"
          />


          {/* Ingredientes */}
          <Box mt={3}>
            <Typography
              variant="subtitle1"
              fontWeight={800}
              sx={{ color: BROWN }}
            >
              Ingredientes (baixa de estoque)
            </Typography>

            {(form.ingredients ?? []).map((ing, idx) => {
              const estoqueItem = estoque.find(
                (e) => e.id === ing.estoqueItemId
              );
              const uom = estoqueItem?.uomBase || ing.uom;

              return (
                <Grid
                  key={idx}
                  container
                  spacing={1}
                  alignItems="center"
                  mt={0.5}
                >
                  <Grid size={{ xs: 12, md: 6 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Item de estoque</InputLabel>
                      <Select
                        label="Item de estoque"
                        value={ing.estoqueItemId}
                        onChange={(e) => {
                          const sel = estoque.find(
                            (x) => x.id === e.target.value
                          );
                          updateIngredient(idx, {
                            estoqueItemId: e.target.value as string,
                            uom: (sel?.uomBase as Uom) || "UN",
                          });
                        }}
                      >
                        {estoque.map((e) => (
                          <MenuItem key={e.id} value={e.id}>
                            {e.nome} ({e.uomBase})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid size={{ xs: 8, md: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Quant. por unidade"
                      value={ing.qtyPerUnit}
                      inputProps={{ min: 0, step: "0.01" }}
                      onChange={(e) =>
                        updateIngredient(idx, {
                          qtyPerUnit: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 4, md: 1 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="UOM"
                      value={uom}
                      disabled
                    />
                  </Grid>

                  <Grid size={{ xs: 12, md: 1 }}>
                    <Button
                      color="error"
                      onClick={() => removeIngredient(idx)}
                      variant="outlined"
                      fullWidth
                      sx={{ minWidth: 0 }}
                    >
                      Remover
                    </Button>
                  </Grid>
                </Grid>
              );
            })}

            <Box mt={1}>
              <Button variant="outlined" onClick={addIngredientRow}>
                Adicionar ingrediente
              </Button>
            </Box>
          </Box>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancelar</Button>
          <Button
            variant="contained"
            onClick={handleAdd}
            disabled={loading}
            sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK } }}
          >
            {loading ? "Salvando..." : "Adicionar"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal EDITAR Item */}
      <Dialog
        open={editOpen}
        onClose={() => {
          if (!loading) setEditOpen(false);
        }}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle
          sx={{ fontSize: "1.5rem", fontWeight: "bold", color: RED }}
        >
          Editar Item do Cardápio
        </DialogTitle>
        <DialogContent>
          {/* mesmos campos do modal de novo item, mas usando form já preenchido */}
          <TextField
            fullWidth
            label="Nome"
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
            margin="dense"
          />
          <TextField
            fullWidth
            label="Descrição"
            value={form.descricao}
            onChange={(e) => setForm({ ...form, descricao: e.target.value })}
            margin="dense"
            multiline
            minRows={2}
          />
          <TextField
            fullWidth
            label="Preço"
            type="number"
            value={form.preco}
            onChange={(e) =>
              setForm({ ...form, preco: parseFloat(e.target.value) || 0 })
            }
            margin="dense"
          />

          <FormControl fullWidth margin="dense">
            <InputLabel>Setor</InputLabel>
            <Select
              label="Setor"
              value={form.sectorId}
              onChange={(e) =>
                setForm({ ...form, sectorId: e.target.value as string })
              }
              displayEmpty
            >
              <MenuItem value="">
                <em>Selecione um setor</em>
              </MenuItem>
              {sectors.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Upload nova imagem (opcional) */}
          <Button variant="outlined" component="label" sx={{ mt: 1 }}>
            {form.imagem ? "Trocar imagem" : "Selecionar imagem"}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setImagemFile(e.target.files[0]);
                }
              }}
            />
          </Button>
          {imagemFile ? (
            <Typography variant="body2" mt={1}>
              Nova imagem: {imagemFile.name}
            </Typography>
          ) : form.imagem ? (
            <Typography variant="body2" mt={1}>
              Imagem atual já definida
            </Typography>
          ) : null}

          {/* Ingredientes */}
          <Box mt={3}>
            <Typography
              variant="subtitle1"
              fontWeight={800}
              sx={{ color: BROWN }}
            >
              Ingredientes (baixa de estoque)
            </Typography>

            {(form.ingredients ?? []).map((ing, idx) => {
              const estoqueItem = estoque.find(
                (e) => e.id === ing.estoqueItemId
              );
              const uom = estoqueItem?.uomBase || ing.uom;

              return (
                <Grid
                  key={idx}
                  container
                  spacing={1}
                  alignItems="center"
                  mt={0.5}
                >
                  <Grid size={{ xs: 12, md: 6 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Item de estoque</InputLabel>
                      <Select
                        label="Item de estoque"
                        value={ing.estoqueItemId}
                        onChange={(e) => {
                          const sel = estoque.find(
                            (x) => x.id === e.target.value
                          );
                          updateIngredient(idx, {
                            estoqueItemId: e.target.value as string,
                            uom: (sel?.uomBase as Uom) || "UN",
                          });
                        }}
                      >
                        {estoque.map((e) => (
                          <MenuItem key={e.id} value={e.id}>
                            {e.nome} ({e.uomBase})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid size={{ xs: 8, md: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Quant. por unidade"
                      value={ing.qtyPerUnit}
                      inputProps={{ min: 0, step: "0.01" }}
                      onChange={(e) =>
                        updateIngredient(idx, {
                          qtyPerUnit: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 4, md: 1 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="UOM"
                      value={uom}
                      disabled
                    />
                  </Grid>

                  <Grid size={{ xs: 12, md: 1 }}>
                    <Button
                      color="error"
                      onClick={() => removeIngredient(idx)}
                      variant="outlined"
                      fullWidth
                      sx={{ minWidth: 0 }}
                    >
                      Remover
                    </Button>
                  </Grid>
                </Grid>
              );
            })}

            <Box mt={1}>
              <Button variant="outlined" onClick={addIngredientRow}>
                Adicionar ingrediente
              </Button>
            </Box>
          </Box>
        </DialogContent>

        <DialogActions>
          <Button
            onClick={() => {
              if (!loading) setEditOpen(false);
            }}
          >
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveEdit}
            disabled={loading}
            sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK } }}
          >
            {loading ? "Salvando..." : "Salvar alterações"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal de senha pra editar */}
      <Dialog
        open={editAuth.open}
        onClose={editAuth.working ? undefined : closeEditAuth}
      >
        <DialogTitle>Autorização</DialogTitle>
        <DialogContent>
          <Typography variant="body2" mb={1.5}>
            Digite a senha para editar este item.
          </Typography>
          <TextField
            autoFocus
            type="password"
            label="Senha"
            fullWidth
            value={editAuth.senha}
            onChange={(e) =>
              setEditAuth((s) => ({
                ...s,
                senha: e.target.value,
                error: "",
              }))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") confirmEditAuth();
            }}
            disabled={editAuth.working}
            error={!!editAuth.error}
            helperText={editAuth.error || " "}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeEditAuth} disabled={editAuth.working}>
            Fechar
          </Button>
          <Button
            variant="contained"
            onClick={confirmEditAuth}
            disabled={editAuth.working}
          >
            {editAuth.working ? "Verificando..." : "Confirmar"}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
