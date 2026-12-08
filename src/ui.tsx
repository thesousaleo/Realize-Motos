import { useEffect, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { X, Search, CircleCheck, TriangleAlert, Info, MessageCircle } from 'lucide-react';
import type { StatusMoto, StatusOS } from './types';
import type { SituacaoRevisao } from './utils';
import { useStore } from './store';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------- Botões ---------- */
type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo' | 'sucesso' | 'escuro';
const VAR: Record<Variante, string> = {
  primario: 'bg-realize text-white hover:bg-realize-escuro shadow-sm shadow-realize/20',
  secundario: 'bg-white text-grafite border border-borda hover:bg-slate-50',
  fantasma: 'text-slate-600 hover:bg-slate-100',
  perigo: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  sucesso: 'bg-emerald-600 text-white hover:bg-emerald-700',
  escuro: 'bg-grafite text-white hover:bg-black',
};
export function Botao({ variante = 'primario', tamanho = 'md', icone, children, className, ...r }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamanho?: 'sm' | 'md' | 'lg'; icone?: ReactNode }) {
  return (
    <button
      {...r}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors cursor-pointer select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-realize disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        tamanho === 'sm' && 'h-9 px-3 text-sm', tamanho === 'md' && 'h-11 px-4 text-[15px]', tamanho === 'lg' && 'h-12 px-6 text-base',
        VAR[variante], className,
      )}
    >
      {icone}
      {children}
    </button>
  );
}

/* ---------- Campos ---------- */
export const campoCls =
  'w-full h-11 rounded-lg border border-borda bg-white px-3 text-base text-grafite placeholder:text-slate-400 focus:border-realize focus:outline-none focus:ring-2 focus:ring-realize/15 disabled:bg-slate-50';

export function Campo({ rotulo, obrigatorio, dica, children, className }: { rotulo: string; obrigatorio?: boolean; dica?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {rotulo}
        {obrigatorio && <span className="text-realize"> *</span>}
      </span>
      {children}
      {dica && <span className="mt-1 block text-xs text-slate-500">{dica}</span>}
    </label>
  );
}
export const Entrada = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(campoCls, p.className)} />;
export const Selecao = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(campoCls, 'pr-8', p.className)} />;
export const Texto = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...p} className={cx(campoCls, 'h-auto min-h-[88px] py-2.5', p.className)} />
);

export function Busca({ valor, onChange, placeholder }: { valor: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative flex-1 min-w-[200px]">
      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
      <input
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cx(campoCls, 'pl-10')}
        type="search"
      />
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ titulo, subtitulo, onFechar, children, rodape, largura = 'md' }:
  { titulo: string; subtitulo?: string; onFechar: () => void; children: ReactNode; rodape?: ReactNode; largura?: 'sm' | 'md' | 'lg' | 'xl' }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = '';
    };
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={cx(
          'flex max-h-[94dvh] w-full flex-col rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl animate-subir',
          largura === 'sm' && 'sm:max-w-md', largura === 'md' && 'sm:max-w-xl', largura === 'lg' && 'sm:max-w-3xl', largura === 'xl' && 'sm:max-w-5xl',
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-borda px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-grafite">{titulo}</h2>
            {subtitulo && <p className="mt-0.5 text-sm text-slate-500">{subtitulo}</p>}
          </div>
          <button onClick={onFechar} aria-label="Fechar" className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {rodape && <div className="flex flex-wrap justify-end gap-2 border-t border-borda bg-slate-50/70 px-5 py-3 rounded-b-2xl">{rodape}</div>}
      </div>
    </div>
  );
}

export function Confirmar({ titulo, texto, rotulo = 'Confirmar', perigo, onSim, onNao }:
  { titulo: string; texto: ReactNode; rotulo?: string; perigo?: boolean; onSim: () => void; onNao: () => void }) {
  return (
    <Modal titulo={titulo} onFechar={onNao} largura="sm"
      rodape={<><Botao variante="secundario" onClick={onNao}>Voltar</Botao><Botao variante={perigo ? 'perigo' : 'primario'} onClick={onSim}>{rotulo}</Botao></>}>
      <div className="text-[15px] text-slate-700">{texto}</div>
    </Modal>
  );
}

