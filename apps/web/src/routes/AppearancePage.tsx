import { useNavigate } from 'react-router';
import { Button, Card, Columns, Field, PageHeader, Segmented, Select } from '../ui/kit';
import { useTheme } from '../state/theme';
import { useProjects } from '../state/projects';
import { THEME_IDS, type ThemeId, type ThemeMode } from '../ui/theme';

const MODES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'auto', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

// Nomes dos esquemas de cores (os ids do tema não têm acento).
const THEME_LABEL: Partial<Record<ThemeId, string>> = {
  mare: 'Maré',
  cafe: 'Café',
  primarias: 'Primárias',
  indigo: 'Índigo',
};
const themeLabel = (id: ThemeId) => THEME_LABEL[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

function AppearanceCard() {
  const theme = useTheme((s) => s.theme);
  const mode = useTheme((s) => s.mode);
  const set = useTheme((s) => s.set);
  return (
    <Card className="space-y-3">
      <h2>Aparência</h2>
      <Field label="Esquema de cores">
        <Select value={theme} onChange={(e) => set({ theme: e.target.value as ThemeId })}>
          {THEME_IDS.map((id) => (
            <option key={id} value={id}>
              {themeLabel(id)}
            </option>
          ))}
        </Select>
      </Field>
      <Segmented label="Modo" value={mode} options={MODES} onChange={(m) => set({ mode: m })} />
    </Card>
  );
}

function LocalDataCard() {
  const navigate = useNavigate();
  const wipe = useProjects((s) => s.wipe);
  const run = async () => {
    const ok = window.confirm(
      'Apagar todos os projetos e preferências do Fassad neste navegador? Isso não pode ser desfeito. Exporte antes o que quiser guardar.',
    );
    if (!ok) return;
    await wipe();
    void navigate('/');
  };
  return (
    <Card className="space-y-3">
      <h2>Dados neste navegador</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Os projetos e as preferências ficam só neste navegador, sem criptografia: quem usa este
        computador com o mesmo perfil do navegador consegue abri-los.
      </p>
      <Button variant="danger" onClick={() => void run()}>
        Apagar todos os dados locais
      </Button>
    </Card>
  );
}

export function AppearancePage() {
  return (
    <>
      <PageHeader title="Aparência" />
      <Columns>
        <AppearanceCard />
        <LocalDataCard />
      </Columns>
    </>
  );
}
