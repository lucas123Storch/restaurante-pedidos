import { Routes, Route } from 'react-router-dom'
import Login from './pages/Login'
import AdminLayout from './layouts/AdminLayout'
import Dashboard from './pages/Dashboard'
import Cardapio from './pages/Cardapio'
import Pedidos from './pages/Pedidos'
import Mesas from './pages/Mesas'
import Admin from './pages/Admin'
import Caixa from './pages/Caixa'
import Estoque from './pages/Estoque'
import PedidosPorSetor from './pages/PedidosPorSetor'
import Usuarios from './pages/Usuarios'
import PrintJobsPage from './pages/PrintJobsPage'
import Relatorios from './pages/reports'
import HistoricoMesas from './pages/PedidosHistorico'


export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          // <PrivateRoute>
          <AdminLayout>
            <Dashboard />
          </AdminLayout>
          // </PrivateRoute>
        }
      />

       <Route
        path="/print-jobs"
        element={
          <AdminLayout>
            <PrintJobsPage />
          </AdminLayout>
        }
      />

      <Route
        path="/cardapio"
        element={
          <AdminLayout>
            <Cardapio />
          </AdminLayout>
        }
      />

      <Route
        path="/pedidos"
        element={
          <AdminLayout>
            <Pedidos />
          </AdminLayout>
        }
      />

      <Route
        path="/usuarios"
        element={
          <AdminLayout>
            <Usuarios />
          </AdminLayout>
        }
      />

      <Route
        path="/pedidos-setor"
        element={
          <AdminLayout>
            <PedidosPorSetor />
          </AdminLayout>
        }
      />

      <Route
        path="/mesas"
        element={
          <AdminLayout>
            <Mesas />
          </AdminLayout>
        }
      />


      <Route
        path="/settings"
        element={
          <AdminLayout>
            <Admin />
          </AdminLayout>
        }
      />
      <Route
        path="/caixa"
        element={
          // <PrivateRoute>
          <AdminLayout>
            <Caixa />
          </AdminLayout>
          // </PrivateRoute>
        }
      />

      <Route
        path="/reports"
        element={
          // <PrivateRoute>
          <AdminLayout>
            <Relatorios />
          </AdminLayout>
          // </PrivateRoute>
        }
      />
      <Route
        path="/estoque"
        element={
          // <PrivateRoute>
          <AdminLayout>
            <Estoque />
          </AdminLayout>
          // </PrivateRoute>
        }
      />

      <Route
        path="/pedidos-historicos"
        element={
          // <PrivateRoute>
          <AdminLayout>
            <HistoricoMesas />
          </AdminLayout>
          // </PrivateRoute>
        }
      />
    </Routes>
    /* <Route
      path="/estoque"
      element={
        <PrivateRoute>
          <AdminLayout>
            <Estoque />
          </AdminLayout>
        </PrivateRoute>
      }
    />

    <Route
      path="/caixa"
      element={
        <PrivateRoute>
          <AdminLayout>
            <Caixa />
          </AdminLayout>
        </PrivateRoute>
      }
    />
    <Route
      path="/usuarios"
      element={
        <PrivateRoute>
          <AdminLayout>
            <Usuarios />
          </AdminLayout>
        </PrivateRoute>
      }
    />
    <Route
      path="/notas"
      element={
        <PrivateRoute>
          <AdminLayout>
            <NotasFiscais />
          </AdminLayout>
        </PrivateRoute>
      }
    /> */
  )
}
