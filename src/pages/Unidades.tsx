import { useState } from 'react';
import { Plus, Pencil, Phone, User, ArrowLeftRight, ArrowRight, Check, X, Bike, Package, Store } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav } from '../nav';
import type { Transferencia, Unidade } from '../types';
import { Abas, Botao, Cabecalho, Campo, Cartao, Confirmar, Entrada, Lista, Modal, Selecao, Selo, Texto, cx } from '../ui';
import { fmtDataHora, fmtTel, uid } from '../utils';

export default function Unidades() {
  const { db, pode } = useStore();
  const { abrir } = useNav();
  const [aba, setAba] = useState<'unidades' | 'transito' | 'historico'>('unidades');
  const [editando, setEditando] = useState<Unidade | null>(null);
  const emTransito = db.transferencias.filter((t) => t.status === 'transito');

  return (
    <div>
      <Cabecalho titulo="Unidades e Transferências" descricao="Lojas da rede e movimentação de motos e peças entre elas."
        acoes={<>
          {pode('transferir') && <Botao variante="secundario" icone={<ArrowLeftRight size={18} />} onClick={() => abrir({ tipo: 'transferencia' })}>Nova transferência</Botao>}
          {pode('gerirUnidades') && <Botao icone={<Plus size={18} />} onClick={() => setEditando({ id: uid(), nome: '', local: '', telefone: '', responsavel: '', ativa: true })}>Nova unidade</Botao>}
        </>} />
      <Abas ativa={aba} onTroca={setAba} abas={[
        { id: 'unidades', rotulo: 'Unidades', qtd: db.unidades.length },
        { id: 'transito', rotulo: 'Em trânsito', qtd: emTransito.length, tom: 'bg-amber-500' },
        { id: 'historico', rotulo: 'Histórico de transferências' },
      ]} />

      {aba === 'unidades' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {db.unidades.map((u) => {
            const disp = db.motos.filter((m) => m.unidadeId === u.id && m.status === 'disponivel').length;
            const estoque = db.motos.filter((m) => m.unidadeId === u.id && m.status !== 'vendida').length;
            const alertas = db.pecas.filter((p) => (p.saldo[u.id] ?? 0) < p.minimo).length;
            const clientes = db.clientes.filter((c) => c.unidadeId === u.id).length;
            return (
              <Cartao key={u.id} className={cx('overflow-hidden', !u.ativa && 'opacity-60')}>
                <div className="flex items-start gap-3 bg-preto px-4 py-4 text-white">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-realize"><Store size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{u.nome}</div>
                    <div className="text-sm text-zinc-400">{u.local}</div>
                  </div>
                  <Selo tom={u.ativa ? 'verde' : 'cinza'}>{u.ativa ? 'Ativa' : 'Inativa'}</Selo>
                </div>
                <div className="grid grid-cols-3 divide-x divide-borda border-b border-borda text-center">
                  <div className="p-3"><div className="text-2xl font-extrabold">{disp}</div><div className="text-xs text-slate-500">disponíveis</div></div>
                  <div className="p-3"><div className="text-2xl font-extrabold">{estoque}</div><div className="text-xs text-slate-500">motos no estoque</div></div>
                  <div className="p-3"><div className={cx('text-2xl font-extrabold', alertas && 'text-amber-600')}>{alertas}</div><div className="text-xs text-slate-500">peças em alerta</div></div>
                </div>
                <div className="space-y-1.5 p-4 text-sm text-slate-600">
                  <div className="flex items-center gap-2"><User size={15} /> {u.responsavel || '—'}</div>
                  <div className="flex items-center gap-2"><Phone size={15} /> {u.telefone || '—'}</div>
                  <div className="text-xs text-slate-500">{clientes} clientes cadastrados aqui</div>
                </div>
                {pode('gerirUnidades') && <div className="border-t border-borda p-3"><Botao tamanho="sm" variante="secundario" icone={<Pencil size={15} />} onClick={() => setEditando(u)}>Editar</Botao></div>}
              </Cartao>
            );
          })}
        </div>
      )}
      {aba === 'transito' && <ListaTransf lista={emTransito} />}
      {aba === 'historico' && <ListaTransf lista={db.transferencias.filter((t) => t.status !== 'transito')} />}
      {editando && <UnidadeForm u={editando} onFechar={() => setEditando(null)} />}
    </div>
  );
}

