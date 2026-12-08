import { useMemo, useState } from 'react';
import { Plus, ArrowLeftRight, Pencil, Bike, Battery, Gauge, Zap, User, Wrench, ShoppingCart, PackagePlus, CalendarClock, FileText, ShieldCheck } from 'lucide-react';
import { fichaMoto, certificadoGarantia } from '../pdf/documentos';
import { useConsultas, useStore } from '../store';
import { useNav } from '../nav';
import type { Moto, StatusMoto } from '../types';
import { Abas, Botao, Busca, Cabecalho, Campo, Cartao, Entrada, Info2, Lista, Modal, Selecao, SeloMoto, SeloOS, SeloRevisao, Texto, ROTULO_MOTO, cx } from '../ui';
import { fmtData, fmtDataHora, fmtMoeda, garantiaAte, hoje, normaliza, ordinal, situacaoRevisao, uid } from '../utils';

const STATUS: (StatusMoto | 'todas')[] = ['todas', 'disponivel', 'reservada', 'montagem', 'manutencao', 'transferencia', 'vendida'];

export default function Motos() {
  const { db, pode, unidade } = useStore();
  const { noFiltro, un } = useConsultas();
  const { abrir, filtroInicial } = useNav();
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState<StatusMoto | 'todas'>((filtroInicial as StatusMoto) ?? 'todas');
  const [editando, setEditando] = useState<Moto | null>(null);
  const verCusto = pode('verCusto');

  const base = db.motos.filter((m) => noFiltro(m.unidadeId));
  const lista = useMemo(() => {
    const q = normaliza(busca);
    return base
      .filter((m) => status === 'todas' || m.status === status)
      .filter((m) => !q || normaliza(`${m.modelo} ${m.marca} ${m.cor} ${m.serie}`).includes(q))
      .sort((a, b) => STATUS.indexOf(a.status) - STATUS.indexOf(b.status) || a.modelo.localeCompare(b.modelo));
  }, [base, busca, status]);

  const nova = (): Moto => ({
    id: uid(), modelo: '', marca: 'Realize City', cor: '', potenciaW: 1000, bateria: 'Lítio 60V 20Ah', autonomiaKm: 50, serie: '',
    custo: 0, preco: 0, unidadeId: unidade !== 'todas' ? unidade : db.unidades.find((u) => u.ativa)?.id ?? '', entrada: hoje(), obs: '', status: 'disponivel',
  });

  return (
    <div>
      <Cabecalho
        titulo="Estoque de Motos"
        descricao="Controle unitário por número de chassi/série."
        acoes={pode('cadastrarProduto') && <Botao icone={<Plus size={18} />} onClick={() => setEditando(nova())}>Cadastrar moto</Botao>}
      />
      <Abas
        ativa={status}
        onTroca={setStatus}
        abas={STATUS.map((s) => ({
          id: s,
          rotulo: s === 'todas' ? 'Todas' : ROTULO_MOTO[s],
          qtd: s === 'todas' ? base.length : base.filter((m) => m.status === s).length,
        }))}
      />
      <Cartao>
        <div className="border-b border-borda p-3">
          <Busca valor={busca} onChange={setBusca} placeholder="Buscar por modelo, cor ou número de série…" />
        </div>
        <Lista
          linhas={lista}
          chave={(m) => m.id}
          onLinha={(m) => abrir({ tipo: 'moto', id: m.id })}
          colunas={[
            { rotulo: 'Moto', principal: true, render: (m) => (
              <div className="flex items-center gap-3">
                <span className="hidden md:grid h-10 w-10 place-items-center rounded-lg bg-slate-100 text-grafite"><Bike size={20} /></span>
                <div><div className="font-semibold text-grafite">{m.modelo} <span className="font-normal text-slate-500">· {m.cor}</span></div><div className="text-xs text-slate-500 font-mono">{m.serie}</div></div>
              </div>) },
            { rotulo: 'Potência', render: (m) => `${m.potenciaW} W`, esconderCel: true },
            { rotulo: 'Unidade', render: (m) => un(m.unidadeId)?.nome },
            { rotulo: 'Status', render: (m) => <SeloMoto s={m.status} /> },
            ...(verCusto ? [{ rotulo: 'Custo', direita: true, render: (m: Moto) => fmtMoeda(m.custo), esconderCel: true }] : []),
            { rotulo: 'Preço', direita: true, render: (m) => <b>{fmtMoeda(m.preco)}</b> },
          ]}
          acoes={pode('transferir') ? (m) => (m.status === 'disponivel' || m.status === 'reservada') && (
            <Botao tamanho="sm" variante="secundario" icone={<ArrowLeftRight size={15} />} onClick={() => abrir({ tipo: 'transferencia', item: 'moto', motoId: m.id })}>Transferir</Botao>
          ) : undefined}
        />
      </Cartao>
      {editando && <MotoForm moto={editando} onFechar={() => setEditando(null)} />}
    </div>
  );
}