/* ---------- Selos ---------- */
type Tom = 'verde' | 'ambar' | 'vermelho' | 'cinza' | 'escuro' | 'azul' | 'marca';
const TOM: Record<Tom, string> = {
  verde: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ambar: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  vermelho: 'bg-red-50 text-red-700 ring-red-600/20',
  cinza: 'bg-slate-100 text-slate-600 ring-slate-500/15',
  escuro: 'bg-grafite text-white ring-grafite',
  azul: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  marca: 'bg-realize/10 text-realize ring-realize/20',
};
export const Selo = ({ tom = 'cinza', children }: { tom?: Tom; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', TOM[tom])}>{children}</span>
);

export const ROTULO_MOTO: Record<StatusMoto, string> = {
  disponivel: 'Disponível', reservada: 'Reservada', vendida: 'Vendida', manutencao: 'Em Manutenção', transferencia: 'Em Transferência', montagem: 'Aguardando Montagem',
};
const TOM_MOTO: Record<StatusMoto, Tom> = { disponivel: 'verde', reservada: 'azul', vendida: 'escuro', manutencao: 'cinza', transferencia: 'ambar', montagem: 'marca' };
export const SeloMoto = ({ s }: { s: StatusMoto }) => <Selo tom={TOM_MOTO[s]}>{ROTULO_MOTO[s]}</Selo>;

export const ROTULO_REV: Record<SituacaoRevisao, string> = { atrasada: 'Atrasada', vencendo: 'Vencendo em breve', emdia: 'Em dia', concluida: 'Concluída' };
const TOM_REV: Record<SituacaoRevisao, Tom> = { atrasada: 'vermelho', vencendo: 'ambar', emdia: 'verde', concluida: 'cinza' };
export const SeloRevisao = ({ s }: { s: SituacaoRevisao }) => <Selo tom={TOM_REV[s]}>{ROTULO_REV[s]}</Selo>;

const TOM_OS: Record<StatusOS, Tom> = { Aberta: 'azul', 'Em Andamento': 'marca', 'Aguardando Peça': 'ambar', Concluída: 'verde', Cancelada: 'cinza' };
export const SeloOS = ({ s }: { s: StatusOS }) => <Selo tom={TOM_OS[s]}>{s}</Selo>;

/* ---------- Estrutura ---------- */
export function Cartao({ children, className, titulo, acao }: { children: ReactNode; className?: string; titulo?: ReactNode; acao?: ReactNode }) {
  return (
    <section className={cx('rounded-xl border border-borda bg-white', className)}>
      {titulo && (
        <header className="flex items-center justify-between gap-3 border-b border-borda px-4 py-3">
          <h3 className="font-bold text-grafite">{titulo}</h3>
          {acao}
        </header>
      )}
      {children}
    </section>
  );
}

export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-grafite">{titulo}</h1>
        {descricao && <p className="mt-1 text-slate-500">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Abas<T extends string>({ abas, ativa, onTroca }: { abas: { id: T; rotulo: string; qtd?: number; tom?: string }[]; ativa: T; onTroca: (t: T) => void }) {
  return (
    <div className="mb-4 -mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
      {abas.map((a) => (
        <button
          key={a.id}
          role="tab"
          aria-selected={ativa === a.id}
          onClick={() => onTroca(a.id)}
          className={cx(
            'flex h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors',
            ativa === a.id ? 'bg-grafite text-white' : 'bg-white text-slate-600 border border-borda hover:bg-slate-50',
          )}
        >
          {a.tom && <span className={cx('h-2 w-2 rounded-full', a.tom)} />}
          {a.rotulo}
          {a.qtd !== undefined && (
            <span className={cx('rounded-full px-1.5 text-xs', ativa === a.id ? 'bg-white/20' : 'bg-slate-100')}>{a.qtd}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400"><Search size={22} /></div>
      <p className="font-semibold text-grafite">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-slate-500">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

/* ---------- Lista responsiva: tabela no computador, cartões no celular ---------- */
export interface Coluna<T> {
  rotulo: string;
  render: (l: T) => ReactNode;
  className?: string;
  direita?: boolean;
  esconderCel?: boolean;
  principal?: boolean; // vira o título do cartão no celular
}
export function Lista<T>({ linhas, colunas, chave, onLinha, vazio, acoes }:
  { linhas: T[]; colunas: Coluna<T>[]; chave: (l: T) => string; onLinha?: (l: T) => void; vazio?: ReactNode; acoes?: (l: T) => ReactNode }) {
  if (!linhas.length) return <>{vazio ?? <Vazio titulo="Nada encontrado" texto="Ajuste a busca ou os filtros." />}</>;
  const principal = colunas.find((c) => c.principal) ?? colunas[0];
  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-borda bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              {colunas.map((c) => <th key={c.rotulo} className={cx('px-4 py-3 font-semibold', c.direita && 'text-right')}>{c.rotulo}</th>)}
              {acoes && <th className="px-4 py-3 text-right">Ações</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr
                key={chave(l)}
                onClick={onLinha ? () => onLinha(l) : undefined}
                className={cx('border-b border-borda last:border-0 align-middle', onLinha && 'cursor-pointer hover:bg-slate-50')}
              >
                {colunas.map((c) => <td key={c.rotulo} className={cx('px-4 py-3', c.direita && 'text-right tabular-nums whitespace-nowrap', c.className)}>{c.render(l)}</td>)}
                {acoes && <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}><div className="flex justify-end gap-1.5">{acoes(l)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="md:hidden divide-y divide-borda">
        {linhas.map((l) => (
          <li key={chave(l)} className={cx('px-4 py-3.5', onLinha && 'active:bg-slate-50')} onClick={onLinha ? () => onLinha(l) : undefined}>
            <div className="font-semibold text-grafite">{principal.render(l)}</div>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              {colunas.filter((c) => c !== principal && !c.esconderCel).map((c) => (
                <div key={c.rotulo} className="min-w-0">
                  <dt className="text-xs text-slate-500">{c.rotulo}</dt>
                  <dd className="truncate text-slate-800">{c.render(l)}</dd>
                </div>
              ))}
            </dl>
            {acoes && <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>{acoes(l)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------- Avisos (toasts) ---------- */
export function Avisos() {
  const { toasts, fecharToast } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-xl animate-subir',
            t.tipo === 'ok' && 'bg-grafite text-white', t.tipo === 'erro' && 'bg-realize text-white', t.tipo === 'info' && 'bg-white text-grafite ring-1 ring-borda',
          )}
        >
          {t.tipo === 'ok' && <CircleCheck size={20} className="shrink-0 text-emerald-400" />}
          {t.tipo === 'erro' && <TriangleAlert size={20} className="shrink-0" />}
          {t.tipo === 'info' && <Info size={20} className="shrink-0 text-realize" />}
          <span className="flex-1">{t.texto}</span>
          <button onClick={() => fecharToast(t.id)} aria-label="Fechar aviso" className="opacity-70 hover:opacity-100"><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}

/* ---------- WhatsApp ---------- */
export function BotaoWhats({ href, onClick, rotulo = 'Lembrar no WhatsApp', compacto }: { href: string; onClick?: () => void; rotulo?: string; compacto?: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg bg-[#1FA855] font-semibold text-white hover:bg-[#178a45] whitespace-nowrap',
        compacto ? 'h-9 px-3 text-sm' : 'h-11 px-4 text-[15px]',
      )}
    >
      <MessageCircle size={compacto ? 16 : 18} />
      {rotulo}
    </a>
  );
}

export function Info2({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{rotulo}</dt>
      <dd className="mt-0.5 text-[15px] text-grafite break-words">{children || '—'}</dd>
    </div>
  );
}
