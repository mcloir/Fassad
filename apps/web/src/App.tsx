import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './routes/Layout';
import { ProjectsPage } from './routes/ProjectsPage';
import { NewProjectPage } from './routes/NewProjectPage';
import { ImportReviewPage } from './routes/ImportReviewPage';
import { ProjectPage } from './routes/ProjectPage';
import { FacadePage } from './routes/FacadePage';
import { SurveyGridPage } from './routes/SurveyGridPage';
import { FormPhotoPage } from './routes/FormPhotoPage';
import { SurveyReviewPage } from './routes/SurveyReviewPage';
import { DxfImportPage } from './routes/DxfImportPage';
import { AreasPage } from './routes/AreasPage';
import { ScenariosPage } from './routes/ScenariosPage';
import { ComparePage } from './routes/ComparePage';
import { MapPage } from './routes/MapPage';
import { QuantitiesPage } from './routes/QuantitiesPage';
import { ProfilePage } from './routes/ProfilePage';
import { ThicknessPage } from './routes/ThicknessPage';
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
          <Route path="projetos/:projectId" element={<ProjectPage />} />
          <Route path="projetos/:projectId/perfil" element={<ProfilePage />} />
          <Route path="projetos/:projectId/fachadas/:facadeId" element={<FacadePage />} />
          <Route
            path="projetos/:projectId/fachadas/:facadeId/levantamento"
            element={<SurveyGridPage />}
          />
          <Route path="projetos/:projectId/fachadas/:facadeId/mapa" element={<MapPage />} />
          <Route path="projetos/:projectId/fachadas/:facadeId/dxf" element={<DxfImportPage />} />
          <Route path="projetos/:projectId/fachadas/:facadeId/areas" element={<AreasPage />} />
          <Route
            path="projetos/:projectId/cenarios/:scenarioId/fachadas/:facadeId/areas"
            element={<AreasPage />}
          />
          <Route path="projetos/:projectId/cenarios" element={<ScenariosPage />} />
          <Route path="projetos/:projectId/comparar" element={<ComparePage />} />
          <Route path="projetos/:projectId/quantitativos" element={<QuantitiesPage />} />
          <Route
            path="projetos/:projectId/fachadas/:facadeId/formulario"
            element={<FormPhotoPage />}
          />
          <Route path="projetos/:projectId/levantamento/conferir" element={<SurveyReviewPage />} />
          <Route path="espessura" element={<ThicknessPage />} />
          <Route path="aparencia" element={<AppearancePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