export function MotoForm({ moto, onFechar }: { moto: Moto; onFechar: () => void }) {
  const { db, pode, acoes } = useStore();
  const [m, setM] = useState(moto);
  const novo = !db.motos.some((x) => x.id === moto.id);
  const set = <K extends keyof Moto>(k: K, v: Moto[K]) => setM((o) => ({ ...o, [k]: v }));
  const salvar = () => acoes.salvarMoto(m).ok && onFechar();
  return (
    <Modal titulo={novo ? 'Cadastrar moto' : 'Editar moto'} subtitulo="Campos com * são obrigatórios." largura="lg" onFechar={onFechar}
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={salvar}>Salvar moto</Botao></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Modelo" obrigatorio><Entrada value={m.modelo} onChange={(e) => set('modelo', e.target.value)} placeholder="Ex: Urban 1000" autoFocus /></Campo>
        <Campo rotulo="Marca / linha"><Entrada value={m.marca} onChange={(e) => set('marca', e.target.value)} /></Campo>
        <Campo rotulo="Número de chassi / série" obrigatorio dica="Único para cada moto."><Entrada value={m.serie} onChange={(e) => set('serie', e.target.value)} className="font-mono uppercase" /></Campo>
        <Campo rotulo="Cor"><Entrada value={m.cor} onChange={(e) => set('cor', e.target.value)} /></Campo>
        <Campo rotulo="Potência do motor (W)"><Entrada type="number" min={0} value={m.potenciaW} onChange={(e) => set('potenciaW', Number(e.target.value))} /></Campo>
        <Campo rotulo="Bateria (tipo / voltagem)"><Entrada value={m.bateria} onChange={(e) => set('bateria', e.target.value)} /></Campo>
        <Campo rotulo="Autonomia aproximada (km)"><Entrada type="number" min={0} value={m.autonomiaKm} onChange={(e) => set('autonomiaKm', Number(e.target.value))} /></Campo>
        <Campo rotulo="Unidade atual" obrigatorio>
          <Selecao value={m.unidadeId} onChange={(e) => set('unidadeId', e.target.value)} disabled={!novo}>
            {db.unidades.filter((u) => u.ativa).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </Selecao>
        </Campo>
        {pode('verCusto') && <Campo rotulo="Preço de custo (R$)"><Entrada type="number" min={0} step="0.01" value={m.custo} onChange={(e) => set('custo', Number(e.target.value))} /></Campo>}
        <Campo rotulo="Preço de venda (R$)" obrigatorio><Entrada type="number" min={0} step="0.01" value={m.preco} onChange={(e) => set('preco', Number(e.target.value))} /></Campo>
        <Campo rotulo="Data de entrada"><Entrada type="date" value={m.entrada} onChange={(e) => set('entrada', e.target.value)} /></Campo>
        {novo && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 self-end rounded-lg border border-borda px-3 py-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[#C8102E]" checked={m.status === 'montagem'} onChange={(e) => set('status', e.target.checked ? 'montagem' : 'disponivel')} />
            Chegou desmontada (precisa de montagem)
          </label>
        )}
        <Campo rotulo="Observações" className="sm:col-span-2"><Texto value={m.obs} onChange={(e) => set('obs', e.target.value)} /></Campo>
      </div>
      {!novo && <p className="mt-3 text-xs text-slate-500">Para mudar a unidade, use uma transferência — assim o histórico fica registrado.</p>}
    </Modal>
  );
}

export function FichaMoto({ id }: { id: string }) {
  const { db, pode, acoes } = useStore();
  const { un, cli } = useConsultas();
  const { fechar, abrir, ir } = useNav();
  const [editar, setEditar] = useState(false);
  const m = db.motos.find((x) => x.id === id);
  if (!m) return null;
  const c = cli(m.clienteId);
  const revs = db.revisoes.filter((r) => r.motoId === m.id).sort((a, b) => a.ciclo - b.ciclo);
  const oss = db.os.filter((o) => o.motoId === m.id).sort((a, b) => b.abertura.localeCompare(a.abertura));
  const hist = db.eventos.filter((e) => e.motoId === m.id).sort((a, b) => b.data.localeCompare(a.data));
  const gar = garantiaAte(m.dataVenda);
  const podeMudar = m.status !== 'vendida' && m.status !== 'transferencia';

  return (
    <Modal titulo={`${m.modelo} · ${m.cor}`} subtitulo={`Série ${m.serie}`} largura="lg" onFechar={fechar}
      rodape={<>
        <Botao variante="secundario" icone={<FileText size={16} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => fichaMoto(x, m.id) })}>Ficha em PDF</Botao>
        {m.status === 'vendida' && <Botao variante="secundario" icone={<ShieldCheck size={16} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => certificadoGarantia(x, m.id) })}>Garantia</Botao>}
        {pode('cadastrarProduto') && <Botao variante="secundario" icone={<Pencil size={16} />} onClick={() => setEditar(true)}>Editar</Botao>}
        {pode('transferir') && podeMudar && m.status !== 'manutencao' && <Botao variante="secundario" icone={<ArrowLeftRight size={16} />} onClick={() => abrir({ tipo: 'transferencia', item: 'moto', motoId: m.id })}>Transferir</Botao>}
        {pode('vender') && m.status === 'disponivel' && <Botao icone={<ShoppingCart size={16} />} onClick={() => ir('vendas', `moto:${m.id}`)}>Vender esta moto</Botao>}
        {pode('oficina') && m.status === 'vendida' && c && <Botao icone={<Wrench size={16} />} onClick={() => abrir({ tipo: 'novaOS', clienteId: c.id, motoId: m.id })}>Abrir OS</Botao>}
        {pode('oficina') && m.status === 'montagem' && <Botao icone={<Wrench size={16} />} onClick={() => abrir({ tipo: 'novaOS', tipoOS: 'Montagem', motoId: m.id })}>Registrar montagem</Botao>}
      </>}>
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4">
        <SeloMoto s={m.status} />
        <span className="text-sm text-slate-600">{un(m.unidadeId)?.nome}</span>
        <span className="ml-auto text-2xl font-extrabold text-grafite">{fmtMoeda(m.preco)}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Info2 rotulo="Marca / linha">{m.marca}</Info2>
        <Info2 rotulo="Potência"><span className="inline-flex items-center gap-1"><Zap size={14} className="text-realize" />{m.potenciaW} W</span></Info2>
        <Info2 rotulo="Bateria"><span className="inline-flex items-center gap-1"><Battery size={14} className="text-realize" />{m.bateria}</span></Info2>
        <Info2 rotulo="Autonomia"><span className="inline-flex items-center gap-1"><Gauge size={14} className="text-realize" />~{m.autonomiaKm} km</span></Info2>
        <Info2 rotulo="Entrada no estoque">{fmtData(m.entrada)}</Info2>
        {pode('verCusto') && <Info2 rotulo="Preço de custo">{fmtMoeda(m.custo)}</Info2>}
        {m.dataVenda && <Info2 rotulo="Data da venda">{fmtData(m.dataVenda)}</Info2>}
        {gar && <Info2 rotulo="Garantia até">{fmtData(gar)} {gar >= hoje() ? <span className="text-emerald-700">(vigente)</span> : <span className="text-slate-500">(vencida)</span>}</Info2>}
      </dl>
      {m.obs && <p className="mt-4 rounded-lg border border-borda p-3 text-sm text-slate-700">{m.obs}</p>}

      {podeMudar && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-600">Mudar status:</span>
          {(['disponivel', 'reservada', 'manutencao', 'montagem'] as StatusMoto[]).map((s) => (
            <button key={s} onClick={() => acoes.alterarStatusMoto(m.id, s)} disabled={m.status === s}
              className={cx('h-9 rounded-lg border px-3 text-sm font-medium', m.status === s ? 'border-grafite bg-grafite text-white' : 'border-borda bg-white hover:bg-slate-50')}>
              {ROTULO_MOTO[s]}
            </button>
          ))}
        </div>
      )}

      {c && (
        <button onClick={() => abrir({ tipo: 'cliente', id: c.id })} className="mt-5 flex w-full items-center gap-3 rounded-xl border border-borda p-4 text-left hover:bg-slate-50">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-realize/10 text-realize"><User size={18} /></span>
          <div><div className="text-xs text-slate-500">Cliente comprador</div><div className="font-semibold">{c.nome}</div></div>
        </button>
      )}

      {revs.length > 0 && (
        <div className="mt-6">
          <h4 className="mb-2 font-bold text-grafite">Revisões trimestrais</h4>
          <ul className="divide-y divide-borda rounded-xl border border-borda">
            {revs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                <CalendarClock size={16} className="text-slate-400" />
                <span className="font-medium">{ordinal(r.ciclo)}</span>
                <span className="text-slate-500">prevista {fmtData(r.prevista)}{r.concluidaEm && ` · feita ${fmtData(r.concluidaEm)}`}</span>
                <span className="ml-auto"><SeloRevisao s={situacaoRevisao(r)} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {oss.length > 0 && (
        <div className="mt-6">
          <h4 className="mb-2 font-bold text-grafite">Ordens de serviço</h4>
          <ul className="divide-y divide-borda rounded-xl border border-borda">
            {oss.map((o) => (
              <li key={o.id}>
                <button onClick={() => abrir({ tipo: 'os', id: o.id })} className="flex w-full flex-wrap items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
                  <span className="font-semibold">OS nº {o.numero}</span><span className="text-slate-500">{o.tipo} · {fmtData(o.abertura)}</span>
                  <span className="ml-auto"><SeloOS s={o.status} /></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6">
        <h4 className="mb-2 font-bold text-grafite">Histórico completo</h4>
        <ol className="relative ml-2 border-l-2 border-borda">
          {hist.map((e) => (
            <li key={e.id} className="mb-3 ml-4">
              <span className={cx('absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full ring-2 ring-white', e.tipo === 'venda' ? 'bg-realize' : e.tipo === 'transferencia' ? 'bg-amber-500' : e.tipo === 'entrada' ? 'bg-emerald-600' : 'bg-grafite')} />
              <div className="text-sm text-grafite">{e.texto}</div>
              <div className="text-xs text-slate-500">{fmtDataHora(e.data)}</div>
            </li>
          ))}
          {hist.length === 0 && <li className="ml-4 text-sm text-slate-500"><PackagePlus size={14} className="inline" /> Sem registros.</li>}
        </ol>
      </div>
      {editar && <MotoForm moto={m} onFechar={() => setEditar(false)} />}
    </Modal>
  );
}
