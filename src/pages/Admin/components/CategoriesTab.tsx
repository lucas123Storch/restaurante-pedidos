import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Modal,
  TextField,
  Typography,
  IconButton,
  Select,
  MenuItem,
  InputLabel,
  FormControl,
} from '@mui/material';
import { Add, Delete, Edit } from '@mui/icons-material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { db } from '../../../../firebase-config';

type CategoryItem = {
  id: string;
  name: string;
  description: string;
  sectorId: string;
  imageUrl?: string;
};

export default function CategoriesTab() {
  const [items, setItems] = useState<CategoryItem[]>([]);
  const [sectors, setSectors] = useState<any[]>([]);

  const [open, setOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [current, setCurrent] = useState<CategoryItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sectorId, setSectorId] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);

  const loadData = async () => {
    const catSnap = await getDocs(collection(db, 'categories'));
    const cats = catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
    setItems(cats);

    const sectorSnap = await getDocs(collection(db, 'sectors'));
    const sects = sectorSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
    setSectors(sects);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async () => {
    const payload: any = {
      name,
      description,
      sectorId,
    };

    if (imageUrl) {
      payload.imageUrl = imageUrl;
    }

    if (isEditing && current) {
      await updateDoc(doc(db, 'categories', current.id), payload);
    } else {
      await addDoc(collection(db, 'categories'), payload);
    }

    setOpen(false);
    setCurrent(null);
    setName('');
    setDescription('');
    setImageUrl(undefined);
    setSectorId('');
    await loadData();
  };

  const handleEdit = (item: CategoryItem) => {
    setIsEditing(true);
    setCurrent(item);
    setName(item.name);
    setDescription(item.description);
    setSectorId(item.sectorId);
    setImageUrl(item.imageUrl);
    setOpen(true);
  };

  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, 'categories', id));
    await loadData();
  };

  const columns: GridColDef[] = [
    { field: 'name', headerName: 'Nome', flex: 1 },
    {
      field: 'sectorId',
      headerName: 'Setor',
      flex: 1,
      valueGetter: (params: any) =>
        sectors.find((s) => s.id === params.value)?.name || '--',
    },
    { field: 'description', headerName: 'Descrição', flex: 2 },
    {
      field: 'imageUrl',
      headerName: 'Imagem',
      width: 80,
      renderCell: (params) =>
        params.value ? <img src={params.value} alt="" width={40} /> : '-',
    },
    {
      field: 'actions',
      headerName: 'Ações',
      width: 120,
      sortable: false,
      renderCell: (params) => (
        <>
          <IconButton onClick={() => handleEdit(params.row as CategoryItem)}>
            <Edit />
          </IconButton>
          <IconButton onClick={() => handleDelete(params.row.id)}>
            <Delete />
          </IconButton>
        </>
      ),
    },
  ];

  return (
    <Box>
      <Box display="flex" justifyContent="flex-end" mb={2}>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => {
            setIsEditing(false);
            setCurrent(null);
            setName('');
            setDescription('');
            setSectorId('');
            setImageUrl(undefined);
            setOpen(true);
          }}
        >
          Nova Categoria
        </Button>
      </Box>

      <DataGrid
        autoHeight
        rows={items}
        columns={columns}
        pageSizeOptions={[5, 10, 20]}
      />

      <Modal open={open} onClose={() => setOpen(false)}>
        <Box
          p={3}
          bgcolor="#fff"
          width={400}
          borderRadius={2}
          mx="auto"
          mt="10vh"
        >
          <Typography variant="h6" mb={2} fontWeight="bold">
            {isEditing ? 'Editar Categoria' : 'Nova Categoria'}
          </Typography>

          <TextField
            label="Nome"
            fullWidth
            margin="dense"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <FormControl fullWidth margin="dense">
            <InputLabel>Setor</InputLabel>
            <Select
              label="Setor"
              value={sectorId}
              onChange={(e) => setSectorId(String(e.target.value))}
            >
              {sectors.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            label="Descrição"
            fullWidth
            margin="dense"
            multiline
            minRows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <Box mt={1}>
            <Button variant="outlined" component="label">
              Selecionar imagem
              <input
                hidden
                accept="image/*"
                type="file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const url = URL.createObjectURL(file);
                    setImageUrl(url);
                  }
                }}
              />
            </Button>
            {imageUrl && (
              <img src={imageUrl} alt="" width={60} style={{ marginLeft: 8 }} />
            )}
          </Box>

          <Box mt={2} display="flex" justifyContent="flex-end">
            <Button onClick={() => setOpen(false)} sx={{ mr: 1 }}>
              Cancelar
            </Button>
            <Button variant="contained" onClick={handleSave}>
              Salvar
            </Button>
          </Box>
        </Box>
      </Modal>
    </Box>
  );
}
