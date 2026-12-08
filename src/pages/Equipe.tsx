import { useMemo, useState } from 'react';
import { Plus, Pencil, FileText, HardHat, Settings2, ChartColumn, Package, CalendarClock, Wrench } from 'lucide-react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { TIPOS_OS, type ConfigComissao, type Mecanico, type ModoComissao, type OrdemServico, type RegraComissao, type TipoOS } from '../types';
import { ROTULO_MODO, configPadrao, nomeMec, valorServico } from '../comissao';
import { Abas, Botao, Cabecalho, Campo, Cartao, Entrada, Lista, Modal, Selecao, Selo, Vazio, cx } from '../ui';
import { fmtData, fmtMoeda, hoje, somaDias, uid } from '../utils';
import { fechamentoComissao, relProducao } from '../pdf/documentos';

type Aba = 'producao' | 'mecanicos' | 'regras';

/** Períodos rápidos: hoje, semana (seg–hoje), quinzena (1–15 / 16–fim), mês. */
export function periodoPreset(id: string): [string, string] {
  const H = hoje();
  const [y, m, d] = H.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  const fimMes = new Date(y, m, 0).getDate();
  if (id === 'hoje') return [H, H];
  if (id === 'ontem') { const o = somaDias(H, -1); return [o, o]; }
  if (id === 'semana') { const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; return [somaDias(H, -dow), H]; }
  if (id === 'quinzena') return d <= 15 ? [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-15`] : [`${y}-${pad(m)}-16`, `${y}-${pad(m)}-${pad(fimMes)}`];
  if (id === 'mesPassado') { const a = new Date(y, m - 2, 1); const f = new Date(y, m - 1, 0); return [`${a.getFullYear()}-${pad(a.getMonth() + 1)}-01`, `${f.getFullYear()}-${pad(f.getMonth() + 1)}-${pad(f.getDate())}`]; }
  return [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-${pad(fimMes)}`];
}

export default function Equipe() {
  const { pode } = useStore();
  const gerir = pode('ajustarEstoque');
  const [aba, setAba] = useState<Aba>('producao');
  return (
    <div>
      <Cabecalho titulo="Equipe e comissões" descricao="Quem fez cada serviço, por dia, e quanto cada mecânico tem a receber." />
      {gerir && (
        <Abas ativa={aba} onTroca={setAba} abas={[
          { id: 'producao', rotulo: 'Produção e comissões' },
          { id: 'mecanicos', rotulo: 'Mecânicos' },
          { id: 'regras', rotulo: 'Regras de comissão' },
        ]} />
      )}
      {aba === 'producao' && <Producao />}
      {aba === 'mecanicos' && gerir && <Mecanicos />}
      {aba === 'regras' && gerir && <Regras />}
    </div>
  );
}

