import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  Modal,
  TextField,
  Typography,
} from '@mui/material';
import { Add, Delete, Edit } from '@mui/icons-material';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
} from 'firebase/firestore';
import { db } from '../../../../firebase-config';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';

type TableItem = {
  id: string;
  number: number;
};

export default function TablesTab() {
  const [items, setItems] = useState<TableItem[]>([]);
  const [open, setOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [current, setCurrent] = useState<TableItem | null>(null);
  const [number, setNumber] = useState<number>(0);

  const loadData = async () => {
    const snapshot = await getDocs(collection(db, 'mesas'));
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
      await updateDoc(doc(db, 'mesas', current.id), {
        number,
      });
    } else {
      await addDoc(collection(db, 'mesas'), {
        number,
      });
    }
    setOpen(false);
    setCurrent(null);
    setNumber(0);
    await loadData();
  };

  const handleEdit = (item: TableItem) => {
    setCurrent(item);
    setNumber(item.number);
    setIsEditing(true);
    setOpen(true);
  };

  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, 'mesas', id));
    await loadData();
  };

  const columns: GridColDef[] = [
    { field: 'number', headerName: 'Mesa Nº', flex: 1 },
    {
      field: 'actions',
      headerName: 'Ações',
      sortable: false,
      width: 120,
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
            setNumber(0);
            setOpen(true);
          }}
        >
          Nova Mesa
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
          width={300}
          borderRadius={2}
          mx="auto"
          mt="15vh"
        >
          <Typography mb={2} variant="h6" fontWeight="bold">
            {isEditing ? 'Editar Mesa' : 'Nova Mesa'}
          </Typography>
          <TextField
            type="number"
            label="Número"
            fullWidth
            value={number}
            onChange={(e) => setNumber(Number(e.target.value))}
          />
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
