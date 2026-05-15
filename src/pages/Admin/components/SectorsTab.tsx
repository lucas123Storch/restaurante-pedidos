import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  Modal,
  TextField,
  Typography,
} from '@mui/material';
import { Add, Edit, Delete } from '@mui/icons-material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
} from 'firebase/firestore';
import { db } from '../../../../firebase-config';

type SectorItem = {
  id: string;
  name: string;
  description: string;
};

export default function SectorsTab() {
  const [items, setItems] = useState<SectorItem[]>([]);
  const [open, setOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [current, setCurrent] = useState<SectorItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const loadData = async () => {
    const snapshot = await getDocs(collection(db, 'sectors'));
    const data = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as any),
    }));
    setItems(data);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async () => {
    if (isEditing && current) {
      await updateDoc(doc(db, 'sectors', current.id), {
        name,
        description,
      });
    } else {
      await addDoc(collection(db, 'sectors'), {
        name,
        description,
      });
    }
    setOpen(false);
    setCurrent(null);
    setName('');
    setDescription('');
    loadData();
  };

  const handleEdit = (item: SectorItem) => {
    setIsEditing(true);
    setCurrent(item);
    setName(item.name);
    setDescription(item.description);
    setOpen(true);
  };

  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, 'sectors', id));
    loadData();
  };

  const columns: GridColDef[] = [
    { field: 'name', headerName: 'Nome', flex: 1 },
    { field: 'description', headerName: 'Descrição', flex: 2 },
    {
      field: 'actions',
      headerName: 'Ações',
      width: 120,
      sortable: false,
      renderCell: (params) => (
        <>
          <IconButton onClick={() => handleEdit(params.row)}>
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
            setOpen(true);
          }}
        >
          Novo Setor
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
          width={350}
          borderRadius={2}
          mx="auto"
          mt="15vh"
        >
          <Typography variant="h6" fontWeight="bold" mb={2}>
            {isEditing ? 'Editar Setor' : 'Novo Setor'}
          </Typography>

          <TextField
            label="Nome"
            fullWidth
            margin="dense"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Descrição"
            fullWidth
            margin="dense"
            multiline
            minRows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <Box display="flex" justifyContent="flex-end" mt={2}>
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
