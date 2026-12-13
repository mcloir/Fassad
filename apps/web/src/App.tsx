import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './routes/Layout';
import { ProjectsPage } from './routes/ProjectsPage';
import { NewProjectPage } from './routes/NewProjectPage';
import { ImportReviewPage } from './routes/ImportReviewPage';
import { ProjectLayout, LegacyRedirect } from './routes/ProjectLayout';
import {
  DashboardTab,
  DecisionTab,
  FormsTab,
  GeometryTab,
  ImportTab,
  ManageTab,
  ReportsTab,
} from './routes/ProjectTabs';
import { FacadePage } from './routes/FacadePage';
import { SurveyGridPage } from './routes/SurveyGridPage';
import { FormPhotoPage } from './routes/FormPhotoPage';
import { SurveyReviewPage } from './routes/SurveyReviewPage';
import { DxfImportPage } from './routes/DxfImportPage';
import { ModelImportPage } from './routes/ModelImportPage';
import { AreasPage } from './routes/AreasPage';
import { ScenariosPage } from './routes/ScenariosPage';
import { ComparePage } from './routes/ComparePage';
import { MapPage } from './routes/MapPage';
import { ProfilePage } from './routes/ProfilePage';
import { AppearancePage } from './routes/AppearancePage';
import { Card, Empty, PageHeader } from './ui/kit';

function NotFound() {
  return (
    <>
      <PageHeader title="Página não encontrada" back="/" />
      <Card>
        <Empty>Este endereço não existe no Fassad.</Empty>
      </Card>
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<ProjectsPage />} />
          <Route path="projetos/novo" element={<NewProjectPage />} />
          <Route path="importar" element={<ImportReviewPage />} />
          <Route path="projetos/:projectId" element={<ProjectLayout />}>
            <Route index element={<DashboardTab />} />
            <Route path="importar" element={<ImportTab />} />
            <Route path="importar/dxf/:facadeId" element={<DxfImportPage />} />
            <Route path="importar/modelo/:facadeId" element={<ModelImportPage />} />
            <Route path="geometria" element={<GeometryTab />} />
            <Route path="geometria/:facadeId" element={<FacadePage />} />
            <Route path="formularios" element={<FormsTab />} />
            <Route path="formularios/conferir" element={<SurveyReviewPage />} />
            <Route path="formularios/:facadeId/grade" element={<SurveyGridPage />} />
            <Route path="formularios/:facadeId/foto" element={<FormPhotoPage />} />
            <Route path="decisao" element={<DecisionTab />} />
            <Route path="decisao/:facadeId" element={<MapPage />} />
            <Route path="decisao/areas/:facadeId" element={<AreasPage />} />
            <Route path="decisao/cenarios" element={<ScenariosPage />} />
            <Route path="decisao/cenarios/:scenarioId/areas/:facadeId" element={<AreasPage />} />
            <Route path="decisao/comparar" element={<ComparePage />} />
            <Route path="relatorios" element={<ReportsTab />} />
            <Route path="parametros" element={<ProfilePage />} />
            <Route path="projeto" element={<ManageTab />} />
            <Route path="*" element={<LegacyRedirect notFound={<NotFound />} />} />
          </Route>
          <Route path="aparencia" element={<AppearancePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
