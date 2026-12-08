import { Bike, Package, CalendarClock, TriangleAlert, TrendingUp, ArrowRight, ShoppingCart, Wrench, ArrowLeftRight, CircleCheck } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav, useWhatsRevisao } from '../nav';
import { BotaoWhats, Botao, Cartao, Selo, Vazio, cx } from '../ui';
import { diffDias, fmtData, fmtDataHora, fmtMoeda, hoje, ordinal, situacaoRevisao } from '../utils';
import { NOMES_PERFIL } from '../store';
import { MODO_ONLINE } from '../online';

export default function Painel() {
  const { db, unidade, perfil, pode } = useStore();
  const { noFiltro, un, cli, moto, alertasPeca } = useConsultas();
  const { ir, abrir } = useNav();
  const whats = useWhatsRevisao();
  const H = hoje();
  const mes = H.slice(0, 7);

  const unidadesAtivas = db.unidades.filter((u) => u.ativa && noFiltro(u.id));
  const disponiveis = db.motos.filter((m) => m.status === 'disponivel' && noFiltro(m.unidadeId));
  const alertas = alertasPeca();
  const zeradas = alertas.filter((a) => a.saldo === 0).length;
  const revs = db.revisoes.filter((r) => noFiltro(r.unidadeId));
  const vencendo = revs.filter((r) => situacaoRevisao(r) === 'vencendo');
  const atrasadas = revs.filter((r) => situacaoRevisao(r) === 'atrasada');
  const vendasMes = db.vendas.filter((v) => v.data.startsWith(mes) && noFiltro(v.unidadeId));
  const totalMes = vendasMes.reduce((s, v) => s + v.total, 0);
  const motosMes = vendasMes.reduce((s, v) => s + v.itens.filter((i) => i.tipo === 'moto').length, 0);

  // Contatos de hoje: atrasadas + vencendo nos próximos 7 dias, sem contato registrado hoje
  const contatoHoje = revs
    .filter((r) => r.status === 'pendente' && diffDias(r.prevista, H) <= 15 && r.ultimoContato !== H)
    .sort((a, b) => a.prevista.localeCompare(b.prevista));
  const contatadosHoje = revs.filter((r) => r.status === 'pendente' && r.ultimoContato === H).length;

  const movs = db.eventos
    .filter((e) => ['venda', 'os', 'transferencia'].includes(e.tipo) && (unidade === 'todas' || e.unidadeId === unidade))
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, 8);

  const saud = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';
  const nomeFiltro = unidade === 'todas' ? 'todas as unidades' : un(unidade)?.nome;

  return (
    <div className="space-y-6">
      {/* Faixa de boas-vindas */}
      <section className="relative overflow-hidden rounded-2xl bg-preto px-5 py-6 sm:px-8 sm:py-7 text-white">
        <svg className="pointer-events-none absolute -right-10 -top-6 hidden h-[180%] opacity-90 sm:block" viewBox="0 0 400 300" aria-hidden="true">
          <path d="M260 0h140v300H170z" fill="#C8102E" />
          <path d="M215 0h30L125 300H95z" fill="#C8102E" opacity=".55" />
          <path d="M318 70l-46 80h34l-22 70 70-96h-37l25-54z" fill="#111" opacity=".85" />
        </svg>
        <div className="relative sm:max-w-[65%]">
          <p className="text-sm font-medium text-zinc-400">{saud} · {NOMES_PERFIL[perfil]}</p>
          <h1 className="mt-1 text-2xl sm:text-[32px] font-extrabold leading-tight tracking-tight text-balance">
            {contatoHoje.length > 0
              ? `${contatoHoje.length} ${contatoHoje.length === 1 ? 'cliente precisa' : 'clientes precisam'} de contato hoje`
              : 'Tudo em dia com as revisões'}
          </h1>
          <p className="mt-2 text-zinc-300">Visão de {nomeFiltro} · {fmtData(H)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {pode('vender') && <Botao onClick={() => ir('vendas')} icone={<ShoppingCart size={18} />}>Nova venda</Botao>}
            {pode('oficina') && <Botao variante="secundario" className="!bg-white/10 !text-white !border-white/15 hover:!bg-white/20" onClick={() => abrir({ tipo: 'novaOS' })} icone={<Wrench size={18} />}>Abrir OS</Botao>}
          </div>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <Kpi titulo="Motos disponíveis" valor={disponiveis.length} icone={<Bike size={20} />} onClick={() => ir('motos', 'disponivel')}
          rodape={unidade === 'todas'
            ? <div className="flex flex-wrap gap-x-3 gap-y-0.5">{unidadesAtivas.map((u) => <span key={u.id}>{u.nome.replace('Unidade ', '')}: <b className="text-grafite">{disponiveis.filter((m) => m.unidadeId === u.id).length}</b></span>)}</div>
            : 'nesta unidade'} />
        <Kpi titulo="Peças em alerta" valor={alertas.length} tom={alertas.length ? 'ambar' : undefined} icone={<Package size={20} />} onClick={() => ir('pecas', 'baixo')}
          rodape={zeradas ? <span className="font-semibold text-red-700">{zeradas} zerada{zeradas > 1 ? 's' : ''}</span> : 'abaixo do mínimo'} />
        <Kpi titulo="Revisões em 15 dias" valor={vencendo.length} tom={vencendo.length ? 'ambar' : undefined} icone={<CalendarClock size={20} />} onClick={() => ir('revisoes', 'vencendo')} rodape="vencendo em breve" />
        <Kpi titulo="Revisões atrasadas" valor={atrasadas.length} tom={atrasadas.length ? 'vermelho' : undefined} icone={<TriangleAlert size={20} />} onClick={() => ir('revisoes', 'atrasada')} rodape="precisam de contato" />
        <Kpi className="col-span-2 xl:col-span-1" titulo="Vendas no mês" valor={vendasMes.length} icone={<TrendingUp size={20} />} onClick={pode('vender') ? () => ir('vendas', 'historico') : undefined}
          rodape={<><b className="text-grafite">{fmtMoeda(totalMes)}</b> · {motosMes} moto{motosMes === 1 ? '' : 's'}</>} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <Cartao
          titulo={<span className="flex items-center gap-2">Revisões que precisam de contato hoje {contatadosHoje > 0 && <Selo tom="verde"><CircleCheck size={12} /> {contatadosHoje} já contatado{contatadosHoje > 1 ? 's' : ''}</Selo>}</span>}
          acao={<button onClick={() => ir('revisoes')} className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-realize hover:underline">Ver todas <ArrowRight size={15} /></button>}
        >
          {contatoHoje.length === 0 ? (
            <Vazio titulo="Nenhum contato pendente para hoje" texto="Revisões atrasadas ou dos próximos 15 dias aparecem aqui." />
          ) : (
            <ul className="divide-y divide-borda">
              {contatoHoje.slice(0, 6).map((r) => {
                const c = cli(r.clienteId);
                const m = moto(r.motoId);
                const dd = diffDias(r.prevista, H);
                const w = whats(r);
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-lg text-center leading-none', dd < 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>
                      <div><div className="text-lg font-extrabold">{Math.abs(dd)}</div><div className="text-[10px] font-semibold">{dd < 0 ? 'atraso' : dd === 0 ? 'hoje' : 'dias'}</div></div>
                    </div>
                    <button className="min-w-0 flex-1 text-left" onClick={() => c && abrir({ tipo: 'cliente', id: c.id, aba: 'motos' })}>
                      <div className="truncate font-semibold text-grafite">{c?.nome}</div>
                      <div className="truncate text-sm text-slate-500">{m?.modelo} · {ordinal(r.ciclo)} · {fmtData(r.prevista)}</div>
                    </button>
                    <BotaoWhats compacto {...w} rotulo="WhatsApp" />
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>

        <Cartao titulo="Peças precisando de reposição" acao={<button onClick={() => ir('pecas', 'baixo')} className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-realize hover:underline">Ver estoque <ArrowRight size={15} /></button>}>
          {alertas.length === 0 ? <Vazio titulo="Estoque de peças em dia" /> : (
            <ul className="divide-y divide-borda">
              {alertas.slice(0, 6).map((a) => (
                <li key={a.peca.id + a.unidadeId} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-grafite">{a.peca.nome}</div>
                    <div className="text-sm text-slate-500">{un(a.unidadeId)?.nome} · mínimo {a.peca.minimo}</div>
                  </div>
                  <Selo tom={a.saldo === 0 ? 'vermelho' : 'ambar'}>{a.saldo === 0 ? 'Zerada' : `${a.saldo} em estoque`}</Selo>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      <Cartao titulo="Últimas movimentações">
        {movs.length === 0 ? <Vazio titulo="Sem movimentações ainda" /> : (
          <ul className="divide-y divide-borda">
            {movs.map((e) => {
              const Ic = e.tipo === 'venda' ? ShoppingCart : e.tipo === 'os' ? Wrench : ArrowLeftRight;
              return (
                <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                  <span className={cx('mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg', e.tipo === 'venda' ? 'bg-realize/10 text-realize' : e.tipo === 'os' ? 'bg-slate-100 text-grafite' : 'bg-amber-50 text-amber-700')}>
                    <Ic size={17} />
                  </span>
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => (e.motoId ? abrir({ tipo: 'moto', id: e.motoId }) : e.clienteId ? abrir({ tipo: 'cliente', id: e.clienteId }) : undefined)}
                  >
                    <div className="text-[15px] text-grafite">{e.texto}</div>
                    <div className="text-xs text-slate-500">{fmtDataHora(e.data)}{e.unidadeId && ` · ${un(e.unidadeId)?.nome}`}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>
      {!MODO_ONLINE && <p className="text-center text-xs text-slate-400">Dados de demonstração — use "Restaurar dados de exemplo" no menu para recomeçar.</p>}
    </div>
  );
}

function Kpi({ titulo, valor, icone, rodape, tom, onClick, className }:
  { titulo: string; valor: number | string; icone: React.ReactNode; rodape?: React.ReactNode; tom?: 'ambar' | 'vermelho'; onClick?: () => void; className?: string }) {
  const El = onClick ? 'button' : 'div';
  return (
    <El
      onClick={onClick}
      className={cx(
        'group rounded-xl border bg-white p-4 text-left transition-shadow',
        onClick && 'hover:shadow-md cursor-pointer',
        tom === 'vermelho' ? 'border-red-200' : tom === 'ambar' ? 'border-amber-200' : 'border-borda',
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{titulo}</span>
        <span className={cx('grid h-9 w-9 place-items-center rounded-lg', tom === 'vermelho' ? 'bg-red-50 text-red-600' : tom === 'ambar' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-grafite')}>{icone}</span>
      </div>
      <div className={cx('mt-2 text-[34px] font-extrabold leading-none tabular-nums', tom === 'vermelho' ? 'text-realize' : 'text-grafite')}>{valor}</div>
      {rodape && <div className="mt-2 text-xs text-slate-500">{rodape}</div>}
    </El>
  );
}