/* ---------------- Produção ---------------- */
function Producao() {
  const { db, unidade, pode } = useStore();
  const { abrir } = useNav();
  const verValores = pode('ajustarEstoque');
  const padrao = db.comissao.periodo === 'semanal' ? 'semana' : db.comissao.periodo === 'quinzenal' ? 'quinzena' : 'mes';
  const [per, setPer] = useState(padrao);
  const [de, setDe] = useState(periodoPreset(padrao)[0]);
  const [ate, setAte] = useState(periodoPreset(padrao)[1]);
  const [mec, setMec] = useState('todos');
  const PRESETS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['semana', 'Esta semana'], ['quinzena', 'Esta quinzena'], ['mes', 'Este mês'], ['mesPassado', 'Mês passado'], ['custom', 'Escolher datas']];

  const noUn = (id: string) => unidade === 'todas' || id === unidade;
  const concl = useMemo(() => db.os.filter((o) => o.status === 'Concluída' && o.conclusao && o.conclusao >= de && o.conclusao <= ate && noUn(o.unidadeId)
    && (mec === 'todos' || (o.mecanicos ?? []).some((x) => x.id === mec)))
    .sort((a, b) => (b.conclusao ?? '').localeCompare(a.conclusao ?? '') || b.numero - a.numero),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [db, de, ate, mec, unidade]);
  const semMec = concl.filter((o) => !(o.mecanicos ?? []).length);
  const mecs = db.mecanicos.filter((m) => (m.ativo || concl.some((o) => (o.mecanicos ?? []).some((x) => x.id === m.id))) && (mec === 'todos' || m.id === mec));
  const resumo = mecs.map((m) => {
    const x = concl.filter((o) => (o.mecanicos ?? []).some((y) => y.id === m.id));
    return { m, x, total: x.reduce((s, o) => s + (o.comissoes ?? []).filter((c) => c.mecanicoId === m.id).reduce((a, c) => a + c.valor, 0), 0) };
  });
  const filtros = { unidade, de, ate, mecanicoId: mec };

  return (
    <div className="space-y-5">
      <Cartao className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([id, rot]) => (
            <button key={id} onClick={() => { setPer(id); if (id !== 'custom') { const [a, b] = periodoPreset(id); setDe(a); setAte(b); } }}
              className={cx('h-10 rounded-lg border px-3 text-sm font-medium', per === id ? 'border-grafite bg-grafite text-white' : 'border-borda bg-white hover:bg-slate-50')}>{rot}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr]">
          <Campo rotulo="De"><Entrada type="date" value={de} onChange={(e) => { setPer('custom'); setDe(e.target.value); }} /></Campo>
          <Campo rotulo="Até"><Entrada type="date" value={ate} onChange={(e) => { setPer('custom'); setAte(e.target.value); }} /></Campo>
          <Campo rotulo="Mecânico">
            <Selecao value={mec} onChange={(e) => setMec(e.target.value)}>
              <option value="todos">Todos os mecânicos</option>
              {db.mecanicos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.ativo ? '' : ' (inativo)'}</option>)}
            </Selecao>
          </Campo>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-borda pt-3">
          <Botao variante="secundario" icone={<FileText size={17} />} onClick={() => abrir({ tipo: 'pdf', montar: (c) => relProducao(c, filtros) })}>PDF da produção (dia a dia)</Botao>
          {verValores && <Botao variante="escuro" icone={<FileText size={17} />} onClick={() => abrir({ tipo: 'pdf', montar: (c) => fechamentoComissao(c, filtros) })}>PDF do fechamento de comissão</Botao>}
        </div>
      </Cartao>

      {db.mecanicos.length === 0 ? (
        <Cartao><Vazio titulo="Cadastre os mecânicos" texto="Vá em Mecânicos, cadastre a equipe e depois informe quem fez cada serviço na OS." /></Cartao>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {resumo.map(({ m, x, total }) => (
            <div key={m.id} className="rounded-xl border border-borda bg-white p-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-preto text-sm font-bold text-white">{m.nome[0]}</span>
                <div className="min-w-0 flex-1"><div className="truncate font-bold">{m.nome}</div><div className="text-xs text-slate-500">{db.unidades.find((u) => u.id === m.unidadeId)?.nome}</div></div>
                {verValores && <div className="text-right"><div className="text-xs text-slate-500">A receber</div><div className="text-lg font-extrabold text-realize tabular-nums">{fmtMoeda(total)}</div></div>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Mini icone={<Package size={14} />} rot="Montagens" v={x.filter((o) => o.tipo === 'Montagem').length} />
                <Mini icone={<CalendarClock size={14} />} rot="Revisões" v={x.filter((o) => o.tipo === 'Revisão Trimestral').length} />
                <Mini icone={<Wrench size={14} />} rot="Outros" v={x.filter((o) => o.tipo !== 'Montagem' && o.tipo !== 'Revisão Trimestral').length} />
              </div>
            </div>
          ))}
        </div>
      )}

      {semMec.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {semMec.length} serviço(s) concluído(s) sem mecânico informado (OS {semMec.map((o) => o.numero).join(', ')}). Eles não entram na comissão.
        </p>
      )}

      <Cartao titulo={`Serviços concluídos de ${fmtData(de)} a ${fmtData(ate)} (${concl.length})`}>
        <Lista
          linhas={concl}
          chave={(o) => o.id}
          onLinha={(o) => abrir({ tipo: 'os', id: o.id })}
          vazio={<Vazio titulo="Nenhum serviço concluído no período" />}
          colunas={[
            { rotulo: 'Dia', render: (o) => <span className="whitespace-nowrap">{fmtData(o.conclusao)}</span> },
            { rotulo: 'Serviço', principal: true, render: (o) => <span><b>{o.tipo}</b> <span className="text-slate-500">· OS {o.numero}</span></span> },
            { rotulo: 'Moto', render: (o) => { const m = db.motos.find((x) => x.id === o.motoId); return <div><div>{m?.modelo} {m?.cor}</div><div className="font-mono text-xs text-slate-500">{m?.serie}</div></div>; } },
            { rotulo: 'Cliente', render: (o) => db.clientes.find((c) => c.id === o.clienteId)?.nome ?? <span className="text-slate-500">Estoque</span>, esconderCel: true },
            { rotulo: 'O que foi feito', render: (o) => <span className="line-clamp-2 max-w-[260px]">{o.obs || o.problema}</span>, esconderCel: true },
            { rotulo: 'Mecânico', render: (o) => (o.mecanicos ?? []).map((x) => nomeMec(db, x.id).split(' ')[0]).join(', ') || <Selo tom="ambar">não informado</Selo> },
            ...(verValores ? [{ rotulo: 'Comissão', direita: true, render: (o: OrdemServico) => fmtMoeda((o.comissoes ?? []).filter((c) => mec === 'todos' || c.mecanicoId === mec).reduce((s, c) => s + c.valor, 0)) }] : []),
          ]}
        />
      </Cartao>
    </div>
  );
}

