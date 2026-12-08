import { useMemo, useState } from 'react';
import { Check, Store, UserPlus, Bike, Package, Minus, Plus, CircleCheck, ArrowRight, ArrowLeft, CalendarClock, User } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav } from '../nav';
import { PAGAMENTOS, type Pagamento, type Venda } from '../types';
import { Abas, Botao, Busca, Cabecalho, Campo, Cartao, Entrada, Lista, SeloMoto, Texto, Vazio, cx } from '../ui';
import { fmtData, fmtMoeda, hoje, normaliza, somaDias, soDigitos } from '../utils';
import { ClienteForm } from './Clientes';
import { reciboVenda } from '../pdf/documentos';
import { FileText } from 'lucide-react';

const PASSOS = ['Unidade', 'Cliente', 'Itens', 'Pagamento'];

export default function Vendas() {
  const { filtroInicial } = useNav();
  const [aba, setAba] = useState<'nova' | 'historico'>(filtroInicial === 'historico' ? 'historico' : 'nova');
  const [chave, setChave] = useState(0);
  return (
    <div>
      <Cabecalho titulo="Vendas" descricao="Registro guiado: unidade → cliente → itens → pagamento." />
      <Abas ativa={aba} onTroca={setAba} abas={[{ id: 'nova', rotulo: 'Nova venda' }, { id: 'historico', rotulo: 'Histórico de vendas' }]} />
      {aba === 'nova' ? <NovaVenda key={chave} onNova={() => setChave((k) => k + 1)} /> : <Historico />}
    </div>
  );
}

