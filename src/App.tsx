import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, ShoppingCart, Bike, Package, Users, CalendarClock, Wrench, Store, Menu, X, RotateCcw, ShieldCheck, MapPin, LogOut, UserCog, Cloud, CloudOff, RefreshCw, FileText, HardHat,
} from 'lucide-react';
import { useStore, NOMES_PERFIL, type Acao } from './store';
import { NavCtx, type ModalGlobal, type Rota } from './nav';
import { Avisos, Confirmar, cx } from './ui';
import type { Perfil } from './types';
import { situacaoRevisao } from './utils';
import Painel from './pages/Painel';
import Vendas from './pages/Vendas';
import Motos, { FichaMoto } from './pages/Motos';
import Pecas from './pages/Pecas';
import Clientes, { Cliente360 } from './pages/Clientes';
import Revisoes from './pages/Revisoes';
import Oficina, { EditorOS, NovaOSForm, Comprovante } from './pages/Oficina';
import Unidades, { NovaTransferenciaForm } from './pages/Unidades';
import Usuarios from './pages/Usuarios';
import Documentos from './pages/Documentos';
import Equipe from './pages/Equipe';
import { PdfPronto } from './pdf/PdfPronto';
import { MODO_ONLINE } from './online';

const MENU: { id: Rota; rotulo: string; icone: typeof Bike; exige?: Acao }[] = [
  { id: 'painel', rotulo: 'Painel', icone: LayoutDashboard },
  { id: 'vendas', rotulo: 'Vendas', icone: ShoppingCart, exige: 'vender' },
  { id: 'motos', rotulo: 'Estoque de Motos', icone: Bike },
  { id: 'pecas', rotulo: 'Estoque de Peças', icone: Package },
  { id: 'clientes', rotulo: 'Clientes', icone: Users },
  { id: 'revisoes', rotulo: 'Revisões', icone: CalendarClock },
  { id: 'oficina', rotulo: 'Oficina (OS)', icone: Wrench, exige: 'oficina' },
  { id: 'equipe', rotulo: 'Equipe e comissões', icone: HardHat, exige: 'oficina' },
  { id: 'unidades', rotulo: 'Unidades e Transferências', icone: Store, exige: 'verUnidades' },
  { id: 'documentos', rotulo: 'Documentos (PDF)', icone: FileText },
  ...(MODO_ONLINE ? [{ id: 'usuarios' as Rota, rotulo: 'Usuários', icone: UserCog, exige: 'gerirUnidades' as Acao }] : []),
];

const ROTAS = MENU.map((m) => m.id);
const lerHash = (): Rota => {
  const h = location.hash.replace('#', '') as Rota;
  return ROTAS.includes(h) ? h : 'painel';
};

export function Logo({ claro = true }: { claro?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden="true">
        <rect width="40" height="40" rx="9" fill="#C8102E" />
        <path d="M11 30V10h9.5c4.4 0 7 2.4 7 6.1 0 2.8-1.6 4.8-4.2 5.6L28.5 30h-5.3l-4.6-7.7H16V30zm5-11.6h4.1c1.7 0 2.6-.8 2.6-2.2s-.9-2.2-2.6-2.2H16z" fill="#fff" />
        <path d="M29 6l-4 7h3l-2 6 6-8h-3.2L31 6z" fill="#111" opacity=".9" />
      </svg>
      <div className="leading-none">
        <div className={cx('text-[17px] font-black tracking-tight', claro ? 'text-white' : 'text-grafite')}>REALIZE</div>
        <div className="mt-0.5 text-[10.5px] font-bold tracking-[0.28em] text-realize">MOTOS</div>
      </div>
    </div>
  );
}

