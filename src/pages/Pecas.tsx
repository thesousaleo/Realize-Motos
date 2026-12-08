import { useMemo, useState } from 'react';
import { Plus, PackagePlus, SlidersHorizontal, ArrowLeftRight, Pencil, TriangleAlert } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav } from '../nav';
import { CATEGORIAS, type Peca, type TipoMovPeca } from '../types';
import { Abas, Botao, Busca, Cabecalho, Campo, Cartao, Entrada, Lista, Modal, Selecao, Selo, Texto, cx } from '../ui';
import { fmtDataHora, fmtMoeda, normaliza, uid } from '../utils';

const ROTULO_MOV: Record<TipoMovPeca, string> = {
  entrada: 'Entrada (compra)', ajuste: 'Ajuste manual', transf_saida: 'Transferência (saída)', transf_entrada: 'Transferência (entrada)',
  transf_estorno: 'Transferência cancelada', os: 'Uso em OS', venda: 'Venda',
};

export default function Pecas() {
  const { db, pode, unidade } = useStore();
  const { saldoFiltro, un, noFiltro } = useConsultas();
  const { filtroInicial, abrir } = useNav();
  const [aba, setAba] = useState<'todas' | 'baixo' | 'movs'>(filtroInicial === 'baixo' ? 'baixo' : 'todas');
  const [busca, setBusca] = useState('');
  const [cat, setCat] = useState('');
  const [editando, setEditando] = useState<Peca | null>(null);
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [mov, setMov] = useState<{ tipo: 'entrada' | 'ajuste'; peca: Peca } | null>(null);
  const unidades = db.unidades.filter((u) => u.ativa && noFiltro(u.id));

  const emAlerta = (p: Peca) => unidades.some((u) => (p.saldo[u.id] ?? 0) < p.minimo);
  const lista = useMemo(() => {
    const q = normaliza(busca);
    return db.pecas
      .filter((p) => (aba === 'baixo' ? emAlerta(p) : true))
      .filter((p) => !cat || p.categoria === cat)
      .filter((p) => !q || normaliza(`${p.nome} ${p.sku} ${p.categoria}`).includes(q))
      .sort((a, b) => Number(emAlerta(b)) - Number(emAlerta(a)) || a.nome.localeCompare(b.nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.pecas, busca, cat, aba, unidade]);

  const movs = db.movPecas.filter((m) => noFiltro(m.unidadeId)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 80);
  const nova = (): Peca => ({ id: uid(), nome: '', sku: '', categoria: 'Outros', custo: 0, preco: 0, minimo: 3, saldo: Object.fromEntries(db.unidades.map((u) => [u.id, 0])) });

  return (
    <div>
      <Cabecalho
        titulo="Estoque de Peças"
        descricao="Peças e insumos da oficina, com saldo separado por unidade."
        acoes={<>
          {pode('transferir') && <Botao variante="secundario" icone={<ArrowLeftRight size={18} />} onClick={() => abrir({ tipo: 'transferencia', item: 'peca' })}>Transferir peças</Botao>}
          {pode('cadastrarProduto') && <Botao icone={<Plus size={18} />} onClick={() => setEditando(nova())}>Cadastrar peça</Botao>}
        </>}
      />
      <Abas ativa={aba} onTroca={setAba} abas={[
        { id: 'todas', rotulo: 'Todas as peças', qtd: db.pecas.length },
        { id: 'baixo', rotulo: 'Abaixo do mínimo', qtd: db.pecas.filter(emAlerta).length, tom: 'bg-amber-500' },
        { id: 'movs', rotulo: 'Movimentações' },
      ]} />

      {aba !== 'movs' ? (
        <Cartao>
          <div className="flex flex-wrap gap-2 border-b border-borda p-3">
            <Busca valor={busca} onChange={setBusca} placeholder="Buscar por nome ou código…" />
            <Selecao value={cat} onChange={(e) => setCat(e.target.value)} className="!w-auto min-w-[180px]">
              <option value="">Todas as categorias</option>
              {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
            </Selecao>
          </div>
          <Lista
            linhas={lista}
            chave={(p) => p.id}
            onLinha={(p) => setDetalhe(p.id)}
            colunas={[
              { rotulo: 'Peça', principal: true, render: (p) => (
                <div className="flex items-center gap-2">
                  {emAlerta(p) && <TriangleAlert size={16} className={cx('shrink-0', unidades.some((u) => (p.saldo[u.id] ?? 0) === 0) ? 'text-red-600' : 'text-amber-600')} />}
                  <div><div className="font-semibold">{p.nome}</div><div className="font-mono text-xs text-slate-500">{p.sku}</div></div>
                </div>) },
              { rotulo: 'Categoria', render: (p) => p.categoria, esconderCel: true },
              { rotulo: unidade === 'todas' ? 'Saldo por unidade' : 'Saldo', render: (p) => (
                <div className="flex flex-wrap gap-1">
                  {unidades.map((u) => {
                    const s = p.saldo[u.id] ?? 0;
                    return (
                      <Selo key={u.id} tom={s === 0 ? 'vermelho' : s < p.minimo ? 'ambar' : 'verde'}>
                        {unidade === 'todas' && <span className="font-normal">{u.nome.replace('Unidade ', '')}</span>} {s}
                      </Selo>
                    );
                  })}
                </div>) },
              { rotulo: 'Mínimo', direita: true, render: (p) => p.minimo },
              { rotulo: 'Total', direita: true, render: (p) => <b>{saldoFiltro(p)}</b>, esconderCel: true },
              ...(pode('verCusto') ? [{ rotulo: 'Custo', direita: true, esconderCel: true, render: (p: Peca) => fmtMoeda(p.custo) }] : []),
              { rotulo: 'Venda', direita: true, render: (p) => fmtMoeda(p.preco) },
            ]}
            acoes={(p) => <>
              {pode('ajustarEstoque') && <Botao tamanho="sm" variante="secundario" icone={<PackagePlus size={15} />} onClick={() => setMov({ tipo: 'entrada', peca: p })}>Entrada</Botao>}
              {pode('ajustarEstoque') && <Botao tamanho="sm" variante="fantasma" icone={<SlidersHorizontal size={15} />} onClick={() => setMov({ tipo: 'ajuste', peca: p })}>Ajuste</Botao>}
            </>}
          />
        </Cartao>
      ) : (
        <Cartao>
          <Lista
            linhas={movs}
            chave={(m) => m.id}
            colunas={[
              { rotulo: 'Data', render: (m) => fmtDataHora(m.data) },
              { rotulo: 'Peça', principal: true, render: (m) => db.pecas.find((p) => p.id === m.pecaId)?.nome },
              { rotulo: 'Tipo', render: (m) => ROTULO_MOV[m.tipo] },
              { rotulo: 'Unidade', render: (m) => un(m.unidadeId)?.nome },
              { rotulo: 'Motivo', render: (m) => m.motivo, esconderCel: true },
              { rotulo: 'Qtd.', direita: true, render: (m) => <b className={m.qtd > 0 ? 'text-emerald-700' : 'text-red-700'}>{m.qtd > 0 ? '+' : ''}{m.qtd}</b> },
            ]}
          />
        </Cartao>
      )}

      {editando && <PecaForm peca={editando} onFechar={() => setEditando(null)} />}
      {detalhe && <PecaDetalhe id={detalhe} onFechar={() => setDetalhe(null)} onEditar={(p) => setEditando(p)} onMov={(tipo, p) => setMov({ tipo, peca: p })} />}
      {mov && <MovForm {...mov} onFechar={() => setMov(null)} />}
    </div>
  );
}

function PecaForm({ peca, onFechar }: { peca: Peca; onFechar: () => void }) {
  const { db, pode, acoes } = useStore();
  const [p, setP] = useState(peca);
  const novo = !db.pecas.some((x) => x.id === peca.id);
  const set = <K extends keyof Peca>(k: K, v: Peca[K]) => setP((o) => ({ ...o, [k]: v }));
  return (
    <Modal titulo={novo ? 'Cadastrar peça' : 'Editar peça'} onFechar={onFechar} largura="lg"
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={() => acoes.salvarPeca(p).ok && onFechar()}>Salvar peça</Botao></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome da peça" obrigatorio className="sm:col-span-2"><Entrada value={p.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Campo>
        <Campo rotulo="Código / SKU" obrigatorio><Entrada value={p.sku} onChange={(e) => set('sku', e.target.value)} className="font-mono uppercase" /></Campo>
        <Campo rotulo="Categoria"><Selecao value={p.categoria} onChange={(e) => set('categoria', e.target.value as Peca['categoria'])}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</Selecao></Campo>
        {pode('verCusto') && <Campo rotulo="Preço de custo (R$)"><Entrada type="number" min={0} step="0.01" value={p.custo} onChange={(e) => set('custo', Number(e.target.value))} /></Campo>}
        <Campo rotulo="Preço de venda (R$)"><Entrada type="number" min={0} step="0.01" value={p.preco} onChange={(e) => set('preco', Number(e.target.value))} /></Campo>
        <Campo rotulo="Estoque mínimo (por unidade)" dica="Abaixo disso a peça aparece em alerta."><Entrada type="number" min={0} value={p.minimo} onChange={(e) => set('minimo', Number(e.target.value))} /></Campo>
      </div>
      {novo && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium text-slate-700">Saldo inicial por unidade</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {db.unidades.filter((u) => u.ativa).map((u) => (
              <Campo key={u.id} rotulo={u.nome}><Entrada type="number" min={0} value={p.saldo[u.id] ?? 0} onChange={(e) => set('saldo', { ...p.saldo, [u.id]: Math.max(0, Number(e.target.value)) })} /></Campo>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function PecaDetalhe({ id, onFechar, onEditar, onMov }: { id: string; onFechar: () => void; onEditar: (p: Peca) => void; onMov: (t: 'entrada' | 'ajuste', p: Peca) => void }) {
  const { db, pode } = useStore();
  const { un, noFiltro } = useConsultas();
  const { abrir } = useNav();
  const p = db.pecas.find((x) => x.id === id);
  if (!p) return null;
  const movs = db.movPecas.filter((m) => m.pecaId === p.id && noFiltro(m.unidadeId)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 15);
  return (
    <Modal titulo={p.nome} subtitulo={`${p.sku} · ${p.categoria}`} onFechar={onFechar} largura="lg"
      rodape={<>
        {pode('cadastrarProduto') && <Botao variante="secundario" icone={<Pencil size={16} />} onClick={() => onEditar(p)}>Editar</Botao>}
        {pode('transferir') && <Botao variante="secundario" icone={<ArrowLeftRight size={16} />} onClick={() => abrir({ tipo: 'transferencia', item: 'peca', pecaId: p.id })}>Transferir</Botao>}
        {pode('ajustarEstoque') && <Botao variante="secundario" icone={<SlidersHorizontal size={16} />} onClick={() => onMov('ajuste', p)}>Ajuste</Botao>}
        {pode('ajustarEstoque') && <Botao icone={<PackagePlus size={16} />} onClick={() => onMov('entrada', p)}>Entrada</Botao>}
      </>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {db.unidades.filter((u) => u.ativa).map((u) => {
          const s = p.saldo[u.id] ?? 0;
          return (
            <div key={u.id} className={cx('rounded-xl border p-4', s === 0 ? 'border-red-200 bg-red-50' : s < p.minimo ? 'border-amber-200 bg-amber-50' : 'border-borda')}>
              <div className="text-sm text-slate-600">{u.nome}</div>
              <div className="mt-1 text-3xl font-extrabold tabular-nums">{s}</div>
              <div className="text-xs text-slate-500">mínimo {p.minimo}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-6 text-sm">
        {pode('verCusto') && <span>Custo: <b>{fmtMoeda(p.custo)}</b></span>}
        <span>Venda: <b>{fmtMoeda(p.preco)}</b></span>
      </div>
      <h4 className="mb-2 mt-6 font-bold">Últimas movimentações</h4>
      {movs.length === 0 ? <p className="text-sm text-slate-500">Nenhuma movimentação registrada.</p> : (
        <ul className="divide-y divide-borda rounded-xl border border-borda text-sm">
          {movs.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5">
              <span className="font-medium">{ROTULO_MOV[m.tipo]}</span>
              <span className="text-slate-500">{un(m.unidadeId)?.nome} · {m.motivo}</span>
              <span className="ml-auto text-xs text-slate-500">{fmtDataHora(m.data)}</span>
              <b className={cx('w-10 text-right tabular-nums', m.qtd > 0 ? 'text-emerald-700' : 'text-red-700')}>{m.qtd > 0 ? '+' : ''}{m.qtd}</b>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function MovForm({ tipo, peca, onFechar }: { tipo: 'entrada' | 'ajuste'; peca: Peca; onFechar: () => void }) {
  const { db, acoes, unidade } = useStore();
  const [u, setU] = useState(unidade !== 'todas' ? unidade : db.unidades.find((x) => x.ativa)?.id ?? '');
  const atual = db.pecas.find((x) => x.id === peca.id)?.saldo[u] ?? 0;
  const [qtd, setQtd] = useState(tipo === 'entrada' ? 1 : atual);
  const [motivo, setMotivo] = useState('');
  const salvar = () => {
    const r = tipo === 'entrada' ? acoes.entradaPeca(peca.id, u, qtd, motivo) : acoes.ajustePeca(peca.id, u, qtd, motivo);
    if (r.ok) onFechar();
  };
  return (
    <Modal titulo={tipo === 'entrada' ? 'Entrada de estoque' : 'Ajuste manual de estoque'} subtitulo={peca.nome} largura="sm" onFechar={onFechar}
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={salvar}>{tipo === 'entrada' ? 'Registrar entrada' : 'Salvar ajuste'}</Botao></>}>
      <div className="space-y-4">
        <Campo rotulo="Unidade"><Selecao value={u} onChange={(e) => { setU(e.target.value); if (tipo === 'ajuste') setQtd(peca.saldo[e.target.value] ?? 0); }}>
          {db.unidades.filter((x) => x.ativa).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao></Campo>
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">Saldo atual nesta unidade: <b>{atual}</b></p>
        <Campo rotulo={tipo === 'entrada' ? 'Quantidade recebida' : 'Novo saldo (contagem física)'} obrigatorio>
          <Entrada type="number" min={tipo === 'entrada' ? 1 : 0} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} autoFocus />
        </Campo>
        <Campo rotulo={tipo === 'entrada' ? 'Fornecedor / nota (opcional)' : 'Motivo do ajuste'} obrigatorio={tipo === 'ajuste'}>
          <Texto value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={tipo === 'ajuste' ? 'Ex: contagem de inventário, peça danificada…' : 'Ex: NF 1234 — Distribuidora X'} />
        </Campo>
      </div>
    </Modal>
  );
}
