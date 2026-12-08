import { useMemo, useState } from 'react';
import { Plus, Wrench, Trash2, Printer, Check, Save, Ban, Download, TriangleAlert, ClipboardCheck } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav } from '../nav';
import { CHECKLIST, STATUS_OS, TIPOS_OS, type DB, type OrdemServico, type TipoOS } from '../types';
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
  const filtra = (o: OrdemServico, x: Filtro) =>
    x === 'todas' || (x === 'abertas' ? ABERTAS.includes(o.status) : x === 'concluidas' ? o.status === 'Concluída' : o.status === 'Cancelada');
  const lista = base
    .filter((o) => filtra(o, f))
    .filter((o) => !busca || normaliza(`${o.numero} ${cli(o.clienteId)?.nome} ${moto(o.motoId)?.modelo} ${moto(o.motoId)?.serie} ${o.tipo}`).includes(normaliza(busca)))
    .sort((a, b) => b.numero - a.numero);

  return (
    <div>
      <Cabecalho titulo="Oficina" descricao="Ordens de serviço, checklist de revisão e baixa automática de peças."
        acoes={<Botao icone={<Plus size={18} />} onClick={() => abrir({ tipo: 'novaOS' })}>Abrir OS</Botao>} />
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
            { rotulo: 'Cliente', principal: true, render: (o) => <span><span className="md:hidden">OS nº {o.numero} · </span>{cli(o.clienteId)?.nome}</span> },
            { rotulo: 'Moto', render: (o) => moto(o.motoId)?.modelo },
            { rotulo: 'Tipo', render: (o) => o.tipo },
            { rotulo: 'Abertura', render: (o) => fmtData(o.abertura) },
            { rotulo: 'Unidade', render: (o) => un(o.unidadeId)?.nome, esconderCel: true },
            { rotulo: 'Status', render: (o) => <SeloOS s={o.status} /> },
            { rotulo: 'Valor', direita: true, render: (o) => fmtMoeda(totalOS(o)) },
          ]}
        />
      </Cartao>
    </div>
  );
}

export function NovaOSForm({ revisaoId, clienteId, motoId }: { revisaoId?: string; clienteId?: string; motoId?: string }) {
  const { db, unidade, acoes } = useStore();
  const { fechar, abrir } = useNav();
  const rev = db.revisoes.find((r) => r.id === revisaoId);
  const [tipo, setTipo] = useState<TipoOS>(rev ? 'Revisão Trimestral' : 'Manutenção Corretiva');
  const [cId, setCId] = useState(rev?.clienteId ?? clienteId ?? '');
  const [mId, setMId] = useState(rev?.motoId ?? motoId ?? '');
  const [uId, setUId] = useState(rev?.unidadeId ?? (unidade !== 'todas' ? unidade : db.motos.find((m) => m.id === motoId)?.unidadeId ?? db.unidades.find((u) => u.ativa)?.id ?? ''));
  const [problema, setProblema] = useState(rev ? `${ordinal(rev.ciclo)} trimestral` : '');
  const motosCli = db.motos.filter((m) => m.clienteId === cId);
  const clientes = useMemo(() => [...db.clientes].sort((a, b) => a.nome.localeCompare(b.nome)), [db.clientes]);

  const salvar = () => {
    const revAlvo = rev ?? (tipo === 'Revisão Trimestral'
      ? db.revisoes.filter((r) => r.motoId === mId && r.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0]
      : undefined);
    const r = acoes.abrirOS({ tipo, unidadeId: uId, clienteId: cId, motoId: mId, revisaoId: revAlvo?.id, problema });
    if (r.ok) { fechar(); abrir({ tipo: 'os', id: r.valor.id }); }
  };

  return (
    <Modal titulo="Abrir ordem de serviço" subtitulo={rev ? `A partir da ${ordinal(rev.ciclo)} prevista para ${fmtData(rev.prevista)}` : undefined} onFechar={fechar}
      rodape={<><Botao variante="secundario" onClick={fechar}>Cancelar</Botao><Botao icone={<Wrench size={18} />} onClick={salvar} disabled={!cId || !mId}>Abrir OS</Botao></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Tipo de serviço" obrigatorio className="sm:col-span-2">
          <div className="grid grid-cols-2 gap-2">
            {TIPOS_OS.map((t) => (
              <button key={t} type="button" onClick={() => setTipo(t)} disabled={!!rev}
                className={cx('min-h-11 rounded-lg border-2 px-3 py-2 text-sm font-semibold', tipo === t ? 'border-realize bg-realize/5 text-realize' : 'border-borda', rev && tipo !== t && 'opacity-40')}>{t}</button>
            ))}
          </div>
        </Campo>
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
        <Campo rotulo="Unidade (oficina)" obrigatorio>
          <Selecao value={uId} onChange={(e) => setUId(e.target.value)}>{db.unidades.filter((u) => u.ativa).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
        </Campo>
        <Campo rotulo="Relato do cliente / serviço" className="sm:col-span-2"><Texto value={problema} onChange={(e) => setProblema(e.target.value)} placeholder="Ex: barulho no freio traseiro" /></Campo>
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
    <Modal titulo={`OS nº ${o.numero} · ${o.tipo}`} subtitulo={`${c?.nome ?? ''} · ${m?.modelo ?? ''} (${m?.serie ?? ''}) · ${un(o.unidadeId)?.nome ?? ''}`} largura="xl" onFechar={fechar}
      rodape={encerrada ? (
        <>
          <Botao variante="secundario" onClick={() => abrir({ tipo: 'cliente', id: o.clienteId, aba: 'servicos' })}>Ficha do cliente</Botao>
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

          {ehRevisao && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="flex items-center gap-2 font-bold"><ClipboardCheck size={18} className="text-realize" /> Checklist da revisão trimestral</h4>
                <span className="text-sm font-semibold text-slate-500">{feitos}/{CHECKLIST.length}</span>
              </div>
              <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(feitos / CHECKLIST.length) * 100}%` }} /></div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {CHECKLIST.map((item, i) => (
                  <li key={item}>
                    <label className={cx('flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2', o.checklist[i] ? 'border-emerald-500 bg-emerald-50' : 'border-borda', encerrada && 'cursor-default')}>
                      <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={o.checklist[i]} disabled={encerrada}
                        onChange={(e) => set('checklist', o.checklist.map((v, k) => (k === i ? e.target.checked : v)))} />
                      <span className="text-[15px]">{item}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {!encerrada && <button className="mt-2 text-sm font-semibold text-realize hover:underline" onClick={() => set('checklist', CHECKLIST.map(() => true))}>Marcar todos</button>}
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
          {!encerrada && !ehRevisao && <p className="text-xs text-slate-600">Ao concluir, as peças saem do estoque da {un(o.unidadeId)?.nome} e o serviço fica registrado na ficha do cliente e da moto.</p>}
        </aside>
      </div>

      {confirma === 'concluir' && (
        <Confirmar titulo="Concluir esta OS?" rotulo="Sim, concluir"
          texto={<>As peças lançadas serão baixadas do estoque{ehRevisao ? ' e a próxima revisão será agendada automaticamente' : ''}. Depois de concluída, a OS não pode mais ser alterada.</>}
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