const Mini = ({ icone, rot, v }: { icone: React.ReactNode; rot: string; v: number }) => (
  <div className="rounded-lg bg-slate-50 px-2 py-2">
    <div className="flex items-center justify-center gap-1 text-xs text-slate-500">{icone}{rot}</div>
    <div className="text-xl font-extrabold tabular-nums">{v}</div>
  </div>
);

/* ---------------- Mecânicos ---------------- */
function Mecanicos() {
  const { db, unidade } = useStore();
  const [edit, setEdit] = useState<Mecanico | null>(null);
  const nova = (): Mecanico => ({ id: uid(), nome: '', unidadeId: unidade !== 'todas' ? unidade : db.unidades.find((u) => u.ativa)?.id ?? '', ativo: true });
  return (
    <>
      <div className="mb-3 flex justify-end"><Botao icone={<Plus size={18} />} onClick={() => setEdit(nova())}>Cadastrar mecânico</Botao></div>
      <Cartao>
        <Lista
          linhas={[...db.mecanicos].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome))}
          chave={(m) => m.id}
          onLinha={(m) => setEdit(m)}
          vazio={<Vazio titulo="Nenhum mecânico cadastrado" acao={<Botao icone={<Plus size={18} />} onClick={() => setEdit(nova())}>Cadastrar mecânico</Botao>} />}
          colunas={[
            { rotulo: 'Nome', principal: true, render: (m) => <span className="flex items-center gap-2 font-semibold"><HardHat size={16} className="text-realize" />{m.nome}</span> },
            { rotulo: 'Unidade', render: (m) => db.unidades.find((u) => u.id === m.unidadeId)?.nome },
            { rotulo: 'Regra de comissão', render: (m) => (m.regraPropria ? <Selo tom="marca">Própria</Selo> : <Selo>Regra geral</Selo>) },
            { rotulo: 'Situação', render: (m) => (m.ativo ? <Selo tom="verde">Ativo</Selo> : <Selo>Inativo</Selo>) },
          ]}
          acoes={(m) => <Botao tamanho="sm" variante="secundario" icone={<Pencil size={15} />} onClick={() => setEdit(m)}>Editar</Botao>}
        />
      </Cartao>
      {edit && <MecanicoForm mec={edit} onFechar={() => setEdit(null)} />}
    </>
  );
}

