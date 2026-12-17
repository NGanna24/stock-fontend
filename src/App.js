// App.js
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard/Dashboard";
import Produits from "./pages/Produits/Produits";
import Categories from "./pages/Categories/Categories";
import Fournisseurs from "./pages/Approvisionnement/Fournisseurs/Fournisseurs";
import CommandesAchats from "./pages/Approvisionnement/Commandes/CommandesAchats";
import Entrees from "./pages/Stock/Entrees/Entrees";
import Sorties from "./pages/Stock/Sorties/Sorties";
import Ventes from "./pages/Ventes/Ventes";
import LoginPage from "./pages/Auth/LoginPage";
import RegisterPage from "./pages/Auth/RegisterPage";
import { AuthContextProvider, useUser } from "./context/AuthContext";
import ForgotPasswordPage from "./pages/Auth/ForgotPasswordPage";
import Modeles from "./pages/Model/Modeles";
import Marques from "./pages/Marques/Marques";
import Unites from "./pages/Unites/Unites";
import Receptions from "./pages/Approvisionnement/Receptions/Receptions";
import RetoursFournisseurs from "./pages/RetoursFournisseurs/RetoursFournisseurs";
import Paiements from "./pages/Paiements/Paiements";
import Factures from "./pages/Factures/Factures";
import RetoursClients from "./pages/RetoursClients/RetoursClients";
import Mouvements from "./pages/Mouvements/Mouvements";

import Clients from "./pages/Clients/Clients";
import ClientDetail from "./pages/Clients/ClientDetail";
import RapportVentes from "./pages/Rapports/RapportVentes/RapportVentes";
import RapportAchats from "./pages/Rapports/RapportAchats/RapportAchats";
import RapportStocks from "./pages/Rapports/RapportStocks/RapportStocks";
import BeneficesMarges from "./pages/BeneficesMarges/BeneficesMarges";
import Alertes from "./pages/Alertes/Alertes";
import Recettes from "./pages/Recettes/Recettes";
import MonMagasin from "./pages/Magasin/MonMagasin";
import Employes from "./pages/Employes/Employes";
import RolesPermissions from "./pages/RolesPermissions/RolesPermissions";

import ProtectedRouteByRole from "./components/ProtectedRouteByRole";
import AssistantAchat from "./pages/AssistantAchat/AssistantAchat";
import Inventaires from "./pages/Inventaires/Inventaires";
import Emplacements from "./pages/Emplacements/Emplacements";
import ComptesFournisseurs from "./pages/ComptesFournisseurs/ComptesFournisseurs";
import InventaireDetail from "./pages/Inventaires/InventaireDetail";
import MonProfil from "./pages/Profil/MonProfil";
import Parametres from "./pages/Parametres/Parametres";
import SuperAdminLayout from "./layouts/SuperAdminLayout";
// Console Super Admin : 5 pages (Aujourd'hui, Patrons, Argent, Croissance, Journal) + Réglages et Mon compte
import Utilisateurs from "./pages/SuperAdmin/Utilisateurs/Utilisateurs";
import AujourdhuiSA from "./pages/SuperAdmin/Console/Aujourdhui";
import FichePatronSA from "./pages/SuperAdmin/Console/FichePatron";
import ArgentSA from "./pages/SuperAdmin/Console/Argent";
import CroissanceSA from "./pages/SuperAdmin/Console/Croissance";
import JournalSA from "./pages/SuperAdmin/Console/Journal";
import ReglagesSA from "./pages/SuperAdmin/Console/Reglages";
import MonCompteSA from "./pages/SuperAdmin/Console/MonCompte";
import MessagesSA from "./pages/SuperAdmin/Console/Messages";
import { Vers, VersFichePatron, VersFicheMagasin } from "./pages/SuperAdmin/Console/commun";
import { SuperAdminAuthProvider } from "./context/SuperAdminAuthContext";
import SuperAdminLogin from "./pages/SuperAdmin/Auth/SuperAdminLogin";
import SuperAdminRegister from "./pages/SuperAdmin/Auth/SuperAdminRegister";
import SuperAdminRoute from "./pages/SuperAdminRoute";
import Entrepot from "./pages/Entrepot/Entrepot";
import Transferts from "./pages/Transferts/Transferts";
import Depenses from "./pages/Depenses/Depenses";
import Caisse from "./pages/Caisse/Caisse";
import Journal from "./pages/Journal/Journal";
import Relances from "./pages/Relances/Relances";
import ProduitsDemandes from "./pages/ProduitsDemandes/ProduitsDemandes";
import Rappels from "./pages/Rappels/Rappels";

