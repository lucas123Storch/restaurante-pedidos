import {
  AppBar,
  Box,
  CssBaseline,
  Divider,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Toolbar,
  Typography,
  Button,
  IconButton,
  useMediaQuery,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { Link, useNavigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../../firebase-config";

const drawerWidth = 240;

type Role = "admin" | "garcom" | "setor" | "super_admin";

interface NavItem {
  label: string;
  path: string;
  roles: Role[]; // quem pode ver
}

const navItems: NavItem[] = [
  { label: "Dashboard",        path: "/",               roles: ["admin", "super_admin"] },
  { label: "Cardápio",         path: "/cardapio",       roles: ["admin", "super_admin", "garcom"] },
  { label: "Estoque",          path: "/estoque",        roles: ["admin", "super_admin"] },
  { label: "Mesas",            path: "/mesas",          roles: ["admin", "super_admin", "garcom", "setor"] },
  { label: "Pedidos",          path: "/pedidos",        roles: ["admin", "super_admin", "garcom"] },
  { label: "Pedidos Setores",  path: "/pedidos-setor",  roles: ["admin", "super_admin", "garcom", "setor"] },
  { label: "Print Jobs",  path: "/print-jobs",  roles: ["super_admin"] },
  { label: "Relatorios",  path: "/reports",  roles: ["super_admin"] },
  { label: "Históricos de Pedidos",  path: "/pedidos-historicos",  roles: ["super_admin"] },
  { label: "Caixa",            path: "/caixa",          roles: ["admin", "super_admin"] },
  { label: "Usuários",         path: "/usuarios",       roles: ["admin", "super_admin"] },
  { label: "Configurações",    path: "/settings",       roles: ["admin", "super_admin"] },
];

interface Props {
  children: ReactNode;
}

// chave usada no login para persistir o usuário
const USER_KEY = "@app/user";

export default function AdminLayout({ children }: Props) {
  const navigate   = useNavigate();
  const location   = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDesktop  = useMediaQuery("(min-width:900px)");

  // lê a role do usuário persistida no login
  const currentUser = useMemo(() => {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw) as { role: Role; name?: string }; } catch { return null; }
  }, []);
  const role: Role | null = currentUser?.role ?? null;

  const handleLogout = async () => {
    await signOut(auth);
    localStorage.removeItem(USER_KEY);
    navigate("/login");
  };

  const handleDrawerToggle = () => setMobileOpen((prev) => !prev);

  // filtra itens permitidos pra role atual
  const allowedItems = useMemo(() => {
    if (!role) return []; // sem usuário -> nada
    return navItems.filter(item => item.roles.includes(role));
  }, [role]);

  const drawer = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <Toolbar />
      <Divider />
      <List sx={{ flex: 1 }}>
        {allowedItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <ListItem key={item.label} disablePadding>
              <ListItemButton
                component={Link}
                to={item.path}
                selected={active}
                onClick={() => setMobileOpen(false)}
                sx={{
                  "&.Mui-selected": {
                    bgcolor: "#ff7043",
                    color: "white",
                    "& .MuiListItemText-primary": { fontWeight: 700 },
                  },
                  "&:hover": { bgcolor: "#ffccbc" },
                }}
              >
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{ fontWeight: active ? 700 : 500 }}
                />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Button variant="outlined" fullWidth onClick={handleLogout}>
          Sair
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex" }}>
      <CssBaseline />

      {/* AppBar */}
      <AppBar
        component="nav"
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)`, xs: "100%" },
          ml: { md: `${drawerWidth}px` },
          bgcolor: "#b71c1c",
        }}
      >
        <Toolbar sx={{ justifyContent: "space-between" }}>
          {!isDesktop && (
            <IconButton
              color="inherit"
              edge="start"
              aria-label="menu"
              onClick={handleDrawerToggle}
              sx={{ mr: 1, display: { md: "none" } }}
            >
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" noWrap component="div" sx={{ fontWeight: 700 }}>
            {role ? `Painel (${role})` : "Painel"}
          </Typography>

          {isDesktop && (
            <Button
              onClick={handleLogout}
              sx={{
                color: "white",
                border: "1px solid rgba(255,255,255,0.6)",
                "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,0.1)" },
              }}
            >
              Sair
            </Button>
          )}
        </Toolbar>
      </AppBar>

      {/* Sidebar */}
      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }} aria-label="menu lateral">
        {/* Mobile */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", md: "none" },
            "& .MuiDrawer-paper": { boxSizing: "border-box", width: drawerWidth },
          }}
        >
          {drawer}
        </Drawer>

        {/* Desktop */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: "none", md: "block" },
            "& .MuiDrawer-paper": {
              boxSizing: "border-box",
              width: drawerWidth,
              bgcolor: "#fbe9e7",
              color: "#4e342e",
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      {/* Conteúdo */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${drawerWidth}px)`, xs: "100%" },
          minHeight: "100vh",
          backgroundColor: "#f9f9f9",
        }}
      >
        <Toolbar />
        <Box sx={{ p: { xs: 2, md: 3 } }}>{children}</Box>
      </Box>
    </Box>
  );
}