export default function App({ onSair }: { onSair?: () => void }) {
  const { db, perfil, setPerfil, unidade, setUnidade, pode, acoes, sincronia, usuario } = useStore();
  const [rota, setRota] = useState<Rota>(lerHash);
  const [filtroInicial, setFiltroInicial] = useState<string>();
  const [pilha, setPilha] = useState<ModalGlobal[]>([]);
  const [menuAberto, setMenuAberto] = useState(false);
  const [confirmaReset, setConfirmaReset] = useState(false);

  useEffect(() => {
    const f = () => setRota(lerHash());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  const ir = useCallback((r: Rota, filtro?: string) => {
    setFiltroInicial(filtro);
    setRota(r);
    setPilha([]);
    setMenuAberto(false);
    try {
      if (location.hash !== `#${r}`) history.replaceState(null, '', `#${r}`);
    } catch { /* ambiente sem history */ }
    window.scrollTo({ top: 0 });
  }, []);
  const abrir = useCallback((m: ModalGlobal) => setPilha((p) => [...p, m]), []);
  const fechar = useCallback(() => setPilha((p) => p.slice(0, -1)), []);

  // Se o perfil não pode ver a tela atual, volta ao painel
  const itemAtual = MENU.find((m) => m.id === rota);
  const permitido = !itemAtual?.exige || pode(itemAtual.exige);

  const atrasadas = db.revisoes.filter((r) => situacaoRevisao(r) === 'atrasada' && (unidade === 'todas' || r.unidadeId === unidade)).length;

  const Pagina = { painel: Painel, vendas: Vendas, motos: Motos, pecas: Pecas, clientes: Clientes, revisoes: Revisoes, oficina: Oficina, unidades: Unidades, usuarios: Usuarios, documentos: Documentos, equipe: Equipe }[permitido ? rota : 'painel'];

  const menu = (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {MENU.filter((m) => !m.exige || pode(m.exige)).map((m) => {
        const Ic = m.icone;
        const ativo = (permitido ? rota : 'painel') === m.id;
        return (
          <button
            key={m.id}
            onClick={() => ir(m.id)}
            className={cx(
              'group relative flex h-11 items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium transition-colors',
              ativo ? 'bg-white/10 text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white',
            )}
          >
            {ativo && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-realize" />}
            <Ic size={19} className={ativo ? 'text-realize' : ''} />
            <span className="flex-1">{m.rotulo}</span>
            {m.id === 'revisoes' && atrasadas > 0 && (
              <span className="rounded-full bg-realize px-2 py-0.5 text-xs font-bold text-white">{atrasadas}</span>
            )}
          </button>
        );
      })}
    </nav>
  );

  const rodapeMenu = MODO_ONLINE ? (
    <div className="space-y-2 border-t border-white/10 p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-realize text-sm font-bold text-white">{(usuario?.nome || usuario?.email || '?')[0].toUpperCase()}</span>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-white">{usuario?.nome || usuario?.email}</div>
          <div className="text-xs text-zinc-400">{NOMES_PERFIL[perfil]}</div>
        </div>
      </div>
      <button onClick={onSair} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-zinc-400 hover:bg-white/5 hover:text-white">
        <LogOut size={16} /> Sair
      </button>
    </div>
  ) : (
    <div className="space-y-3 border-t border-white/10 p-4">
      <label className="block">
        <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-400"><ShieldCheck size={14} /> Perfil de acesso (demonstração)</span>
        <select
          value={perfil}
          onChange={(e) => setPerfil(e.target.value as Perfil)}
          className="h-10 w-full rounded-lg border border-white/10 bg-white/5 px-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-realize"
        >
          {(Object.keys(NOMES_PERFIL) as Perfil[]).map((p) => <option key={p} value={p} className="text-black">{NOMES_PERFIL[p]}</option>)}
        </select>
      </label>
      {pode('restaurar') && (
        <button onClick={() => setConfirmaReset(true)} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-zinc-400 hover:bg-white/5 hover:text-white">
          <RotateCcw size={16} /> Restaurar dados de exemplo
        </button>
      )}
    </div>
  );

  const selo = sincronia === 'ok'
    ? <span className="flex items-center gap-1.5 text-emerald-700"><Cloud size={16} /> <span className="hidden md:inline">Salvo</span></span>
    : sincronia === 'salvando'
      ? <span className="flex items-center gap-1.5 text-slate-500"><RefreshCw size={16} className="animate-spin" /> <span className="hidden md:inline">Salvando…</span></span>
      : <span className="flex items-center gap-1.5 font-semibold text-amber-700"><CloudOff size={16} /> <span className="hidden md:inline">Sem conexão</span></span>;

  return (
    <NavCtx.Provider value={{ rota, ir, filtroInicial, abrir, fechar }}>
      <div className="min-h-dvh bg-fundo text-grafite lg:pl-[264px]">
        {/* Sidebar desktop */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col bg-preto lg:flex">
          <div className="px-6 py-6"><Logo /></div>
          {menu}
          {rodapeMenu}
        </aside>

        {/* Drawer mobile */}
        {menuAberto && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setMenuAberto(false)} />
            <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col bg-preto animate-entrar">
              <div className="flex items-center justify-between px-5 py-5">
                <Logo />
                <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu" className="grid h-10 w-10 place-items-center rounded-lg text-zinc-400 hover:bg-white/10"><X size={22} /></button>
              </div>
              <div className="flex flex-1 flex-col overflow-y-auto">{menu}</div>
              {rodapeMenu}
            </aside>
          </div>
        )}

        {/* Topo */}
        <header className="sticky top-0 z-20 border-b border-borda bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button onClick={() => setMenuAberto(true)} aria-label="Abrir menu" className="grid h-10 w-10 place-items-center rounded-lg bg-preto text-white lg:hidden"><Menu size={20} /></button>
            <div className="lg:hidden"><Logo claro={false} /></div>
            <div className="ml-auto flex items-center gap-2">
              {MODO_ONLINE && <div className="px-1 text-sm" title="Situação do salvamento">{selo}</div>}
              <label className="relative flex items-center">
                <MapPin size={17} className="pointer-events-none absolute left-3 text-realize" />
                <span className="sr-only">Unidade</span>
                <select
                  value={unidade}
                  onChange={(e) => setUnidade(e.target.value)}
                  className="h-10 max-w-[190px] sm:max-w-none rounded-lg border border-borda bg-white pl-9 pr-8 text-[15px] font-semibold text-grafite focus:border-realize focus:outline-none focus:ring-2 focus:ring-realize/15"
                >
                  <option value="todas">Todas as Unidades</option>
                  {db.unidades.filter((u) => u.ativa).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
              </label>
              <div className="hidden sm:flex items-center gap-2 rounded-lg bg-slate-100 px-3 h-10 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-grafite text-[11px] font-bold text-white">{(MODO_ONLINE ? usuario?.nome || 'U' : NOMES_PERFIL[perfil])[0]}</span>
                <span className="font-medium text-slate-700">{MODO_ONLINE ? (usuario?.nome?.split(' ')[0] || NOMES_PERFIL[perfil]) : NOMES_PERFIL[perfil]}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8">
          <Pagina key={`${rota}-${filtroInicial ?? ''}`} />
        </main>
      </div>

      {/* Modais globais (pilha) */}
      {pilha.map((m, i) => {
        const k = `${m.tipo}-${i}`;
        switch (m.tipo) {
          case 'moto': return <FichaMoto key={k} id={m.id} />;
          case 'cliente': return <Cliente360 key={k} id={m.id} abaInicial={m.aba} />;
          case 'os': return <EditorOS key={k} id={m.id} />;
          case 'novaOS': return <NovaOSForm key={k} {...m} />;
          case 'comprovante': return <Comprovante key={k} osId={m.osId} />;
          case 'pdf': return <PdfPronto key={k} montar={m.montar} />;
          case 'transferencia': return <NovaTransferenciaForm key={k} item={m.item} motoId={m.motoId} pecaId={m.pecaId} />;
        }
      })}

      {confirmaReset && (
        <Confirmar
          titulo="Restaurar dados de exemplo?"
          texto="Todos os cadastros, vendas e ordens de serviço feitos neste navegador serão apagados e substituídos pelos dados de demonstração."
          rotulo="Sim, restaurar"
          perigo
          onNao={() => setConfirmaReset(false)}
          onSim={() => { acoes.restaurar(); setConfirmaReset(false); ir('painel'); }}
        />
      )}
      <Avisos />
    </NavCtx.Provider>
  );
}
