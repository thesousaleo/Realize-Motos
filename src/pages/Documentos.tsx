import { useMemo, useState } from 'react';
import { User, Bike, ShieldCheck, Receipt, Wrench, CalendarClock, TrendingUp, Package, ClipboardList, Users, ArrowLeftRight, FileText, ListChecks, ChevronRight, HardHat, Wallet } from 'lucide-react';
import type { Acao } from '../store';
import { useStore } from '../store';
import { useNav } from '../nav';
import { Botao, Busca, Cabecalho, Campo, Entrada, Modal, Selecao, cx } from '../ui';
import { fmtData, fmtMoeda, hoje, normaliza, somaDias, soDigitos, type SituacaoRevisao } from '../utils';
import * as D from '../pdf/documentos';
import type { Ctx, Filtros } from '../pdf/documentos';
import type { DocSpec } from '../pdf/motor';

type Alvo = 'cliente' | 'moto' | 'motoVendida' | 'venda' | 'os';
interface Modelo {
  id: string;
  titulo: string;
  desc: string;
  icone: typeof User;
  grupo: 'fichas' | 'comprovantes' | 'relatorios';
  alvo?: Alvo;
  filtros?: ('unidade' | 'periodo' | 'situacoes' | 'statusMoto' | 'statusOS' | 'mecanico')[];
  exige?: Acao;
  montar: (c: Ctx, id: string, f: Filtros) => DocSpec;
}

export const MODELOS: Modelo[] = [
  { id: 'ficha-cliente', grupo: 'fichas', titulo: 'Ficha do cliente', desc: 'Dados, motos, compras, revisões e serviços.', icone: User, alvo: 'cliente', montar: (c, id) => D.fichaCliente(c, id) },
  { id: 'hist-revisoes', grupo: 'fichas', titulo: 'Histórico de revisões', desc: 'Revisões e serviços de um cliente, para entregar a ele.', icone: CalendarClock, alvo: 'cliente', montar: (c, id) => D.historicoRevisoesCliente(c, id) },
  { id: 'ficha-moto', grupo: 'fichas', titulo: 'Ficha da moto', desc: 'Especificações, dono, revisões e linha do tempo.', icone: Bike, alvo: 'moto', montar: (c, id) => D.fichaMoto(c, id) },
  { id: 'recibo-venda', grupo: 'comprovantes', titulo: 'Comprovante de venda', desc: 'Itens, pagamento, garantia e assinaturas.', icone: Receipt, alvo: 'venda', exige: 'vender', montar: (c, id) => D.reciboVenda(c, id) },
  { id: 'comprovante-os', grupo: 'comprovantes', titulo: 'Ordem de serviço', desc: 'Checklist, peças, mão de obra e próxima revisão.', icone: Wrench, alvo: 'os', montar: (c, id) => D.comprovanteOS(c, id) },
  { id: 'garantia', grupo: 'comprovantes', titulo: 'Certificado de garantia', desc: 'Condições e calendário de revisões para carimbar.', icone: ShieldCheck, alvo: 'motoVendida', montar: (c, id) => D.certificadoGarantia(c, id) },
  { id: 'rel-vendas', grupo: 'relatorios', titulo: 'Vendas', desc: 'Faturamento, por unidade, por pagamento e lista.', icone: TrendingUp, filtros: ['unidade', 'periodo'], exige: 'vender', montar: (c, _, f) => D.relVendas(c, f) },
  { id: 'rel-revisoes', grupo: 'relatorios', titulo: 'Revisões', desc: 'Lista de contatos por situação, para ligar.', icone: CalendarClock, filtros: ['unidade', 'situacoes'], montar: (c, _, f) => D.relRevisoes(c, f) },
  { id: 'rel-motos', grupo: 'relatorios', titulo: 'Estoque de motos', desc: 'Resumo por modelo e unidade, moto a moto.', icone: Bike, filtros: ['unidade', 'statusMoto'], montar: (c, _, f) => D.relEstoqueMotos(c, f) },
  { id: 'rel-pecas', grupo: 'relatorios', titulo: 'Estoque de peças', desc: 'Saldo de cada peça em cada unidade.', icone: Package, filtros: ['unidade'], montar: (c, _, f) => D.relEstoquePecas(c, f) },
  { id: 'rel-reposicao', grupo: 'relatorios', titulo: 'Lista de reposição', desc: 'O que comprar ou transferir, com caixa para marcar.', icone: ListChecks, filtros: ['unidade'], montar: (c, _, f) => D.relEstoquePecas(c, { ...f, soAlerta: true }) },
  { id: 'rel-os', grupo: 'relatorios', titulo: 'Oficina', desc: 'Ordens de serviço, faturamento e peças usadas.', icone: ClipboardList, filtros: ['unidade', 'periodo', 'statusOS'], montar: (c, _, f) => D.relOS(c, f) },
  { id: 'rel-producao', grupo: 'relatorios', titulo: 'Produção da oficina', desc: 'Dia a dia: serviço, moto, modelo, o que foi feito e quem fez.', icone: HardHat, filtros: ['unidade', 'periodo', 'mecanico'], exige: 'oficina', montar: (c, _, f) => D.relProducao(c, f) },
  { id: 'rel-comissao', grupo: 'relatorios', titulo: 'Fechamento de comissão', desc: 'Total de cada mecânico no período, com assinatura.', icone: Wallet, filtros: ['unidade', 'periodo', 'mecanico'], exige: 'ajustarEstoque', montar: (c, _, f) => D.fechamentoComissao(c, f) },
  { id: 'rel-clientes', grupo: 'relatorios', titulo: 'Clientes', desc: 'Cadastro completo com próxima revisão.', icone: Users, filtros: ['unidade'], montar: (c, _, f) => D.relClientes(c, f) },
  { id: 'rel-transf', grupo: 'relatorios', titulo: 'Transferências', desc: 'Motos e peças movimentadas entre unidades.', icone: ArrowLeftRight, filtros: ['unidade', 'periodo'], montar: (c, _, f) => D.relTransferencias(c, f) },
];

