import { useEffect, useRef } from 'react';
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';
import { ChevronLeft, Search, X } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';

/**
 * Componentes de interface do Fassad, com a mesma API do Staterly (docs/design.md, seção 6).
 * Cores só por tokens do tema; controles sempre com a altura `h-control`.
 */

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:brightness-110',
  secondary:
    'border border-slate-300 bg-surface text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  ghost: 'text-accent hover:bg-accent/10',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`min-h-control rounded-lg px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

/** Link com a aparência de botão (navegação, não ação). */
export function LinkButton({
  to,
  variant = 'secondary',
  className = '',
  children,
}: {
  to: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`flex min-h-control items-center rounded-lg px-4 text-sm font-medium transition ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

/** Estilo único de campo e seletor (definido em styles.css). */
const fieldClass = 'ui-field w-full';

/**
 * Estilo do campo somando a classe de quem usa (sem ela, `className` trocaria o estilo todo e o
 * campo perderia fundo e cores). Uma largura própria (`w-auto`…) substitui o `w-full`.
 */
function fieldWith(className?: string): string {
  if (!className) return fieldClass;
  const base = /(^|\s)w-/.test(className) ? fieldClass.replace(' w-full', '') : fieldClass;
  return `${base} ${className}`;
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={fieldWith(className)} {...props} />;
}

/** Caixa de marcar com rótulo; a área clicável tem a altura dos controles. */
export function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-control cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[var(--color-accent)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={fieldWith(`min-w-0 ${className ?? ''}`)} {...props} />;
}

/**
 * Caixa de pesquisa, igual em todas as telas: lupa à esquerda e, com algo escrito, um "x" que
 * apaga tudo de uma vez. Fica sempre no começo da barra de filtros (`Toolbar`), logo abaixo do
 * título da página.
 */
export function SearchInput({
  value,
  onClear,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'type'> & {
  value: string;
  onClear: () => void;
}) {
  return (
    <div className={`ui-search relative ${className ?? ''}`}>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
      />
      <input
        type="text"
        className={`${fieldClass} pl-9 ${value ? 'pr-10' : ''}`}
        value={value}
        {...props}
      />
      {value && (
        <button
          type="button"
          aria-label="Limpar pesquisa"
          title="Limpar pesquisa"
          onClick={onClear}
          className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/**
 * Barra de filtros de uma tela: fica logo abaixo do `PageHeader`, com a pesquisa primeiro
 * (à esquerda, ocupando o espaço livre) e os seletores e botões depois.
 */
export function Toolbar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`mb-4 flex flex-wrap items-center gap-2 [&>*]:min-w-0 [&>.ui-search]:min-w-48 [&>.ui-search]:flex-1 ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Escolha única entre poucas opções, lado a lado (ex.: claro / escuro). Para muitas opções ou
 * rótulos longos, use `Select`.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className = '',
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  /** Nome do grupo para leitores de tela. */
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex max-w-full rounded-lg border border-line bg-slate-100 p-0.5 text-sm dark:bg-slate-950 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-[calc(var(--spacing-control)-0.25rem)] flex-1 whitespace-nowrap rounded-md px-3 transition-colors ${
            value === o.value
              ? 'bg-raised font-semibold shadow-sm'
              : 'text-slate-600 hover:text-accent dark:text-slate-300'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
      {children}
      {hint && <span className="block text-xs ui-muted">{hint}</span>}
    </label>
  );
}

export function Card({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`ui-card ${className}`}>
      {children}
    </section>
  );
}

/**
 * Abas de navegação entre telas (rotas, não `tablist`): links com `aria-current="page"`, ativa em
 * destaque com sublinhado (a cor não é a única pista). Rola na horizontal quando não cabe.
 */
export function TabNav({
  label,
  tabs,
}: {
  label: string;
  tabs: ReadonlyArray<{ to: string; label: string; end?: boolean }>;
}) {
  const nav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // No celular a barra rola: traz a aba ativa para dentro da tela.
  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [pathname]);
  return (
    <nav
      ref={nav}
      aria-label={label}
      className="-mx-4 overflow-x-auto border-b border-line px-4 lg:-mx-6 lg:px-6"
    >
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => (
          <li key={t.to}>
            <NavLink
              to={t.to}
              end={t.end ?? false}
              className={({ isActive }) =>
                `flex min-h-control items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium ${
                  isActive
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-transparent text-slate-600 hover:text-accent dark:text-slate-300'
                }`
              }
            >
              {t.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Cartões em colunas conforme a largura da tela (1, 2 ou 3); cada filho fica inteiro numa coluna. */
export function Columns({ children }: { children: ReactNode }) {
  return (
    <div className="ui-columns-box">
      <div className="ui-columns">{children}</div>
    </div>
  );
}

/** Área principal (mapa, desenho) com um painel lateral que acompanha a rolagem em telas largas. */
export function Workspace({
  main,
  aside,
  even = false,
  stickyMain = false,
}: {
  main: ReactNode;
  aside: ReactNode;
  /** Em telas largas, a área principal fica à vista enquanto o painel rola (mapa ao lado dos ajustes). */
  stickyMain?: boolean;
  /** Metade e metade (mapa estreito de fachada alta): o painel ganha espaço para duas colunas. */
  even?: boolean;
}) {
  return (
    <div className={`ui-workspace ${even ? 'ui-workspace-even' : ''}`}>
      <div className={`space-y-4 ${stickyMain ? 'ui-main-sticky' : ''}`}>{main}</div>
      <aside className="ui-aside">{aside}</aside>
    </div>
  );
}

export function PageHeader({
  title,
  back,
  action,
}: {
  title: string;
  /** Endereço da tela anterior; sem ele não há botão de voltar. */
  back?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-4 flex min-h-control flex-wrap items-center gap-x-3 gap-y-1 pt-2">
      {back && (
        <Link to={back} className="ui-icon-btn -ml-2" aria-label="Voltar" title="Voltar">
          <ChevronLeft aria-hidden className="h-5 w-5" />
        </Link>
      )}
      <h1 className="flex-1">{title}</h1>
      {action}
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm ui-muted">{children}</p>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
      {children}
    </p>
  );
}