// ==================== COMPOSANTS UTILITAIRES ====================

// Écran de chargement
const LoadingScreen = () => (
    <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '18px',
        color: '#666'
    }}>
        <div>Chargement...</div>
    </div>
);

// Protection : connecté
const ProtectedRoute = ({ children }) => {
    const { isAuthenticated, isInitialized } = useUser();

    if (!isInitialized) return <LoadingScreen />;
    if (!isAuthenticated) return <Navigate to="/login" replace />;

    return children;
};

// Redirection racine → /{slug}/dashboard
const RedirectToDashboard = () => {
    const { user, isAuthenticated, isInitialized } = useUser();

    if (!isInitialized) return <LoadingScreen />;
    if (!isAuthenticated) return <Navigate to="/login" replace />;

    return <Navigate to={`/${user?.slug}/dashboard`} replace />;
};

// Redirection d'une route sans slug → avec slug
const RedirectWithSlug = () => {
    const { user, isAuthenticated, isInitialized } = useUser();

    if (!isInitialized) return <LoadingScreen />;
    if (!isAuthenticated) return <Navigate to="/login" replace />;

    const path = window.location.pathname;
    return <Navigate to={`/${user?.slug}${path}`} replace />;
};

// ==================== APP CONTENT ====================
function AppContent() {
    return ( 
        <BrowserRouter>
            <Routes>
                {/* ==================== SUPER ADMIN — AUTH (PUBLIC) ==================== */}
<Route path="/super-admin/login" element={<SuperAdminLogin />} />
<Route path="/super-admin/register" element={<SuperAdminRegister />} />

{/* ==================== ROUTES SUPER ADMIN (PROTÉGÉES) ==================== */}
<Route
    path="/super-admin"
    element={
        <SuperAdminRoute>
            <SuperAdminLayout />
        </SuperAdminRoute>
    }
>
    <Route index element={<Navigate to="aujourdhui" replace />} />
    <Route path="aujourdhui"    element={<AujourdhuiSA />} />
    <Route path="patrons"       element={<Utilisateurs />} />
    <Route path="patrons/:id"   element={<FichePatronSA />} />
    <Route path="argent"        element={<ArgentSA />} />
    <Route path="croissance"    element={<CroissanceSA />} />
    <Route path="journal"       element={<JournalSA />} />
    <Route path="messages"      element={<MessagesSA />} />
    <Route path="reglages"      element={<ReglagesSA />} />
    <Route path="compte"        element={<MonCompteSA />} />

    {/* Anciennes adresses : redirigées vers les nouvelles pages (les liens enregistrés marchent encore) */}
    <Route path="dashboard"        element={<Vers to="/super-admin/aujourdhui" />} />
    <Route path="alertes"          element={<Vers to="/super-admin/aujourdhui" />} />
    <Route path="utilisateurs"     element={<Vers to="/super-admin/patrons" />} />
    <Route path="utilisateurs/:id" element={<VersFichePatron />} />
    <Route path="magasins"         element={<Vers to="/super-admin/patrons" />} />
    <Route path="magasins/:id"     element={<VersFicheMagasin />} />
    <Route path="carte"            element={<Vers to="/super-admin/patrons" extra={{ vue: 'carte' }} />} />
    <Route path="abonnements"      element={<Vers to="/super-admin/argent" />} />
    <Route path="revenus"          element={<Vers to="/super-admin/argent" extra={{ onglet: 'revenus' }} />} />
    <Route path="rapports"         element={<Vers to="/super-admin/argent" extra={{ onglet: 'rapports' }} />} />
    <Route path="statistiques"     element={<Vers to="/super-admin/croissance" />} />
    <Route path="activite"         element={<Vers to="/super-admin/journal" />} />
    <Route path="audit"            element={<Vers to="/super-admin/journal" extra={{ onglet: 'console' }} />} />
    <Route path="securite"         element={<Vers to="/super-admin/journal" extra={{ onglet: 'connexions' }} />} />
    <Route path="parametres"       element={<Vers to="/super-admin/reglages" />} />
</Route>

          
                
                {/* ==================== ROUTES PUBLIQUES ==================== */}
                
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                {/* Redirection racine */}
                <Route path="/" element={<RedirectToDashboard />} />
                <Route path="/dashboard" element={<RedirectWithSlug />} />
                

                {/* ==================== ROUTES PROTÉGÉES ==================== */}
                <Route
                    path="/:slug"
                    element={
                        <ProtectedRoute>
                            <DashboardLayout />
                        </ProtectedRoute>
                    }
                >


                    <Route
                        path="assistant-achat"
                        element={
                            <ProtectedRouteByRole itemId="commandes-achat">
                                <AssistantAchat />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                    path="mon-profil"
                    element={<MonProfil />}  
                    />
                    {/* Paramètres : ouverts à tous les rôles (réglages de l'ordinateur) */}
                    <Route path="parametres" element={<Parametres />} />
                    <Route index element={<Dashboard />} />

                    {/* ---------- Toujours accessible (connecté) ---------- */}
                    <Route path="dashboard" element={<Dashboard />} />
                    <Route path="alertes" element={<Alertes />} />

                    {/* ---------- Accessibles à tous les rôles connectés ---------- */}
                    <Route
                        path="produits"
                        element={
                            <ProtectedRouteByRole itemId="produits">
                                <Produits />
                            </ProtectedRouteByRole>
                        }
                    />

                    {/* ---------- VENTES ---------- */}
                    <Route
                        path="clients"
                        element={
                            <ProtectedRouteByRole itemId="clients">
                                <Clients />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="clients/:telephone"
                        element={
                            <ProtectedRouteByRole itemId="clients">
                                <ClientDetail />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="commandes-clients"
                        element={
                            <ProtectedRouteByRole itemId="commandes-clients">
                                <Ventes />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="ventes"
                        element={
                            <ProtectedRouteByRole itemId="commandes-clients">
                                <Ventes />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="factures"
                        element={
                            <ProtectedRouteByRole itemId="factures">
                                <Factures />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="recettes"
                        element={
                            <ProtectedRouteByRole itemId="recettes">
                                <Recettes />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="rappels"
                        element={
                            <ProtectedRouteByRole itemId="rappels">
                                <Rappels />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="produits-demandes"
                        element={
                            <ProtectedRouteByRole itemId="produits-demandes">
                                <ProduitsDemandes />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="relances"
                        element={
                            <ProtectedRouteByRole itemId="relances">
                                <Relances />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="journal"
                        element={
                            <ProtectedRouteByRole itemId="journal">
                                <Journal />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="caisse"
                        element={
                            <ProtectedRouteByRole itemId="caisse">
                                <Caisse />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="depenses"
                        element={
                            <ProtectedRouteByRole itemId="depenses">
                                <Depenses />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="retours-clients"
                        element={
                            <ProtectedRouteByRole itemId="retours-clients">
                                <RetoursClients />
                            </ProtectedRouteByRole>
                        }
                    />


                    {/* ---------- CATALOGUE & STOCK ---------- */}
                    <Route
                        path="categories"
                        element={
                            <ProtectedRouteByRole itemId="categories">
                                <Categories />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="marques"
                        element={
                            <ProtectedRouteByRole itemId="marques">
                                <Marques />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="modeles"
                        element={
                            <ProtectedRouteByRole itemId="modeles">
                                <Modeles />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="unites"
                        element={
                            <ProtectedRouteByRole itemId="unites">
                                <Unites />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="mouvements"
                        element={
                            <ProtectedRouteByRole itemId="mouvements">
                                <Mouvements />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="emplacements"
                        element={
                            <ProtectedRouteByRole itemId="emplacements">
                                <Emplacements />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="inventaires"
                        element={
                            <ProtectedRouteByRole itemId="inventaires">
                                <Inventaires />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="inventaires/:id"
                        element={
                            <ProtectedRouteByRole itemId="inventaires">
                                <InventaireDetail />
                            </ProtectedRouteByRole>
                        }
                    />

                    {/* ---------- APPROVISIONNEMENT ---------- */}
                    <Route
                        path="fournisseurs"
                        element={
                            <ProtectedRouteByRole itemId="fournisseurs">
                                <Fournisseurs />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="commandes-achat"
                        element={
                            <ProtectedRouteByRole itemId="commandes-achat">
                                <CommandesAchats />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="comptes-fournisseurs"
                        element={
                            <ProtectedRouteByRole itemId="comptes-fournisseurs">
                                <ComptesFournisseurs />
                            </ProtectedRouteByRole>
                        }
                    />
                    {/* Dettes fournisseurs est maintenant l'onglet « Commandes » des comptes fournisseurs */}
                    <Route path="dettes-fournisseurs" element={<Navigate to="../comptes-fournisseurs" replace />} />
                    <Route
                        path="receptions"
                        element={
                            <ProtectedRouteByRole itemId="receptions">
                                <Receptions />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="retours-fournisseurs"
                        element={
                            <ProtectedRouteByRole itemId="retours-fournisseurs">
                                <RetoursFournisseurs />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route path="entrepot"     element={<Entrepot />} />
                    <Route
                        path="transferts"
                        element={
                            <ProtectedRouteByRole itemId="transferts">
                                <Transferts />
                            </ProtectedRouteByRole>
                        }
                    />
                   
                    <Route
                        path="entrees"
                        element={
                            <ProtectedRouteByRole itemId="inventaires">
                                <Entrees />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="sorties"
                        element={
                            <ProtectedRouteByRole itemId="inventaires">
                                <Sorties />
                            </ProtectedRouteByRole>
                        }
                    />

                    {/* ---------- RAPPORTS ---------- */}
                    <Route
                        path="rapport-ventes"
                        element={
                            <ProtectedRouteByRole itemId="rapport-ventes">
                                <RapportVentes />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="rapport-achats"
                        element={
                            <ProtectedRouteByRole itemId="rapport-achats">
                                <RapportAchats />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="rapport-stocks"
                        element={
                            <ProtectedRouteByRole itemId="rapport-stocks">
                                <RapportStocks />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="benefices"
                        element={
                            <ProtectedRouteByRole itemId="benefices">
                                <BeneficesMarges />
                            </ProtectedRouteByRole>
                        }
                    />

                    {/* ---------- ADMINISTRATION (admin uniquement) ---------- */}
                    <Route
                        path="mon-magasin"
                        element={
                            <ProtectedRouteByRole itemId="mon-magasin">
                                <MonMagasin />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="employes"
                        element={
                            <ProtectedRouteByRole itemId="employes">
                                <Employes />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="roles-permissions"
                        element={
                            <ProtectedRouteByRole itemId="roles-permissions" proprietaire>
                                <RolesPermissions />
                            </ProtectedRouteByRole>
                        }
                    />
                    <Route
                        path="paiements"
                        element={
                            <ProtectedRouteByRole itemId="paiements">
                                <Paiements />
                            </ProtectedRouteByRole>
                        }
                    />

                    {/* Autres routes admin à brancher plus tard :
                        - utilisateurs → /utilisateurs
                        - roles → /roles
                        - parametres → /parametres
                    */}
                </Route>

                {/* ==================== 404 ==================== */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

// ==================== APP ====================
function App() {
    return (
        <AuthContextProvider>
            <SuperAdminAuthProvider>
                 <AppContent />
            </SuperAdminAuthProvider>
        </AuthContextProvider>
    );
}

export default App;