function NovaVenda({ onNova }: { onNova: () => void }) {
  const { db, unidade, acoes } = useStore();
  const { cli } = useConsultas();
  const { filtroInicial, abrir } = useNav();
  const motoPre = filtroInicial?.startsWith('moto:') ? db.motos.find((m) => m.id === filtroInicial.slice(5)) : undefined;
  const ativas = db.unidades.filter((u) => u.ativa);

  const [passo, setPasso] = useState(motoPre ? 1 : unidade !== 'todas' ? 1 : 0);
  const [uId, setUId] = useState(motoPre?.unidadeId ?? (unidade !== 'todas' ? unidade : ''));
  const [cId, setCId] = useState('');
  const [motoIds, setMotoIds] = useState<string[]>(motoPre ? [motoPre.id] : []);
  const [pecas, setPecas] = useState<Record<string, number>>({});
  const [pagamento, setPagamento] = useState<Pagamento>('Pix');
  const [desconto, setDesconto] = useState(0);
  const [obs, setObs] = useState('');
  const [buscaCli, setBuscaCli] = useState('');
  const [buscaItem, setBuscaItem] = useState('');
  const [novoCli, setNovoCli] = useState(false);
  const [concluida, setConcluida] = useState<Venda | null>(null);

  const motosUn = db.motos.filter((m) => m.unidadeId === uId && (m.status === 'disponivel' || m.status === 'reservada'));
  const pecasUn = db.pecas.filter((p) => (p.saldo[uId] ?? 0) > 0);
  const itensPeca = Object.entries(pecas).filter(([, q]) => q > 0);
  const bruto = motoIds.reduce((s, id) => s + (db.motos.find((m) => m.id === id)?.preco ?? 0), 0)
    + itensPeca.reduce((s, [id, q]) => s + q * (db.pecas.find((p) => p.id === id)?.preco ?? 0), 0);
  const total = Math.max(0, bruto - (desconto || 0));

  const clientes = useMemo(() => {
    const q = normaliza(buscaCli.trim());
    const dig = soDigitos(buscaCli);
    return db.clientes.filter((c) => !q || normaliza(c.nome).includes(q) || (dig.length >= 3 && (soDigitos(c.cpf).includes(dig) || soDigitos(c.telefone).includes(dig))))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [db.clientes, buscaCli]);

  const podeAvancar = [!!uId, !!cId, motoIds.length + itensPeca.length > 0, true][passo];

  const confirmar = () => {
    const r = acoes.registrarVenda({
      unidadeId: uId, clienteId: cId, motoIds, pecas: itensPeca.map(([pecaId, qtd]) => ({ pecaId, qtd })), pagamento, desconto: desconto || 0, obs,
    });
    if (r.ok) setConcluida(r.valor);
  };

  if (concluida) {
    const c = cli(concluida.clienteId);
    const temMoto = concluida.itens.some((i) => i.tipo === 'moto');
    return (
      <Cartao className="mx-auto max-w-2xl p-6 sm:p-8 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600"><CircleCheck size={36} /></div>
        <h2 className="mt-4 text-2xl font-extrabold">Venda nº {concluida.numero} registrada</h2>
        <p className="mt-1 text-slate-500">{c?.nome} · {fmtMoeda(concluida.total)} · {concluida.pagamento}</p>
        <ul className="mx-auto mt-6 max-w-md space-y-2 text-left text-[15px]">
          {temMoto && <Feito>Moto marcada como <b>Vendida</b> e vinculada ao cliente</Feito>}
          {concluida.itens.some((i) => i.tipo === 'peca') && <Feito>Peças e acessórios baixados do estoque</Feito>}
          <Feito>Registrada no histórico de compras do cliente</Feito>
          {temMoto && <Feito><span className="inline-flex items-center gap-1"><CalendarClock size={16} /> 1ª revisão agendada para <b>{fmtData(somaDias(concluida.data, 90))}</b></span></Feito>}
        </ul>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Botao variante="secundario" icone={<User size={18} />} onClick={() => abrir({ tipo: 'cliente', id: concluida.clienteId, aba: 'compras' })}>Ver ficha do cliente</Botao>
          <Botao variante="escuro" icone={<FileText size={18} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => reciboVenda(x, concluida.id) })}>Comprovante em PDF</Botao>
          <Botao icone={<Plus size={18} />} onClick={onNova}>Nova venda</Botao>
        </div>
      </Cartao>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div>
        {/* Indicador de passos */}
        <ol className="mb-5 flex items-center gap-2">
          {PASSOS.map((p, i) => (
            <li key={p} className="flex flex-1 items-center gap-2">
              <button
                onClick={() => i < passo && setPasso(i)}
                disabled={i > passo}
                className={cx('flex items-center gap-2 text-sm font-semibold', i === passo ? 'text-grafite' : i < passo ? 'text-realize' : 'text-slate-400')}
              >
                <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm', i < passo ? 'bg-realize text-white' : i === passo ? 'bg-grafite text-white' : 'bg-slate-200 text-slate-500')}>
                  {i < passo ? <Check size={16} /> : i + 1}
                </span>
                <span className="hidden sm:inline">{p}</span>
              </button>
              {i < PASSOS.length - 1 && <span className={cx('h-0.5 flex-1 rounded', i < passo ? 'bg-realize' : 'bg-slate-200')} />}
            </li>
          ))}
        </ol>

        <Cartao className="p-4 sm:p-5">
          {passo === 0 && (
            <>
              <h2 className="mb-4 text-lg font-bold">Em qual unidade a venda está sendo feita?</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {ativas.map((u) => (
                  <button key={u.id} onClick={() => { setUId(u.id); setMotoIds([]); setPecas({}); setPasso(1); }}
                    className={cx('rounded-xl border-2 p-4 text-left transition-colors', uId === u.id ? 'border-realize bg-realize/5' : 'border-borda hover:border-slate-300')}>
                    <Store className="text-realize" size={22} />
                    <div className="mt-2 font-bold">{u.nome}</div>
                    <div className="text-sm text-slate-500">{db.motos.filter((m) => m.unidadeId === u.id && m.status === 'disponivel').length} motos disponíveis</div>
                  </button>
                ))}
              </div>
            </>
          )}

          {passo === 1 && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Quem está comprando?</h2>
                <Botao variante="secundario" tamanho="sm" icone={<UserPlus size={16} />} onClick={() => setNovoCli(true)}>Cadastrar novo cliente</Botao>
              </div>
              <Busca valor={buscaCli} onChange={setBuscaCli} placeholder="Buscar por nome, CPF ou telefone…" />
              <ul className="mt-3 max-h-[380px] divide-y divide-borda overflow-y-auto rounded-xl border border-borda">
                {clientes.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => { setCId(c.id); setPasso(2); }} className={cx('flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50', cId === c.id && 'bg-realize/5')}>
                      <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border-2', cId === c.id ? 'border-realize bg-realize text-white' : 'border-slate-300')}>{cId === c.id && <Check size={14} />}</span>
                      <div className="min-w-0"><div className="font-semibold">{c.nome}</div><div className="text-sm text-slate-500">{c.cpf} · {c.telefone}</div></div>
                    </button>
                  </li>
                ))}
                {clientes.length === 0 && <li><Vazio titulo="Nenhum cliente encontrado" acao={<Botao tamanho="sm" icone={<UserPlus size={16} />} onClick={() => setNovoCli(true)}>Cadastrar agora</Botao>} /></li>}
              </ul>
            </>
          )}

          {passo === 2 && (
            <>
              <h2 className="mb-3 text-lg font-bold">O que está sendo vendido?</h2>
              <Busca valor={buscaItem} onChange={setBuscaItem} placeholder="Filtrar motos e peças…" />
              <h3 className="mb-2 mt-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500"><Bike size={16} /> Motos nesta unidade</h3>
              {motosUn.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Nenhuma moto disponível nesta unidade. Você pode transferir uma moto de outra unidade.</p> : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {motosUn.filter((m) => !buscaItem || normaliza(`${m.modelo} ${m.cor} ${m.serie}`).includes(normaliza(buscaItem))).map((m) => {
                    const sel = motoIds.includes(m.id);
                    return (
                      <button key={m.id} onClick={() => setMotoIds((s) => (sel ? s.filter((x) => x !== m.id) : [...s, m.id]))}
                        className={cx('flex items-start gap-3 rounded-xl border-2 p-3 text-left', sel ? 'border-realize bg-realize/5' : 'border-borda hover:border-slate-300')}>
                        <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2', sel ? 'border-realize bg-realize text-white' : 'border-slate-300')}>{sel && <Check size={14} />}</span>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold">{m.modelo} · {m.cor}</div>
                          <div className="font-mono text-xs text-slate-500">{m.serie}</div>
                          <div className="mt-1 flex items-center justify-between gap-2"><b>{fmtMoeda(m.preco)}</b>{m.status === 'reservada' && <SeloMoto s="reservada" />}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              <h3 className="mb-2 mt-5 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500"><Package size={16} /> Peças e acessórios</h3>
              <ul className="divide-y divide-borda rounded-xl border border-borda">
                {pecasUn.filter((p) => !buscaItem || normaliza(`${p.nome} ${p.sku}`).includes(normaliza(buscaItem))).map((p) => {
                  const q = pecas[p.id] ?? 0;
                  const max = p.saldo[uId] ?? 0;
                  return (
                    <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.nome}</div><div className="text-xs text-slate-500">{fmtMoeda(p.preco)} · {max} em estoque</div></div>
                      <div className="flex items-center gap-1">
                        <button aria-label="Diminuir" onClick={() => setPecas((s) => ({ ...s, [p.id]: Math.max(0, q - 1) }))} className="grid h-9 w-9 place-items-center rounded-lg border border-borda disabled:opacity-40" disabled={q === 0}><Minus size={16} /></button>
                        <span className="w-8 text-center font-bold tabular-nums">{q}</span>
                        <button aria-label="Aumentar" onClick={() => setPecas((s) => ({ ...s, [p.id]: Math.min(max, q + 1) }))} className="grid h-9 w-9 place-items-center rounded-lg border border-borda disabled:opacity-40" disabled={q >= max}><Plus size={16} /></button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {passo === 3 && (
            <>
              <h2 className="mb-3 text-lg font-bold">Forma de pagamento</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PAGAMENTOS.map((p) => (
                  <button key={p} onClick={() => setPagamento(p)} className={cx('h-12 rounded-xl border-2 px-3 text-sm font-semibold', pagamento === p ? 'border-realize bg-realize/5 text-realize' : 'border-borda hover:border-slate-300')}>{p}</button>
                ))}
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Desconto (R$) — opcional"><Entrada type="number" min={0} step="0.01" value={desconto || ''} onChange={(e) => setDesconto(Number(e.target.value))} placeholder="0,00" /></Campo>
                <Campo rotulo="Observações" className="sm:col-span-2"><Texto value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex: entrega no sábado, parcelado em 10x…" /></Campo>
              </div>
            </>
          )}

          <div className="mt-6 flex justify-between gap-2 border-t border-borda pt-4">
            <Botao variante="fantasma" icone={<ArrowLeft size={18} />} onClick={() => setPasso((p) => p - 1)} disabled={passo === 0}>Voltar</Botao>
            {passo < 3
              ? <Botao onClick={() => setPasso((p) => p + 1)} disabled={!podeAvancar}>Continuar <ArrowRight size={18} /></Botao>
              : <Botao tamanho="lg" onClick={confirmar} icone={<Check size={20} />}>Confirmar venda</Botao>}
          </div>
        </Cartao>
      </div>

      {/* Resumo */}
      <aside className="lg:sticky lg:top-24 h-fit">
        <Cartao titulo="Resumo da venda">
          <dl className="space-y-3 p-4 text-sm">
            <div><dt className="text-xs text-slate-500">Unidade</dt><dd className="font-semibold">{db.unidades.find((u) => u.id === uId)?.nome ?? '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Cliente</dt><dd className="font-semibold">{cli(cId)?.nome ?? '—'}</dd></div>
            <div>
              <dt className="text-xs text-slate-500">Itens</dt>
              <dd>
                {motoIds.length + itensPeca.length === 0 && '—'}
                <ul className="space-y-1">
                  {motoIds.map((id) => { const m = db.motos.find((x) => x.id === id)!; return <li key={id} className="flex justify-between gap-2"><span>{m.modelo} {m.cor}</span><span className="tabular-nums">{fmtMoeda(m.preco)}</span></li>; })}
                  {itensPeca.map(([id, q]) => { const p = db.pecas.find((x) => x.id === id)!; return <li key={id} className="flex justify-between gap-2"><span>{q} × {p.nome}</span><span className="tabular-nums">{fmtMoeda(q * p.preco)}</span></li>; })}
                </ul>
              </dd>
            </div>
            {desconto > 0 && <div className="flex justify-between text-emerald-700"><span>Desconto</span><span>− {fmtMoeda(desconto)}</span></div>}
            <div className="flex items-end justify-between border-t border-borda pt-3"><span className="font-semibold">Total</span><span className="text-2xl font-extrabold text-grafite tabular-nums">{fmtMoeda(total)}</span></div>
            {motoIds.length > 0 && <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">A 1ª revisão trimestral será agendada automaticamente para {fmtData(somaDias(hoje(), 90))}.</p>}
          </dl>
        </Cartao>
      </aside>

      {novoCli && <ClienteForm unidadePadrao={uId} onFechar={() => setNovoCli(false)} onSalvo={(id) => { setCId(id); setPasso(2); }} />}
    </div>
  );
}

const Feito = ({ children }: { children: React.ReactNode }) => (
  <li className="flex items-start gap-2"><CircleCheck size={20} className="mt-0.5 shrink-0 text-emerald-600" /><span>{children}</span></li>
);

function Historico() {
  const { db } = useStore();
  const { noFiltro, un, cli } = useConsultas();
  const { abrir } = useNav();
  const [busca, setBusca] = useState('');
  const vendas = db.vendas
    .filter((v) => noFiltro(v.unidadeId))
    .filter((v) => !busca || normaliza(`${cli(v.clienteId)?.nome} ${v.numero} ${v.itens.map((i) => i.descricao).join(' ')}`).includes(normaliza(busca)))
    .sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero);
  return (
    <Cartao>
      <div className="border-b border-borda p-3"><Busca valor={busca} onChange={setBusca} placeholder="Buscar por cliente, número ou item…" /></div>
      <Lista
        linhas={vendas}
        chave={(v) => v.id}
        onLinha={(v) => abrir({ tipo: 'cliente', id: v.clienteId, aba: 'compras' })}
        colunas={[
          { rotulo: 'Nº', render: (v) => <b>{v.numero}</b>, esconderCel: true },
          { rotulo: 'Cliente', principal: true, render: (v) => <span><span className="md:hidden">Nº {v.numero} · </span>{cli(v.clienteId)?.nome}</span> },
          { rotulo: 'Data', render: (v) => fmtData(v.data) },
          { rotulo: 'Itens', render: (v) => v.itens.map((i) => (i.qtd > 1 ? `${i.qtd} × ` : '') + i.descricao.split(' — ')[0]).join(', '), className: 'max-w-[280px] truncate' },
          { rotulo: 'Unidade', render: (v) => un(v.unidadeId)?.nome, esconderCel: true },
          { rotulo: 'Pagamento', render: (v) => v.pagamento, esconderCel: true },
          { rotulo: 'Total', direita: true, render: (v) => <b>{fmtMoeda(v.total)}</b> },
        ]}
        acoes={(v) => <Botao tamanho="sm" variante="secundario" icone={<FileText size={15} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => reciboVenda(x, v.id) })}>PDF</Botao>}
      />
    </Cartao>
  );
}