function ListaTransf({ lista }: { lista: Transferencia[] }) {
  const { db, pode, acoes } = useStore();
  const { un, noFiltro } = useConsultas();
  const [conf, setConf] = useState<{ t: Transferencia; acao: 'receber' | 'cancelar' } | null>(null);
  const linhas = lista.filter((t) => noFiltro(t.origemId) || noFiltro(t.destinoId)).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
  const desc = (t: Transferencia) => {
    if (t.tipo === 'moto') {
      const m = db.motos.find((x) => x.id === t.motoId);
      return <span className="flex items-center gap-2"><Bike size={16} className="shrink-0 text-realize" /><span>{m?.modelo} {m?.cor} <span className="font-mono text-xs text-slate-500">{m?.serie}</span></span></span>;
    }
    const p = db.pecas.find((x) => x.id === t.pecaId);
    return <span className="flex items-center gap-2"><Package size={16} className="shrink-0 text-realize" />{t.qtd} × {p?.nome}</span>;
  };
  return (
    <Cartao>
      <Lista
        linhas={linhas}
        chave={(t) => t.id}
        colunas={[
          { rotulo: 'Item', principal: true, render: desc },
          { rotulo: 'Rota', render: (t) => <span className="flex flex-wrap items-center gap-1 whitespace-nowrap">{un(t.origemId)?.nome.replace('Unidade ', '')} <ArrowRight size={14} /> {un(t.destinoId)?.nome.replace('Unidade ', '')}</span> },
          { rotulo: 'Data', render: (t) => fmtDataHora(t.status === 'transito' ? t.criadaEm : t.atualizadaEm) },
          { rotulo: 'Status', render: (t) => <Selo tom={t.status === 'transito' ? 'ambar' : t.status === 'recebido' ? 'verde' : 'cinza'}>{t.status === 'transito' ? 'Em Trânsito' : t.status === 'recebido' ? 'Recebido' : 'Cancelado'}</Selo> },
          { rotulo: 'Obs.', render: (t) => t.obs || '—', esconderCel: true, className: 'max-w-[240px] text-slate-500' },
        ]}
        acoes={pode('transferir') ? (t) => t.status === 'transito' && (
          <>
            <Botao tamanho="sm" variante="sucesso" icone={<Check size={15} />} onClick={() => setConf({ t, acao: 'receber' })}>Confirmar Recebimento</Botao>
            <Botao tamanho="sm" variante="fantasma" icone={<X size={15} />} onClick={() => setConf({ t, acao: 'cancelar' })}>Cancelar</Botao>
          </>
        ) : undefined}
      />
      {conf && (
        <Confirmar
          titulo={conf.acao === 'receber' ? 'Confirmar recebimento?' : 'Cancelar transferência?'}
          texto={conf.acao === 'receber'
            ? <>O item passa para o estoque da <b>{un(conf.t.destinoId)?.nome}</b> e o histórico é registrado.</>
            : <>O item volta para o estoque da <b>{un(conf.t.origemId)?.nome}</b>.</>}
          rotulo={conf.acao === 'receber' ? 'Confirmar recebimento' : 'Cancelar transferência'}
          perigo={conf.acao === 'cancelar'}
          onNao={() => setConf(null)}
          onSim={() => { conf.acao === 'receber' ? acoes.receberTransferencia(conf.t.id) : acoes.cancelarTransferencia(conf.t.id); setConf(null); }}
        />
      )}
    </Cartao>
  );
}

function UnidadeForm({ u, onFechar }: { u: Unidade; onFechar: () => void }) {
  const { acoes, db } = useStore();
  const [x, setX] = useState(u);
  const novo = !db.unidades.some((y) => y.id === u.id);
  const set = <K extends keyof Unidade>(k: K, v: Unidade[K]) => setX((o) => ({ ...o, [k]: v }));
  return (
    <Modal titulo={novo ? 'Nova unidade' : 'Editar unidade'} onFechar={onFechar}
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={() => acoes.salvarUnidade(x).ok && onFechar()}>Salvar unidade</Botao></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome da unidade" obrigatorio className="sm:col-span-2"><Entrada value={x.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Ex: Unidade Leste" autoFocus /></Campo>
        <Campo rotulo="Cidade / bairro"><Entrada value={x.local} onChange={(e) => set('local', e.target.value)} /></Campo>
        <Campo rotulo="Telefone"><Entrada inputMode="tel" value={x.telefone} onChange={(e) => set('telefone', fmtTel(e.target.value))} /></Campo>
        <Campo rotulo="Responsável"><Entrada value={x.responsavel} onChange={(e) => set('responsavel', e.target.value)} /></Campo>
        <Campo rotulo="Status"><Selecao value={x.ativa ? 's' : 'n'} onChange={(e) => set('ativa', e.target.value === 's')}><option value="s">Ativa</option><option value="n">Inativa</option></Selecao></Campo>
      </div>
    </Modal>
  );
}

