import { useMemo, useState } from 'react';
import { Plus, Wrench, Trash2, Printer, Check, Save, Ban, Download, TriangleAlert, ClipboardCheck, HardHat, Package } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav } from '../nav';
import { CHECKLIST, STATUS_OS, TIPOS_OS, checklistDe, type DB, type OrdemServico, type TipoOS } from '../types';
import { partesIguais, nomeMec } from '../comissao';
import { Abas, Botao, Busca, Cabecalho, Campo, Cartao, Confirmar, Entrada, Lista, Modal, Selecao, Selo, SeloOS, Texto, cx } from '../ui';
import { fmtData, fmtMoeda, normaliza, ordinal, somaDias, hoje } from '../utils';
import { comprovanteOS } from '../pdf/documentos';

type Filtro = 'abertas' | 'concluidas' | 'canceladas' | 'todas';
const ABERTAS = ['Aberta', 'Em Andamento', 'Aguardando Peça'];
const totalOS = (o: OrdemServico) => o.maoDeObra + o.pecas.reduce((s, p) => s + p.qtd * p.valorUnit, 0);

export default function Oficina() {
  const { db } = useStore();
  const { noFiltro, cli, moto, un } = useConsultas();
  const { abrir } = useNav();
  const [f, setF] = useState<Filtro>('abertas');
  const [busca, setBusca] = useState('');
  const base = db.os.filter((o) => noFiltro(o.unidadeId));
  const aguardando = db.motos.filter((m) => m.status === 'montagem' && noFiltro(m.unidadeId) && !db.os.some((o) => o.motoId === m.id && o.tipo === 'Montagem' && ABERTAS.includes(o.status)));
  const filtra = (o: OrdemServico, x: Filtro) =>
    x === 'todas' || (x === 'abertas' ? ABERTAS.includes(o.status) : x === 'concluidas' ? o.status === 'Concluída' : o.status === 'Cancelada');
  const lista = base
    .filter((o) => filtra(o, f))
    .filter((o) => !busca || normaliza(`${o.numero} ${cli(o.clienteId)?.nome} ${moto(o.motoId)?.modelo} ${moto(o.motoId)?.serie} ${o.tipo}`).includes(normaliza(busca)))
    .sort((a, b) => b.numero - a.numero);

  return (
    <div>
      <Cabecalho titulo="Oficina" descricao="Montagens, revisões e manutenções — com o mecânico de cada serviço."
        acoes={<>
          <Botao variante="secundario" icone={<Package size={18} />} onClick={() => abrir({ tipo: 'novaOS', tipoOS: 'Montagem' })}>Registrar montagem</Botao>
          <Botao icone={<Plus size={18} />} onClick={() => abrir({ tipo: 'novaOS' })}>Abrir OS</Botao>
        </>} />
      {aguardando.length > 0 && (
        <button onClick={() => abrir({ tipo: 'novaOS', tipoOS: 'Montagem' })} className="mb-4 flex w-full items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900">
          <Package size={18} className="shrink-0" />
          <span><b>{aguardando.length} moto{aguardando.length > 1 ? 's' : ''} aguardando montagem</b>: {aguardando.map((m) => `${m.modelo} ${m.cor}`).join(', ')}. Toque para registrar.</span>
        </button>
      )}
      <Abas ativa={f} onTroca={setF} abas={[
        { id: 'abertas', rotulo: 'Em aberto', qtd: base.filter((o) => filtra(o, 'abertas')).length },
        { id: 'concluidas', rotulo: 'Concluídas', qtd: base.filter((o) => filtra(o, 'concluidas')).length },
        { id: 'canceladas', rotulo: 'Canceladas', qtd: base.filter((o) => filtra(o, 'canceladas')).length },
        { id: 'todas', rotulo: 'Todas', qtd: base.length },
      ]} />
      <Cartao>
        <div className="border-b border-borda p-3"><Busca valor={busca} onChange={setBusca} placeholder="Buscar por nº, cliente, moto ou tipo…" /></div>
        <Lista
          linhas={lista}
          chave={(o) => o.id}
          onLinha={(o) => abrir({ tipo: 'os', id: o.id })}
          colunas={[
            { rotulo: 'OS', render: (o) => <b>nº {o.numero}</b>, esconderCel: true },
            { rotulo: 'Cliente', principal: true, render: (o) => <span><span className="md:hidden">OS nº {o.numero} · </span>{cli(o.clienteId)?.nome ?? <span className="text-slate-500">Estoque da loja</span>}</span> },
            { rotulo: 'Moto', render: (o) => moto(o.motoId)?.modelo },
            { rotulo: 'Tipo', render: (o) => o.tipo },
            { rotulo: 'Abertura', render: (o) => fmtData(o.abertura) },
            { rotulo: 'Mecânico', render: (o) => (o.mecanicos ?? []).map((x) => nomeMec(db, x.id).split(' ')[0]).join(', ') || <span className="text-amber-700">definir</span> },
            { rotulo: 'Unidade', render: (o) => un(o.unidadeId)?.nome, esconderCel: true },
            { rotulo: 'Status', render: (o) => <SeloOS s={o.status} /> },
            { rotulo: 'Valor', direita: true, render: (o) => fmtMoeda(totalOS(o)) },
          ]}
        />
      </Cartao>
    </div>
  );
}

