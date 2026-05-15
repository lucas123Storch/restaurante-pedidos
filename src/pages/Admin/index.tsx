// src/pages/Admin.tsx
import { useState } from 'react';
import {
  Box,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import TablesTab from './components/TablesTab';
import SectorsTab from './components/SectorsTab';
import CategoriesTab from './components/CategoriesTab';

export default function Admin() {
  const [activeTab, setActiveTab] = useState(0);

  const handleChange = (_: any, newValue: number) => {
    setActiveTab(newValue);
  };

  return (
    <Box p={3}>
      <Typography variant="h4" fontWeight="bold" mb={3}>
        Administração
      </Typography>

      <Tabs value={activeTab} onChange={handleChange}>
        <Tab label="Mesas" />
        <Tab label="Setores" />
        <Tab label="Categorias" />
      </Tabs>

      <Box mt={4}>
        {activeTab === 0 && <TablesTab />}
        {activeTab === 1 && <SectorsTab />}
        {activeTab === 2 && <CategoriesTab />}
      </Box>
    </Box>
  );
}