export function NovaTransferenciaForm({ item, motoId, pecaId }: { item?: 'moto' | 'peca'; motoId?: string; pecaId?: string }) {
  const { db, unidade, acoes } = useStore();
  const { fechar } = useNav();
  const motoPre = db.motos.find((m) => m.id === motoId);
  const ativas = db.unidades.filter((u) => u.ativa);
  const [tipo, setTipo] = useState<'moto' | 'peca'>(item ?? 'moto');
  const [origem, setOrigem] = useState(motoPre?.unidadeId ?? (unidade !== 'todas' ? unidade : ativas[0]?.id ?? ''));
  const [destino, setDestino] = useState(ativas.find((u) => u.id !== origem)?.id ?? '');
  const [mId, setMId] = useState(motoId ?? '');
  const [pId, setPId] = useState(pecaId ?? '');
  const [qtd, setQtd] = useState(1);
  const [obs, setObs] = useState('');
  const motos = db.motos.filter((m) => m.unidadeId === origem && (m.status === 'disponivel' || m.status === 'reservada'));
  const saldo = db.pecas.find((p) => p.id === pId)?.saldo[origem] ?? 0;
  const enviar = () => {
    const r = acoes.criarTransferencia({ tipo, motoId: tipo === 'moto' ? mId : undefined, pecaId: tipo === 'peca' ? pId : undefined, qtd: tipo === 'peca' ? qtd : undefined, origemId: origem, destinoId: destino, obs });
    if (r.ok) fechar();
  };
  return (
    <Modal titulo="Nova transferência" subtitulo="O item fica “Em Trânsito” até o recebimento ser confirmado no destino." onFechar={fechar}
      rodape={<><Botao variante="secundario" onClick={fechar}>Cancelar</Botao><Botao icone={<ArrowLeftRight size={18} />} onClick={enviar} disabled={tipo === 'moto' ? !mId : !pId}>Enviar transferência</Botao></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(['moto', 'peca'] as const).map((t) => (
            <button key={t} onClick={() => setTipo(t)} className={cx('flex h-12 items-center justify-center gap-2 rounded-lg border-2 font-semibold', tipo === t ? 'border-realize bg-realize/5 text-realize' : 'border-borda')}>
              {t === 'moto' ? <><Bike size={18} /> Moto</> : <><Package size={18} /> Peças</>}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Origem" obrigatorio><Selecao value={origem} onChange={(e) => { setOrigem(e.target.value); setMId(''); }}>{ativas.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao></Campo>
          <Campo rotulo="Destino" obrigatorio><Selecao value={destino} onChange={(e) => setDestino(e.target.value)}>{ativas.filter((u) => u.id !== origem).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao></Campo>
        </div>
        {tipo === 'moto' ? (
          <Campo rotulo="Moto (por número de série)" obrigatorio dica={motos.length === 0 ? 'Nenhuma moto disponível nesta origem.' : undefined}>
            <Selecao value={mId} onChange={(e) => setMId(e.target.value)}>
              <option value="">Selecione…</option>
              {motos.map((m) => <option key={m.id} value={m.id}>{m.serie} — {m.modelo} {m.cor}</option>)}
            </Selecao>
          </Campo>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Campo rotulo="Peça" obrigatorio>
              <Selecao value={pId} onChange={(e) => setPId(e.target.value)}>
                <option value="">Selecione…</option>
                {db.pecas.map((p) => <option key={p.id} value={p.id} disabled={(p.saldo[origem] ?? 0) === 0}>{p.nome} — saldo {p.saldo[origem] ?? 0}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Quantidade" obrigatorio dica={pId ? `Máx. ${saldo}` : undefined}><Entrada type="number" min={1} max={saldo} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} /></Campo>
          </div>
        )}
        <Campo rotulo="Observação"><Texto value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex: pedido do cliente da Zona Sul" /></Campo>
      </div>
    </Modal>
  );
}