export function NovaOSForm({ revisaoId, clienteId, motoId, tipoOS }: { revisaoId?: string; clienteId?: string; motoId?: string; tipoOS?: TipoOS }) {
  const { db, unidade, acoes } = useStore();
  const { fechar, abrir } = useNav();
  const rev = db.revisoes.find((r) => r.id === revisaoId);
  const [tipo, setTipo] = useState<TipoOS>(rev ? 'Revisão Trimestral' : tipoOS ?? 'Manutenção Corretiva');
  const [mecs, setMecs] = useState<{ id: string; parte: number }[]>([]);
  const [cId, setCId] = useState(rev?.clienteId ?? clienteId ?? '');
  const [mId, setMId] = useState(rev?.motoId ?? motoId ?? '');
  const [uId, setUId] = useState(rev?.unidadeId ?? (unidade !== 'todas' ? unidade : db.motos.find((m) => m.id === motoId)?.unidadeId ?? db.unidades.find((u) => u.ativa)?.id ?? ''));
  const [problema, setProblema] = useState(rev ? `${ordinal(rev.ciclo)} trimestral` : '');
  const motosCli = db.motos.filter((m) => m.clienteId === cId);
  const montagem = tipo === 'Montagem';
  const motosEstoque = db.motos.filter((m) => m.status !== 'vendida').sort((a, b) => Number(b.status === 'montagem') - Number(a.status === 'montagem') || a.modelo.localeCompare(b.modelo));
  const clientes = useMemo(() => [...db.clientes].sort((a, b) => a.nome.localeCompare(b.nome)), [db.clientes]);

  const salvar = () => {
    const revAlvo = rev ?? (tipo === 'Revisão Trimestral'
      ? db.revisoes.filter((r) => r.motoId === mId && r.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0]
      : undefined);
    const r = acoes.abrirOS({ tipo, unidadeId: uId, clienteId: montagem ? '' : cId, motoId: mId, revisaoId: montagem ? undefined : revAlvo?.id, problema: problema || (montagem ? 'Montagem de moto nova (estoque)' : ''), mecanicos: mecs });
    if (r.ok) { fechar(); abrir({ tipo: 'os', id: r.valor.id }); }
  };

  return (
    <Modal titulo="Abrir ordem de serviço" subtitulo={rev ? `A partir da ${ordinal(rev.ciclo)} prevista para ${fmtData(rev.prevista)}` : undefined} onFechar={fechar}
      rodape={<><Botao variante="secundario" onClick={fechar}>Cancelar</Botao><Botao icone={<Wrench size={18} />} onClick={salvar} disabled={(!montagem && !cId) || !mId}>Abrir OS</Botao></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Tipo de serviço" obrigatorio className="sm:col-span-2">
          <div className="grid grid-cols-2 gap-2">
            {TIPOS_OS.map((t) => (
              <button key={t} type="button" onClick={() => { setTipo(t); if ((t === 'Montagem') !== montagem) setMId(''); }} disabled={!!rev}
                className={cx('min-h-11 rounded-lg border-2 px-3 py-2 text-sm font-semibold', tipo === t ? 'border-realize bg-realize/5 text-realize' : 'border-borda', rev && tipo !== t && 'opacity-40')}>{t}</button>
            ))}
          </div>
        </Campo>
        {montagem ? (
          <Campo rotulo="Moto do estoque" obrigatorio className="sm:col-span-2" dica="As que chegaram na caixa aparecem primeiro.">
            <Selecao value={mId} onChange={(e) => { setMId(e.target.value); const mo = db.motos.find((x) => x.id === e.target.value); if (mo) setUId(mo.unidadeId); }}>
              <option value="">Selecione…</option>
              {motosEstoque.map((m) => <option key={m.id} value={m.id}>{m.status === 'montagem' ? '[Aguardando montagem] ' : ''}{m.modelo} {m.cor} — {m.serie}</option>)}
            </Selecao>
          </Campo>
        ) : <>
        <Campo rotulo="Cliente" obrigatorio>
          <Selecao value={cId} onChange={(e) => { setCId(e.target.value); const ms = db.motos.filter((m) => m.clienteId === e.target.value); setMId(ms.length === 1 ? ms[0].id : ''); }} disabled={!!rev}>
            <option value="">Selecione…</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Moto do cliente" obrigatorio dica={cId && motosCli.length === 0 ? 'Este cliente não tem motos registradas.' : undefined}>
          <Selecao value={mId} onChange={(e) => setMId(e.target.value)} disabled={!!rev || !cId}>
            <option value="">Selecione…</option>
            {motosCli.map((m) => <option key={m.id} value={m.id}>{m.modelo} — {m.serie}</option>)}
          </Selecao>
        </Campo>
        </>}
        <Campo rotulo="Unidade (oficina)" obrigatorio>
          <Selecao value={uId} onChange={(e) => setUId(e.target.value)}>{db.unidades.filter((u) => u.ativa).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
        </Campo>
        <Campo rotulo={montagem ? 'Observação (opcional)' : 'Relato do cliente / serviço'} className="sm:col-span-2"><Texto value={problema} onChange={(e) => setProblema(e.target.value)} placeholder={montagem ? 'Ex: caixa com avaria na lateral' : 'Ex: barulho no freio traseiro'} /></Campo>
        <div className="sm:col-span-2"><MecanicosSel valor={mecs} onChange={setMecs} unidadeId={uId} /></div>
      </div>
    </Modal>
  );
}

export function EditorOS({ id }: { id: string }) {
  const { db, acoes } = useStore();
  const { cli, moto, un, peca } = useConsultas();
  const { fechar, abrir } = useNav();
  const original = db.os.find((o) => o.id === id);
  const [o, setO] = useState<OrdemServico | undefined>(original && structuredClone(original));
  const [novaPeca, setNovaPeca] = useState('');
  const [qtd, setQtd] = useState(1);
  const [confirma, setConfirma] = useState<'concluir' | 'cancelar' | null>(null);
  if (!o || !original) return null;
  const encerrada = original.status === 'Concluída' || original.status === 'Cancelada';
  const set = <K extends keyof OrdemServico>(k: K, v: OrdemServico[K]) => setO((x) => x && { ...x, [k]: v });
  const c = cli(o.clienteId);
  const m = moto(o.motoId);
  const rev = db.revisoes.find((r) => r.id === o.revisaoId);
  const mudou = JSON.stringify(o) !== JSON.stringify(original);
  const pecasDisp = db.pecas.slice().sort((a, b) => a.nome.localeCompare(b.nome));
  const ehRevisao = o.tipo === 'Revisão Trimestral';
  const lista = checklistDe(o.tipo);
  const feitos = o.checklist.filter(Boolean).length;

  const addPeca = () => {
    const p = peca(novaPeca);
    if (!p || qtd < 1) return;
    const ja = o.pecas.find((x) => x.pecaId === p.id);
    set('pecas', ja ? o.pecas.map((x) => (x.pecaId === p.id ? { ...x, qtd: x.qtd + qtd } : x)) : [...o.pecas, { pecaId: p.id, qtd, valorUnit: p.preco }]);
    setNovaPeca('');
    setQtd(1);
  };
  const faltando = o.pecas.filter((it) => (peca(it.pecaId)?.saldo[o.unidadeId] ?? 0) < it.qtd);

  return (
    <Modal titulo={`OS nº ${o.numero} · ${o.tipo}`} subtitulo={`${c?.nome ?? 'Moto do estoque'} · ${m?.modelo ?? ''} (${m?.serie ?? ''}) · ${un(o.unidadeId)?.nome ?? ''}`} largura="xl" onFechar={fechar}
      rodape={encerrada ? (
        <>
          {c ? <Botao variante="secundario" onClick={() => abrir({ tipo: 'cliente', id: o.clienteId, aba: 'servicos' })}>Ficha do cliente</Botao>
            : <Botao variante="secundario" onClick={() => abrir({ tipo: 'moto', id: o.motoId })}>Ficha da moto</Botao>}
          <Botao icone={<Printer size={18} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => comprovanteOS(x, o.id) })}>Imprimir / Gerar Comprovante (PDF)</Botao>
        </>
      ) : (
        <>
          <Botao variante="perigo" icone={<Ban size={16} />} onClick={() => setConfirma('cancelar')}>Cancelar OS</Botao>
          <Botao variante="secundario" icone={<Save size={16} />} onClick={() => acoes.salvarOS(o)} disabled={!mudou}>Salvar</Botao>
          <Botao variante="sucesso" icone={<Check size={18} />} onClick={() => setConfirma('concluir')}>Concluir OS</Botao>
        </>
      )}>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {encerrada ? <SeloOS s={o.status} /> : (
              <div className="flex flex-wrap gap-1.5">
                {STATUS_OS.filter((s) => s !== 'Concluída' && s !== 'Cancelada').map((s) => (
                  <button key={s} onClick={() => set('status', s)} className={cx('h-9 rounded-lg border px-3 text-sm font-medium', o.status === s ? 'border-grafite bg-grafite text-white' : 'border-borda hover:bg-slate-50')}>{s}</button>
                ))}
              </div>
            )}
            <span className="text-sm text-slate-500">Aberta em {fmtData(o.abertura)}{o.conclusao && ` · concluída em ${fmtData(o.conclusao)}`}</span>
            {rev && <Selo tom="marca">{ordinal(rev.ciclo)}</Selo>}
          </div>

          {o.problema && <p className="rounded-lg bg-slate-50 p-3 text-sm"><b>Relato:</b> {o.problema}</p>}

          <MecanicosSel valor={o.mecanicos ?? []} onChange={(v) => set('mecanicos', v)} unidadeId={o.unidadeId} somenteLeitura={encerrada} comissoes={original.comissoes} />

          {lista && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="flex items-center gap-2 font-bold"><ClipboardCheck size={18} className="text-realize" /> {o.tipo === 'Montagem' ? 'Checklist da montagem' : 'Checklist da revisão trimestral'}</h4>
                <span className="text-sm font-semibold text-slate-500">{feitos}/{lista.length}</span>
              </div>
              <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(feitos / lista.length) * 100}%` }} /></div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {lista.map((item, i) => (
                  <li key={item}>
                    <label className={cx('flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2', o.checklist[i] ? 'border-emerald-500 bg-emerald-50' : 'border-borda', encerrada && 'cursor-default')}>
                      <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={o.checklist[i]} disabled={encerrada}
                        onChange={(e) => set('checklist', o.checklist.map((v, k) => (k === i ? e.target.checked : v)))} />
                      <span className="text-[15px]">{item}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {!encerrada && <button className="mt-2 text-sm font-semibold text-realize hover:underline" onClick={() => set('checklist', lista.map(() => true))}>Marcar todos</button>}
            </section>
          )}

          <section>
            <h4 className="mb-2 font-bold">Peças utilizadas</h4>
            {!encerrada && (
              <div className="mb-3 flex flex-wrap gap-2">
                <Selecao value={novaPeca} onChange={(e) => setNovaPeca(e.target.value)} className="!w-auto flex-1 min-w-[220px]">
                  <option value="">Selecionar peça do estoque…</option>
                  {pecasDisp.map((p) => <option key={p.id} value={p.id}>{p.nome} — saldo {p.saldo[o.unidadeId] ?? 0} — {fmtMoeda(p.preco)}</option>)}
                </Selecao>
                <Entrada type="number" min={1} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} className="!w-20" aria-label="Quantidade" />
                <Botao variante="escuro" icone={<Plus size={16} />} onClick={addPeca} disabled={!novaPeca}>Adicionar</Botao>
              </div>
            )}
            {o.pecas.length === 0 ? <p className="rounded-lg border border-dashed border-borda p-4 text-center text-sm text-slate-500">Nenhuma peça lançada.</p> : (
              <ul className="divide-y divide-borda rounded-xl border border-borda">
                {o.pecas.map((it) => {
                  const p = peca(it.pecaId);
                  const saldo = p?.saldo[o.unidadeId] ?? 0;
                  return (
                    <li key={it.pecaId} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{it.qtd} × {p?.nome}</div>
                        {!encerrada && saldo < it.qtd && <div className="flex items-center gap-1 text-xs font-semibold text-red-700"><TriangleAlert size={13} /> Saldo insuficiente nesta unidade ({saldo})</div>}
                      </div>
                      <span className="tabular-nums">{fmtMoeda(it.qtd * it.valorUnit)}</span>
                      {!encerrada && <button aria-label="Remover peça" onClick={() => set('pecas', o.pecas.filter((x) => x.pecaId !== it.pecaId))} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>}
                    </li>
                  );
                })}
              </ul>
            )}
            {!encerrada && faltando.length > 0 && o.status !== 'Aguardando Peça' && (
              <button onClick={() => set('status', 'Aguardando Peça')} className="mt-2 text-sm font-semibold text-amber-700 hover:underline">Marcar OS como “Aguardando Peça”</button>
            )}
          </section>

          <Campo rotulo="Observações do mecânico">
            <Texto value={o.obs} onChange={(e) => set('obs', e.target.value)} disabled={encerrada} placeholder="Ex: bateria com 95% de saúde; recomendada troca de pneu na próxima revisão." />
          </Campo>
        </div>

        <aside className="h-fit space-y-3 rounded-xl bg-slate-50 p-4">
          <h4 className="font-bold">Valores</h4>
          <div className="flex justify-between text-sm"><span>Peças</span><span className="tabular-nums">{fmtMoeda(o.pecas.reduce((s, p) => s + p.qtd * p.valorUnit, 0))}</span></div>
          <Campo rotulo="Mão de obra (R$)">
            <Entrada type="number" min={0} step="0.01" value={o.maoDeObra} onChange={(e) => set('maoDeObra', Number(e.target.value))} disabled={encerrada} />
          </Campo>
          <div className="flex items-end justify-between border-t border-borda pt-3"><span className="font-semibold">Total</span><span className="text-2xl font-extrabold tabular-nums">{fmtMoeda(totalOS(o))}</span></div>
          {!encerrada && ehRevisao && <p className="text-xs text-slate-600">Ao concluir, as peças saem do estoque da {un(o.unidadeId)?.nome}, a revisão é marcada como feita e a próxima é agendada para {fmtData(somaDias(hoje(), 90))}.</p>}
          {!encerrada && o.tipo === 'Montagem' && <p className="text-xs text-slate-600">Ao concluir, a moto fica <b>Disponível</b> para venda e a comissão da montagem é registrada para o(s) mecânico(s).</p>}
          {!encerrada && !ehRevisao && o.tipo !== 'Montagem' && <p className="text-xs text-slate-600">Ao concluir, as peças saem do estoque da {un(o.unidadeId)?.nome} e o serviço fica registrado na ficha do cliente e da moto.</p>}
        </aside>
      </div>

      {confirma === 'concluir' && (
        <Confirmar titulo="Concluir esta OS?" rotulo="Sim, concluir"
          texto={<>As peças lançadas serão baixadas do estoque, a comissão de {(o.mecanicos ?? []).map((x) => nomeMec(db, x.id)).join(' e ') || 'ninguém'} será registrada{ehRevisao ? ' e a próxima revisão será agendada automaticamente' : ''}{o.tipo === 'Montagem' ? ' e a moto ficará disponível para venda' : ''}. Depois de concluída, a OS não pode mais ser alterada.</>}
          onNao={() => setConfirma(null)}
          onSim={() => { const r = acoes.concluirOS(o); setConfirma(null); if (r.ok) { fechar(); abrir({ tipo: 'pdf', montar: (x) => comprovanteOS(x, o.id) }); } }} />
      )}
      {confirma === 'cancelar' && (
        <Confirmar titulo="Cancelar esta OS?" perigo rotulo="Cancelar OS" texto="Nenhuma peça será baixada do estoque." onNao={() => setConfirma(null)}
          onSim={() => { acoes.cancelarOS(o.id); setConfirma(null); fechar(); }} />
      )}
    </Modal>
  );
}

/* ---------------- Comprovante ---------------- */
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function htmlComprovante(db: DB, osId: string) {
  const o = db.os.find((x) => x.id === osId)!;
  const c = db.clientes.find((x) => x.id === o.clienteId);
  const m = db.motos.find((x) => x.id === o.motoId);
  const u = db.unidades.find((x) => x.id === o.unidadeId);
  const prox = db.revisoes.filter((r) => r.motoId === o.motoId && r.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0];
  const td = 'padding:8px 6px;border-bottom:1px solid #E2E8F0;';
  const linhas = o.pecas.map((it) => {
    const p = db.pecas.find((x) => x.id === it.pecaId);
    return `<tr><td style="${td}">${esc(p?.nome)}</td><td style="${td}text-align:center">${it.qtd}</td><td style="${td}text-align:right">${fmtMoeda(it.valorUnit)}</td><td style="${td}text-align:right">${fmtMoeda(it.qtd * it.valorUnit)}</td></tr>`;
  }).join('');
  const check = o.tipo === 'Revisão Trimestral'
    ? `<h3 style="font-size:13px;margin:18px 0 6px;text-transform:uppercase;letter-spacing:.04em;color:#475569">Checklist da revisão</h3><ul style="margin:0;padding:0;list-style:none;columns:2;font-size:13px">${CHECKLIST.map((item, i) => `<li style="padding:3px 0">${o.checklist[i] ? '☑' : '☐'} ${esc(item)}</li>`).join('')}</ul>`
    : '';
  return `<div style="font-family:Inter,Arial,sans-serif;color:#111;max-width:720px;margin:0 auto;background:#fff">
  <div style="display:flex;justify-content:space-between;align-items:center;background:#111;color:#fff;padding:18px 22px;border-bottom:5px solid #C8102E">
    <div><div style="font-size:22px;font-weight:900;letter-spacing:-.02em">REALIZE <span style="color:#C8102E">MOTOS</span></div><div style="font-size:12px;color:#a1a1aa">${esc(u?.nome)} · ${esc(u?.telefone)}</div></div>
    <div style="text-align:right"><div style="font-size:12px;color:#a1a1aa">Comprovante de serviço</div><div style="font-size:20px;font-weight:800">OS nº ${o.numero}</div></div>
  </div>
  <div style="padding:18px 22px">
    <table style="width:100%;font-size:13px;border-collapse:collapse"><tr>
      <td style="vertical-align:top;width:50%"><div style="color:#64748B">Cliente</div><b>${esc(c?.nome)}</b><br>CPF ${esc(c?.cpf)}<br>${esc(c?.telefone)}</td>
      <td style="vertical-align:top"><div style="color:#64748B">Moto</div><b>${esc(m?.modelo)} · ${esc(m?.cor)}</b><br>Série ${esc(m?.serie)}<br>${esc(o.tipo)}</td>
    </tr></table>
    <p style="font-size:13px;margin:14px 0 0">Abertura: <b>${fmtData(o.abertura)}</b> &nbsp;·&nbsp; Conclusão: <b>${fmtData(o.conclusao)}</b> &nbsp;·&nbsp; Status: <b>${esc(o.status)}</b></p>
    ${o.problema ? `<p style="font-size:13px;margin:8px 0 0">Relato: ${esc(o.problema)}</p>` : ''}
    ${check}
    <h3 style="font-size:13px;margin:18px 0 6px;text-transform:uppercase;letter-spacing:.04em;color:#475569">Peças e serviços</h3>
    <table style="width:100%;font-size:13px;border-collapse:collapse">
      <thead><tr style="background:#F8FAFC"><th style="${td}text-align:left">Descrição</th><th style="${td}">Qtd.</th><th style="${td}text-align:right">Unit.</th><th style="${td}text-align:right">Total</th></tr></thead>
      <tbody>${linhas}<tr><td style="${td}">Mão de obra</td><td style="${td}text-align:center">1</td><td style="${td}text-align:right">${fmtMoeda(o.maoDeObra)}</td><td style="${td}text-align:right">${fmtMoeda(o.maoDeObra)}</td></tr></tbody>
    </table>
    <div style="text-align:right;margin-top:10px;font-size:20px;font-weight:800">Total: ${fmtMoeda(totalOS(o))}</div>
    ${o.obs ? `<div style="margin-top:14px;padding:10px 12px;background:#F8FAFC;border-left:3px solid #C8102E;font-size:13px"><b>Observações do mecânico:</b> ${esc(o.obs)}</div>` : ''}
    ${prox ? `<div style="margin-top:14px;padding:12px;border:1px solid #E2E8F0;border-radius:8px;font-size:14px">Sua próxima revisão (${prox.ciclo}ª) está prevista para <b style="color:#C8102E">${fmtData(prox.prevista)}</b>. Nós avisamos pelo WhatsApp!</div>` : ''}
    <div style="display:flex;gap:40px;margin-top:44px;font-size:12px;color:#64748B"><div style="flex:1;border-top:1px solid #94A3B8;padding-top:6px;text-align:center">Assinatura do cliente</div><div style="flex:1;border-top:1px solid #94A3B8;padding-top:6px;text-align:center">Realize Motos</div></div>
    <p style="text-align:center;font-size:11px;color:#94A3B8;margin-top:22px">Realize Motos — motos elétricas autopropelidas · Obrigado pela confiança!</p>
  </div>
</div>`;
}

type ClaudeRuntime = { use?: (n: string) => Promise<{ save: (a: { filename: string; data: string }) => Promise<unknown> } | null> };

export function Comprovante({ osId }: { osId: string }) {
  const { db, toast } = useStore();
  const { fechar } = useNav();
  const o = db.os.find((x) => x.id === osId);
  if (!o) return null;
  const corpo = htmlComprovante(db, osId);
  const emQuadro = (() => { try { return window.self !== window.top; } catch { return true; } })();
  const nome = `Comprovante-OS-${o.numero}.html`;
  const doc = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>OS nº ${o.numero} — Realize Motos</title><style>@page{margin:12mm}body{margin:0;padding:16px}</style></head><body onload="setTimeout(()=>print(),300)">${corpo}</body></html>`;

  const imprimir = () => {
    try { window.print(); } catch { /* bloqueado */ }
  };
  const baixar = async () => {
    try {
      const rt = (window as unknown as { claude?: ClaudeRuntime }).claude;
      const dl = rt?.use ? await rt.use('downloads') : null;
      if (dl) {
        await dl.save({ filename: nome, data: doc });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
        a.download = nome;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      toast('Comprovante gerado. Abra o arquivo para imprimir ou salvar em PDF.');
    } catch {
      toast('Não foi possível baixar o comprovante neste navegador.', 'erro');
    }
  };

  return (
    <Modal titulo={`Comprovante · OS nº ${o.numero}`} largura="lg" onFechar={fechar}
      rodape={<>
        <Botao variante="secundario" icone={<Download size={18} />} onClick={baixar}>Baixar comprovante</Botao>
        <Botao icone={<Printer size={18} />} onClick={imprimir}>Imprimir</Botao>
      </>}>
      {emQuadro && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Se a impressão não abrir aqui, use “Baixar comprovante”: o arquivo abre já pronto para imprimir ou salvar em PDF.</p>}
      <div className="area-impressao overflow-hidden rounded-xl border border-borda" dangerouslySetInnerHTML={{ __html: corpo }} />
    </Modal>
  );
}

/** Escolha de quem fez o serviço, com divisão da comissão. */
export function MecanicosSel({ valor, onChange, unidadeId, somenteLeitura, comissoes }:
  { valor: { id: string; parte: number }[]; onChange: (v: { id: string; parte: number }[]) => void; unidadeId: string; somenteLeitura?: boolean; comissoes?: { mecanicoId: string; valor: number }[] }) {
  const { db } = useStore();
  const ativos = db.mecanicos.filter((m) => m.ativo || valor.some((v) => v.id === m.id))
    .sort((a, b) => Number(b.unidadeId === unidadeId) - Number(a.unidadeId === unidadeId) || a.nome.localeCompare(b.nome));
  const manual = db.comissao.divisao === 'manual';
  const soma = valor.reduce((s, x) => s + x.parte, 0);
  const alternar = (id: string) => {
    const ids = valor.some((v) => v.id === id) ? valor.filter((v) => v.id !== id).map((v) => v.id) : [...valor.map((v) => v.id), id];
    onChange(ids.length ? partesIguais(ids) : []);
  };
  return (
    <section>
      <h4 className="mb-2 flex items-center gap-2 font-bold"><HardHat size={18} className="text-realize" /> Quem fez o serviço</h4>
      {ativos.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Nenhum mecânico cadastrado. Cadastre a equipe em <b>Equipe e comissões</b> para registrar quem fez cada serviço.</p>
      ) : somenteLeitura ? (
        <ul className="flex flex-wrap gap-2">
          {valor.length === 0 && <li className="text-sm text-slate-500">Não informado.</li>}
          {valor.map((v) => {
            const c = comissoes?.find((x) => x.mecanicoId === v.id);
            return <li key={v.id} className="rounded-lg border border-borda px-3 py-2 text-sm"><b>{nomeMec(db, v.id)}</b>{valor.length > 1 && ` · ${v.parte}%`}{c && <span className="ml-2 text-emerald-700">comissão {fmtMoeda(c.valor)}</span>}</li>;
          })}
        </ul>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {ativos.map((m) => {
              const sel = valor.some((v) => v.id === m.id);
              return (
                <button key={m.id} type="button" onClick={() => alternar(m.id)}
                  className={cx('flex h-11 items-center gap-2 rounded-lg border-2 px-3 text-sm font-semibold', sel ? 'border-realize bg-realize/5 text-realize' : 'border-borda text-slate-700')}>
                  <span className={cx('grid h-5 w-5 place-items-center rounded border-2', sel ? 'border-realize bg-realize text-white' : 'border-slate-300')}>{sel && <Check size={12} />}</span>
                  {m.nome}
                  {m.unidadeId !== unidadeId && <span className="text-xs font-normal text-slate-400">({db.unidades.find((u) => u.id === m.unidadeId)?.nome.replace('Unidade ', '')})</span>}
                </button>
              );
            })}
          </div>
          {valor.length > 1 && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3">
              <p className="mb-2 text-sm text-slate-600">{manual ? 'Divisão da comissão (deve somar 100%):' : 'Comissão dividida em partes iguais.'}</p>
              {manual && (
                <div className="flex flex-wrap gap-3">
                  {valor.map((v) => (
                    <label key={v.id} className="flex items-center gap-2 text-sm">
                      <span className="font-medium">{nomeMec(db, v.id).split(' ')[0]}</span>
                      <Entrada type="number" min={0} max={100} value={v.parte} className="!h-10 !w-20" onChange={(e) => onChange(valor.map((x) => (x.id === v.id ? { ...x, parte: Number(e.target.value) } : x)))} />%
                    </label>
                  ))}
                  <span className={cx('self-center text-sm font-semibold', Math.abs(soma - 100) < 0.05 ? 'text-emerald-700' : 'text-red-700')}>Total {soma.toFixed(0)}%</span>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