const GRUPOS = [
  { id: 'fichas', titulo: 'Fichas' },
  { id: 'comprovantes', titulo: 'Comprovantes' },
  { id: 'relatorios', titulo: 'Relatórios' },
] as const;

export default function Documentos() {
  const { pode } = useStore();
  const [modelo, setModelo] = useState<Modelo | null>(null);
  const visiveis = MODELOS.filter((m) => !m.exige || pode(m.exige));
  return (
    <div>
      <Cabecalho titulo="Documentos em PDF" descricao="Fichas, comprovantes e relatórios com a identidade da Realize Motos, prontos para imprimir ou enviar." />
      <div className="space-y-8">
        {GRUPOS.map((g) => (
          <section key={g.id}>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">{g.titulo}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visiveis.filter((m) => m.grupo === g.id).map((m) => {
                const Ic = m.icone;
                return (
                  <button key={m.id} onClick={() => setModelo(m)} className="group flex items-center gap-4 rounded-xl border border-borda bg-white p-4 text-left transition-shadow hover:shadow-md">
                    <span className="relative grid h-14 w-11 shrink-0 place-items-center rounded-md border border-borda bg-white shadow-sm">
                      <span className="absolute inset-x-0 top-0 flex h-3 justify-end rounded-t-md bg-preto"><span className="h-full w-1/3 rounded-tr-md bg-realize" /></span>
                      <Ic size={19} className="mt-2 text-realize" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-grafite">{m.titulo}</span>
                      <span className="block text-sm text-slate-500">{m.desc}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-slate-300 group-hover:text-realize" />
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {modelo && <Configurar modelo={modelo} onFechar={() => setModelo(null)} />}
    </div>
  );
}

const PERIODOS = [
  { id: 'mes', rot: 'Este mês' }, { id: 'mesPassado', rot: 'Mês passado' }, { id: '30', rot: 'Últimos 30 dias' },
  { id: 'ano', rot: 'Este ano' }, { id: 'tudo', rot: 'Tudo' }, { id: 'custom', rot: 'Escolher datas' },
] as const;
const calcPeriodo = (p: string): [string, string] => {
  const H = hoje();
  const [y, m] = H.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (p === 'mes') return [`${y}-${pad(m)}-01`, H];
  if (p === 'mesPassado') { const d = new Date(y, m - 2, 1); const f = new Date(y, m - 1, 0); return [`${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, `${f.getFullYear()}-${pad(f.getMonth() + 1)}-${pad(f.getDate())}`]; }
  if (p === '30') return [somaDias(H, -29), H];
  if (p === 'ano') return [`${y}-01-01`, H];
  return ['2000-01-01', H];
};

function Configurar({ modelo, onFechar }: { modelo: Modelo; onFechar: () => void }) {
  const { db, unidade } = useStore();
  const { abrir } = useNav();
  const [alvoId, setAlvoId] = useState('');
  const [busca, setBusca] = useState('');
  const [un, setUn] = useState(unidade);
  const [per, setPer] = useState<string>('mes');
  const [de, setDe] = useState(calcPeriodo('mes')[0]);
  const [ate, setAte] = useState(hoje());
  const [sits, setSits] = useState<SituacaoRevisao[]>(['atrasada', 'vencendo']);
  const [stMoto, setStMoto] = useState('estoque');
  const [stOS, setStOS] = useState('todas');
  const [mec, setMec] = useState('todos');
  const fs = modelo.filtros ?? [];

  const opcoes = useMemo(() => {
    const q = normaliza(busca.trim());
    const dig = soDigitos(busca);
    const tem = (s: string) => !q || normaliza(s).includes(q) || (dig.length >= 3 && soDigitos(s).includes(dig));
    const cliNome = (id?: string) => db.clientes.find((c) => c.id === id)?.nome ?? '';
    switch (modelo.alvo) {
      case 'cliente': return db.clientes.filter((c) => tem(`${c.nome} ${c.cpf} ${c.telefone}`)).sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => ({ id: c.id, t: c.nome, s: `${c.cpf} · ${c.telefone}` }));
      case 'moto':
      case 'motoVendida': return db.motos.filter((m) => (modelo.alvo === 'moto' || m.status === 'vendida') && tem(`${m.modelo} ${m.cor} ${m.serie} ${cliNome(m.clienteId)}`)).map((m) => ({ id: m.id, t: `${m.modelo} · ${m.cor}`, s: `${m.serie}${m.clienteId ? ` · ${cliNome(m.clienteId)}` : ''}` }));
      case 'venda': return db.vendas.filter((v) => tem(`${v.numero} ${cliNome(v.clienteId)}`)).sort((a, b) => b.numero - a.numero).map((v) => ({ id: v.id, t: `Venda nº ${v.numero} · ${cliNome(v.clienteId)}`, s: `${fmtData(v.data)} · ${fmtMoeda(v.total)}` }));
      case 'os': return db.os.filter((o) => tem(`${o.numero} ${cliNome(o.clienteId)} ${o.tipo}`)).sort((a, b) => b.numero - a.numero).map((o) => ({ id: o.id, t: `OS nº ${o.numero} · ${cliNome(o.clienteId)}`, s: `${o.tipo} · ${o.status}` }));
      default: return [];
    }
  }, [db, busca, modelo.alvo]);

  const gerar = (id = alvoId) => {
    const f: Filtros = { unidade: un, de, ate, situacoes: sits, status: modelo.id === 'rel-os' ? stOS : stMoto, mecanicoId: mec };
    onFechar();
    abrir({ tipo: 'pdf', montar: (c) => modelo.montar(c, id, f) });
  };

  const SITS: [SituacaoRevisao, string][] = [['atrasada', 'Atrasadas'], ['vencendo', 'Vencendo (15 dias)'], ['emdia', 'Em dia'], ['concluida', 'Concluídas']];

  return (
    <Modal titulo={modelo.titulo} subtitulo={modelo.desc} onFechar={onFechar}
      rodape={!modelo.alvo ? <><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao icone={<FileText size={18} />} onClick={() => gerar()} disabled={fs.includes('situacoes') && !sits.length}>Gerar PDF</Botao></> : undefined}>
      {modelo.alvo ? (
        <>
          <Busca valor={busca} onChange={setBusca} placeholder={modelo.alvo === 'cliente' ? 'Buscar por nome, CPF ou telefone…' : modelo.alvo === 'venda' || modelo.alvo === 'os' ? 'Buscar por número ou cliente…' : 'Buscar por modelo, série ou cliente…'} />
          <ul className="mt-3 max-h-[50dvh] divide-y divide-borda overflow-y-auto rounded-xl border border-borda">
            {opcoes.slice(0, 80).map((o) => (
              <li key={o.id}>
                <button onClick={() => { setAlvoId(o.id); gerar(o.id); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <div className="min-w-0 flex-1"><div className="truncate font-semibold">{o.t}</div><div className="truncate text-sm text-slate-500">{o.s}</div></div>
                  <FileText size={18} className="shrink-0 text-realize" />
                </button>
              </li>
            ))}
            {opcoes.length === 0 && <li className="p-6 text-center text-sm text-slate-500">Nada encontrado.</li>}
          </ul>
        </>
      ) : (
        <div className="space-y-4">
          {fs.includes('unidade') && (
            <Campo rotulo="Unidade">
              <Selecao value={un} onChange={(e) => setUn(e.target.value)}>
                <option value="todas">Todas as unidades</option>
                {db.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </Selecao>
            </Campo>
          )}
          {fs.includes('periodo') && (
            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Período</span>
              <div className="flex flex-wrap gap-2">
                {PERIODOS.map((p) => (
                  <button key={p.id} onClick={() => { setPer(p.id); if (p.id !== 'custom') { const [a, b] = calcPeriodo(p.id); setDe(a); setAte(b); } }}
                    className={cx('h-10 rounded-lg border px-3 text-sm font-medium', per === p.id ? 'border-grafite bg-grafite text-white' : 'border-borda bg-white hover:bg-slate-50')}>{p.rot}</button>
                ))}
              </div>
              {per === 'custom' && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Campo rotulo="De"><Entrada type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
                  <Campo rotulo="Até"><Entrada type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
                </div>
              )}
              {per !== 'custom' && per !== 'tudo' && <p className="mt-2 text-sm text-slate-500">{fmtData(de)} a {fmtData(ate)}</p>}
            </div>
          )}
          {fs.includes('situacoes') && (
            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Incluir revisões</span>
              <div className="grid grid-cols-2 gap-2">
                {SITS.map(([s, r]) => (
                  <label key={s} className={cx('flex h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm', sits.includes(s) ? 'border-realize bg-realize/5' : 'border-borda')}>
                    <input type="checkbox" className="h-4 w-4 accent-[#C8102E]" checked={sits.includes(s)} onChange={(e) => setSits((x) => (e.target.checked ? [...x, s] : x.filter((y) => y !== s)))} />{r}
                  </label>
                ))}
              </div>
            </div>
          )}
          {fs.includes('statusMoto') && (
            <Campo rotulo="Quais motos">
              <Selecao value={stMoto} onChange={(e) => setStMoto(e.target.value)}>
                <option value="estoque">Todo o estoque (sem as vendidas)</option>
                <option value="disponivel">Só disponíveis</option>
                <option value="reservada">Só reservadas</option>
                <option value="manutencao">Só em manutenção</option>
                <option value="transferencia">Só em transferência</option>
                <option value="vendida">Só vendidas</option>
              </Selecao>
            </Campo>
          )}
          {fs.includes('mecanico') && (
            <Campo rotulo="Mecânico">
              <Selecao value={mec} onChange={(e) => setMec(e.target.value)}>
                <option value="todos">Todos os mecânicos</option>
                {db.mecanicos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </Selecao>
            </Campo>
          )}
          {fs.includes('statusOS') && (
            <Campo rotulo="Ordens de serviço">
              <Selecao value={stOS} onChange={(e) => setStOS(e.target.value)}>
                <option value="todas">Todas</option>
                <option value="abertas">Só em aberto</option>
                <option value="Concluída">Só concluídas</option>
                <option value="Cancelada">Só canceladas</option>
              </Selecao>
            </Campo>
          )}
        </div>
      )}
    </Modal>
  );
}
