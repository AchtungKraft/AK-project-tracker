import './App.css'
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import VisualEditAgent from '@/lib/VisualEditAgent'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';

const PUBLIC_CLIENT_PATHS = ['/clientpage', '/clientscopereport', '/clientprojects', '/clientprojectportal', '/clientfeedbackrequestdetail'];
const isPublicClientPath = (path) => PUBLIC_CLIENT_PATHS.includes(path.toLowerCase().replace(/\/+$/, ''));
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import SignInRequired from '@/components/auth/SignInRequired';
import AuthCheckFailed from '@/components/auth/AuthCheckFailed';
import PurchaseOrders from './pages/PurchaseOrders';
import ProjectPrintView from './pages/ProjectPrintView';
import PersonPrintView from './pages/PersonPrintView';
import BuildKnowledge from './pages/BuildKnowledge';
import ProcedurePage from './pages/ProcedurePage';
import ClientPage from './pages/ClientPage';
import MediaLibrary from './pages/MediaLibrary';
import ProductionBoard from './pages/ProductionBoard';
import TechnicianQueue from './pages/TechnicianQueue';
import Clients from './pages/Clients';
import ClientAccountDetail from './pages/ClientAccountDetail';
import RetainerDetail from './pages/RetainerDetail';
import CustomPartsConfiguration from './pages/CustomPartsConfiguration';
import ClientScopeReport from './pages/ClientScopeReport';
import StorageMobile from './pages/StorageMobile';
import StorageFind from './pages/StorageFind';
import StorageTote from './pages/StorageTote';
import StorageQrRedirect from './pages/StorageQrRedirect';
import StorageStickerPrint from './pages/StorageStickerPrint';
import StorageLocations from './pages/StorageLocations';
import StorageLocation from './pages/StorageLocation';
import StorageLocationQr from './pages/StorageLocationQr';
import StorageRecentlyDeleted from './pages/StorageRecentlyDeleted';

// VendorPOBuilder page removed — vendor PO creation is now inline in GlobalNeedToOrder

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required' && !isPublicClientPath(location.pathname)) {
      return <SignInRequired />;
    } else if (authError.type === 'auth_check_failed' && !isPublicClientPath(location.pathname)) {
      return <AuthCheckFailed />;
    }
  }

  // Internal pages require sign-in; client portal pages stay open (they use share links).
  if (!isAuthenticated && !isPublicClientPath(location.pathname)) {
    return <SignInRequired />;
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/" element={
        <LayoutWrapper currentPageName={mainPageKey}>
          <MainPage />
        </LayoutWrapper>
      } />
      {Object.entries(Pages).map(([path, Page]) => (
        <Route
          key={path}
          path={`/${path.toLowerCase()}`}
          element={
            <LayoutWrapper currentPageName={path}>
              <Page />
            </LayoutWrapper>
          }
        />
      ))}

      <Route path="/projectprintview" element={<ProjectPrintView />} />
      <Route path="/personprintview" element={<PersonPrintView />} />
      <Route path="/clientpage" element={<ClientPage />} />
      <Route path="/clientscopereport" element={<ClientScopeReport />} />
      <Route path="/buildknowledge" element={
        <LayoutWrapper currentPageName="BuildKnowledge">
          <BuildKnowledge />
        </LayoutWrapper>
      } />
      <Route path="/buildknowledge/procedure" element={
        <LayoutWrapper currentPageName="BuildKnowledge">
          <ProcedurePage />
        </LayoutWrapper>
      } />
      <Route path="/purchaseorders" element={
        <LayoutWrapper currentPageName="PurchaseOrders">
          <PurchaseOrders />
        </LayoutWrapper>
      } />
      <Route path="/medialibrary" element={
        <LayoutWrapper currentPageName="MediaLibrary">
          <MediaLibrary />
        </LayoutWrapper>
      } />
      <Route path="/productionboard" element={
        <LayoutWrapper currentPageName="ProductionBoard">
          <ProductionBoard />
        </LayoutWrapper>
      } />
      <Route path="/technicianqueue" element={
        <LayoutWrapper currentPageName="TechnicianQueue">
          <TechnicianQueue />
        </LayoutWrapper>
      } />

      <Route path="/clients" element={
        <LayoutWrapper currentPageName="Clients">
          <Clients />
        </LayoutWrapper>
      } />
      <Route path="/clientaccount" element={
        <LayoutWrapper currentPageName="ClientAccountDetail">
          <ClientAccountDetail />
        </LayoutWrapper>
      } />

      <Route path="/custompartsconfiguration" element={<LayoutWrapper currentPageName="CustomPartsConfiguration"><CustomPartsConfiguration /></LayoutWrapper>} />
      <Route path="/retainer" element={
        <LayoutWrapper currentPageName="RetainerDetail">
          <RetainerDetail />
        </LayoutWrapper>
      } />

      <Route path="/storage" element={<LayoutWrapper currentPageName="StorageMobile"><StorageMobile /></LayoutWrapper>} />
      <Route path="/storage/find" element={<LayoutWrapper currentPageName="StorageMobile"><StorageFind /></LayoutWrapper>} />
      <Route path="/storage/tote" element={<LayoutWrapper currentPageName="StorageMobile"><StorageTote /></LayoutWrapper>} />
      <Route path="/storage/print" element={<StorageStickerPrint />} />
      <Route path="/storage/locations" element={<LayoutWrapper currentPageName="StorageMobile"><StorageLocations /></LayoutWrapper>} />
      <Route path="/storage/location" element={<LayoutWrapper currentPageName="StorageMobile"><StorageLocation /></LayoutWrapper>} />
      <Route path="/storage/deleted" element={<LayoutWrapper currentPageName="StorageMobile"><StorageRecentlyDeleted /></LayoutWrapper>} />
      <Route path="/sl/:id" element={<LayoutWrapper currentPageName="StorageMobile"><StorageLocationQr /></LayoutWrapper>} />
      <Route path="/st/:token" element={<LayoutWrapper currentPageName="StorageMobile"><StorageQrRedirect /></LayoutWrapper>} />

      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <NavigationTracker />
          <AuthenticatedApp />
        </Router>
        <Toaster />
        <VisualEditAgent />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App