function MecanicoForm({ mec, onFechar }: { mec: Mecanico; onFechar: () => void }) {
  const { db, acoes } = useStore();
  const [m, setM] = useState<Mecanico>(structuredClone(mec));
  const novo = !db.mecanicos.some((x) => x.id === mec.id);
  return (
    <Modal titulo={novo ? 'Cadastrar mecânico' : 'Editar mecânico'} largura="lg" onFechar={onFechar}
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={() => acoes.salvarMecanico(m).ok && onFechar()}>Salvar</Botao></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" obrigatorio className="sm:col-span-2"><Entrada value={m.nome} onChange={(e) => setM({ ...m, nome: e.target.value })} autoFocus /></Campo>
        <Campo rotulo="Unidade principal"><Selecao value={m.unidadeId} onChange={(e) => setM({ ...m, unidadeId: e.target.value })}>{db.unidades.filter((u) => u.ativa).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Situação"><Selecao value={m.ativo ? 's' : 'n'} onChange={(e) => setM({ ...m, ativo: e.target.value === 's' })}><option value="s">Ativo</option><option value="n">Inativo (saiu da equipe)</option></Selecao></Campo>
      </div>
      <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-lg border border-borda px-3 py-3 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[#C8102E]" checked={!!m.regraPropria} onChange={(e) => setM({ ...m, regraPropria: e.target.checked ? structuredClone(db.comissao.regra) : undefined })} />
        <span><b>Comissão diferente da regra geral</b><br /><span className="text-slate-500">Use para quem tem combinado próprio (ex.: mecânico chefe).</span></span>
      </label>
      {m.regraPropria && <div className="mt-4"><EditorRegra regra={m.regraPropria} onChange={(r) => setM({ ...m, regraPropria: r })} /></div>}
    </Modal>
  );
}

/* ---------------- Regras ---------------- */
function EditorRegra({ regra, onChange }: { regra: RegraComissao; onChange: (r: RegraComissao) => void }) {
  const exemplo = (t: TipoOS) => {
    const o = { tipo: t, maoDeObra: 100, pecas: [{ pecaId: '', qtd: 1, valorUnit: 100 }] } as unknown as OrdemServico;
    return valorServico(regra, o);
  };
  return (
    <div className="divide-y divide-borda rounded-xl border border-borda">
      {TIPOS_OS.map((t) => (
        <div key={t} className="grid items-end gap-3 p-3 sm:grid-cols-[1.2fr_1.3fr_0.8fr_1fr]">
          <div className="self-center font-semibold">{t}</div>
          <Campo rotulo="Como calcular">
            <Selecao value={regra[t].modo} onChange={(e) => onChange({ ...regra, [t]: { ...regra[t], modo: e.target.value as ModoComissao } })}>
              {(Object.keys(ROTULO_MODO) as ModoComissao[]).map((k) => <option key={k} value={k}>{ROTULO_MODO[k]}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo={regra[t].modo === 'fixo' ? 'Valor (R$)' : 'Porcentagem'}>
            <Entrada type="number" min={0} max={regra[t].modo === 'fixo' ? undefined : 100} step="0.5" value={regra[t].valor} onChange={(e) => onChange({ ...regra, [t]: { ...regra[t], valor: Number(e.target.value) } })} />
          </Campo>
          <div className="pb-2.5 text-xs text-slate-500">Ex.: mão de obra R$ 100 + peças R$ 100 → <b className="text-grafite">{fmtMoeda(exemplo(t))}</b></div>
        </div>
      ))}
    </div>
  );
}

function Regras() {
  const { db, acoes } = useStore();
  const [c, setC] = useState<ConfigComissao>(structuredClone(db.comissao));
  const mudou = JSON.stringify(c) !== JSON.stringify(db.comissao);
  return (
    <div className="space-y-5">
      <Cartao titulo={<span className="flex items-center gap-2"><Settings2 size={18} className="text-realize" /> Comissão por tipo de serviço</span>} className="p-0">
        <div className="p-4">
          <p className="mb-3 text-sm text-slate-600">Cada tipo de serviço pode ter um jeito de calcular: um valor fixo por serviço, uma porcentagem da mão de obra ou uma porcentagem do total da OS (peças + mão de obra).</p>
          <EditorRegra regra={c.regra} onChange={(regra) => setC({ ...c, regra })} />
        </div>
      </Cartao>
      <div className="grid gap-5 md:grid-cols-2">
        <Cartao titulo="Quando 2 ou mais mecânicos fazem o serviço" className="p-0">
          <div className="space-y-2 p-4">
            {([['igual', 'Dividir em partes iguais', 'Ex.: dois mecânicos = 50% para cada.'], ['manual', 'Definir a porcentagem de cada um na OS', 'Ex.: 70% para quem liderou, 30% para o ajudante.']] as const).map(([v, t, d]) => (
              <label key={v} className={cx('flex cursor-pointer gap-3 rounded-lg border-2 p-3', c.divisao === v ? 'border-realize bg-realize/5' : 'border-borda')}>
                <input type="radio" name="div" className="mt-1 accent-[#C8102E]" checked={c.divisao === v} onChange={() => setC({ ...c, divisao: v })} />
                <span><b>{t}</b><br /><span className="text-sm text-slate-500">{d}</span></span>
              </label>
            ))}
          </div>
        </Cartao>
        <Cartao titulo="Período do fechamento" className="p-0">
          <div className="space-y-2 p-4">
            {([['semanal', 'Semanal', 'Segunda a domingo.'], ['quinzenal', 'Quinzenal', 'Do dia 1 ao 15 e do 16 ao fim do mês.'], ['mensal', 'Mensal', 'O mês inteiro.']] as const).map(([v, t, d]) => (
              <label key={v} className={cx('flex cursor-pointer gap-3 rounded-lg border-2 p-3', c.periodo === v ? 'border-realize bg-realize/5' : 'border-borda')}>
                <input type="radio" name="per" className="mt-1 accent-[#C8102E]" checked={c.periodo === v} onChange={() => setC({ ...c, periodo: v })} />
                <span><b>{t}</b><br /><span className="text-sm text-slate-500">{d}</span></span>
              </label>
            ))}
          </div>
        </Cartao>
      </div>
      <Cartao className="p-4 text-sm text-slate-600">
        <b className="text-grafite">Como a comissão é contada:</b> ela entra no dia em que a OS é <b>concluída</b>, com a regra válida naquele momento. Serviços em andamento aparecem na produção, mas sem comissão. Mudar a regra não altera comissões já registradas.
      </Cartao>
      <div className="flex flex-wrap justify-end gap-2">
        <Botao variante="fantasma" onClick={() => setC(configPadrao())}>Voltar ao padrão</Botao>
        <Botao variante="secundario" onClick={() => setC(structuredClone(db.comissao))} disabled={!mudou}>Desfazer</Botao>
        <Botao icone={<ChartColumn size={18} />} onClick={() => acoes.salvarConfigComissao(c)} disabled={!mudou}>Salvar regras</Botao>
      </div>
    </div>
  );
}
