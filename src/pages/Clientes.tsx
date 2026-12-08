import { useMemo, useState } from 'react';
import { Plus, Pencil, Bike, Wrench, ShoppingCart, Phone, Mail, MapPin, FileText } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav, useWhatsRevisao } from '../nav';
import type { Cliente } from '../types';
import { fichaCliente, historicoRevisoesCliente } from '../pdf/documentos';
import { Abas, Botao, BotaoWhats, Busca, Cabecalho, Campo, Cartao, Entrada, Info2, Lista, Modal, Selecao, Selo, SeloOS, SeloRevisao, Texto, Vazio } from '../ui';
import { fmtCPF, fmtData, fmtMoeda, fmtTel, garantiaAte, hoje, linkWhatsApp, normaliza, ordinal, situacaoRevisao, soDigitos, uid } from '../utils';

export default function Clientes() {
  const { db, unidade } = useStore();
  const { noFiltro, un } = useConsultas();
  const { abrir } = useNav();
  const [busca, setBusca] = useState('');
  const [novo, setNovo] = useState(false);

  const proxRev = (cId: string) =>
    db.revisoes.filter((r) => r.clienteId === cId && r.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0];

  const lista = useMemo(() => {
    const q = normaliza(busca.trim());
    const dig = soDigitos(busca);
    return db.clientes
      .filter((c) => noFiltro(c.unidadeId) || db.motos.some((m) => m.clienteId === c.id && noFiltro(m.unidadeId)))
      .filter((c) => !q || normaliza(c.nome).includes(q) || (dig.length >= 3 && (soDigitos(c.cpf).includes(dig) || soDigitos(c.telefone).includes(dig))))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, busca, unidade]);

  return (
    <div>
      <Cabecalho titulo="Clientes" descricao="Ficha digital com todo o histórico de compras e revisões."
        acoes={<Botao icone={<Plus size={18} />} onClick={() => setNovo(true)}>Cadastrar cliente</Botao>} />
      <Cartao>
        <div className="border-b border-borda p-3"><Busca valor={busca} onChange={setBusca} placeholder="Buscar por nome, CPF ou telefone…" /></div>
        <Lista
          linhas={lista}
          chave={(c) => c.id}
          onLinha={(c) => abrir({ tipo: 'cliente', id: c.id })}
          vazio={<Vazio titulo="Nenhum cliente encontrado" texto="Confira a busca ou cadastre um novo cliente." acao={<Botao onClick={() => setNovo(true)} icone={<Plus size={18} />}>Cadastrar cliente</Botao>} />}
          colunas={[
            { rotulo: 'Nome', principal: true, render: (c) => <span className="font-semibold">{c.nome}</span> },
            { rotulo: 'Telefone', render: (c) => <span className="whitespace-nowrap">{c.telefone}</span> },
            { rotulo: 'CPF', render: (c) => <span className="whitespace-nowrap">{c.cpf}</span>, esconderCel: true },
            { rotulo: 'Unidade', render: (c) => un(c.unidadeId)?.nome, esconderCel: true },
            { rotulo: 'Motos', direita: true, render: (c) => db.motos.filter((m) => m.clienteId === c.id).length },
            { rotulo: 'Próxima revisão', render: (c) => { const r = proxRev(c.id); return r ? <span className="flex items-center gap-2 whitespace-nowrap">{fmtData(r.prevista)} <SeloRevisao s={situacaoRevisao(r)} /></span> : '—'; } },
          ]}
        />
      </Cartao>
      {novo && <ClienteForm onFechar={() => setNovo(false)} onSalvo={(id) => abrir({ tipo: 'cliente', id })} />}
    </div>
  );
}

export function ClienteForm({ cliente, onFechar, onSalvo, unidadePadrao }: { cliente?: Cliente; onFechar: () => void; onSalvo?: (id: string) => void; unidadePadrao?: string }) {
  const { db, unidade, acoes } = useStore();
  const [c, setC] = useState<Cliente>(cliente ?? {
    id: uid(), nome: '', cpf: '', telefone: '', email: '', endereco: '', obs: '', criadoEm: hoje(),
    unidadeId: unidadePadrao ?? (unidade !== 'todas' ? unidade : db.unidades.find((u) => u.ativa)?.id ?? ''),
  });
  const set = <K extends keyof Cliente>(k: K, v: Cliente[K]) => setC((o) => ({ ...o, [k]: v }));
  const salvar = () => {
    const r = acoes.salvarCliente({ ...c, nome: c.nome.trim() });
    if (r.ok) { onFechar(); onSalvo?.(r.valor); }
  };
  return (
    <Modal titulo={cliente ? 'Editar cliente' : 'Novo cliente'} subtitulo="Campos com * são obrigatórios." onFechar={onFechar} largura="lg"
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={salvar}>Salvar cliente</Botao></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="Nome completo" obrigatorio className="sm:col-span-2"><Entrada value={c.nome} onChange={(e) => set('nome', e.target.value)} autoFocus autoComplete="off" /></Campo>
        <Campo rotulo="CPF" obrigatorio><Entrada inputMode="numeric" value={c.cpf} onChange={(e) => set('cpf', fmtCPF(e.target.value))} placeholder="000.000.000-00" /></Campo>
        <Campo rotulo="Telefone / WhatsApp" obrigatorio><Entrada inputMode="tel" value={c.telefone} onChange={(e) => set('telefone', fmtTel(e.target.value))} placeholder="(98) 99999-9999" /></Campo>
        <Campo rotulo="E-mail (opcional)"><Entrada type="email" value={c.email} onChange={(e) => set('email', e.target.value)} /></Campo>
        <Campo rotulo="Unidade de cadastro"><Selecao value={c.unidadeId} onChange={(e) => set('unidadeId', e.target.value)}>{db.unidades.filter((u) => u.ativa).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Endereço" className="sm:col-span-2"><Entrada value={c.endereco} onChange={(e) => set('endereco', e.target.value)} placeholder="Rua, número - bairro" /></Campo>
        <Campo rotulo="Observações" className="sm:col-span-2"><Texto value={c.obs} onChange={(e) => set('obs', e.target.value)} /></Campo>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

type Aba = 'dados' | 'motos' | 'compras' | 'servicos';

export function Cliente360({ id, abaInicial }: { id: string; abaInicial?: string }) {
  const { db, pode } = useStore();
  const { un } = useConsultas();
  const { fechar, abrir } = useNav();
  const whats = useWhatsRevisao();
  const [aba, setAba] = useState<Aba>((abaInicial as Aba) ?? 'dados');
  const [editar, setEditar] = useState(false);
  const c = db.clientes.find((x) => x.id === id);
  if (!c) return null;
  const motos = db.motos.filter((m) => m.clienteId === c.id);
  const vendas = db.vendas.filter((v) => v.clienteId === c.id).sort((a, b) => b.data.localeCompare(a.data));
  const oss = db.os.filter((o) => o.clienteId === c.id).sort((a, b) => b.abertura.localeCompare(a.abertura));
  const totalGasto = vendas.reduce((s, v) => s + v.total, 0) + oss.filter((o) => o.status === 'Concluída').reduce((s, o) => s + o.maoDeObra + o.pecas.reduce((a, p) => a + p.qtd * p.valorUnit, 0), 0);

  return (
    <Modal titulo={c.nome} subtitulo={`Cliente desde ${fmtData(c.criadoEm)} · ${un(c.unidadeId)?.nome ?? ''}`} largura="xl" onFechar={fechar}
      rodape={<>
        <Botao variante="secundario" icone={<Pencil size={16} />} onClick={() => setEditar(true)}>Editar dados</Botao>
        <Botao variante="secundario" icone={<FileText size={16} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => historicoRevisoesCliente(x, c.id) })}>Revisões em PDF</Botao>
        <Botao variante="escuro" icone={<FileText size={16} />} onClick={() => abrir({ tipo: 'pdf', montar: (x) => fichaCliente(x, c.id) })}>Ficha em PDF</Botao>
        <BotaoWhats href={linkWhatsApp(c.telefone, `Olá ${c.nome.split(' ')[0]}, aqui é da Realize Motos!`)} rotulo="Conversar" />
      </>}>
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Resumo rotulo="Motos" valor={motos.length} />
        <Resumo rotulo="Compras" valor={vendas.length} />
        <Resumo rotulo="Total gasto" valor={fmtMoeda(totalGasto)} />
      </div>
      <Abas ativa={aba} onTroca={setAba} abas={[
        { id: 'dados', rotulo: 'Dados cadastrais' },
        { id: 'motos', rotulo: 'Motos do cliente', qtd: motos.length },
        { id: 'compras', rotulo: 'Histórico de compras', qtd: vendas.length },
        { id: 'servicos', rotulo: 'Revisões e manutenções', qtd: oss.length },
      ]} />

      {aba === 'dados' && (
        <dl className="grid gap-5 sm:grid-cols-2">
          <Info2 rotulo="Nome completo">{c.nome}</Info2>
          <Info2 rotulo="CPF">{c.cpf}</Info2>
          <Info2 rotulo="Telefone / WhatsApp"><span className="inline-flex items-center gap-1.5"><Phone size={14} />{c.telefone}</span></Info2>
          <Info2 rotulo="E-mail">{c.email && <span className="inline-flex items-center gap-1.5"><Mail size={14} />{c.email}</span>}</Info2>
          <Info2 rotulo="Endereço">{c.endereco && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{c.endereco}</span>}</Info2>
          <Info2 rotulo="Unidade de cadastro">{un(c.unidadeId)?.nome}</Info2>
          <div className="sm:col-span-2"><Info2 rotulo="Observações">{c.obs}</Info2></div>
        </dl>
      )}

      {aba === 'motos' && (motos.length === 0 ? <Vazio titulo="Este cliente ainda não comprou motos" /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {motos.map((m) => {
            const prox = db.revisoes.filter((r) => r.motoId === m.id && r.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0];
            const gar = garantiaAte(m.dataVenda);
            const w = prox ? whats(prox) : null;
            return (
              <div key={m.id} className="rounded-xl border border-borda p-4">
                <button className="flex w-full items-center gap-3 text-left" onClick={() => abrir({ tipo: 'moto', id: m.id })}>
                  <span className="grid h-11 w-11 place-items-center rounded-lg bg-realize/10 text-realize"><Bike size={22} /></span>
                  <div className="min-w-0"><div className="font-bold">{m.modelo} · {m.cor}</div><div className="font-mono text-xs text-slate-500">{m.serie}</div></div>
                </button>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <Info2 rotulo="Data da compra">{fmtData(m.dataVenda)}</Info2>
                  <Info2 rotulo="Garantia">{gar && (gar >= hoje() ? <Selo tom="verde">Vigente até {fmtData(gar)}</Selo> : <Selo>Vencida</Selo>)}</Info2>
                  <Info2 rotulo="Próxima revisão">{prox ? <span className="flex flex-wrap items-center gap-1.5">{ordinal(prox.ciclo)} · {fmtData(prox.prevista)} <SeloRevisao s={situacaoRevisao(prox)} /></span> : '—'}</Info2>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  {w && <BotaoWhats compacto {...w} />}
                  {pode('oficina') && prox && <Botao tamanho="sm" variante="secundario" icone={<Wrench size={15} />} onClick={() => abrir({ tipo: 'novaOS', revisaoId: prox.id })}>Abrir OS</Botao>}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {aba === 'compras' && (vendas.length === 0 ? <Vazio titulo="Nenhuma compra registrada" /> : (
        <ul className="space-y-3">
          {vendas.map((v) => (
            <li key={v.id} className="rounded-xl border border-borda">
              <div className="flex flex-wrap items-center gap-2 border-b border-borda bg-slate-50/70 px-4 py-2.5 text-sm">
                <ShoppingCart size={16} className="text-realize" />
                <b>Venda nº {v.numero}</b><span className="text-slate-500">{fmtData(v.data)} · {un(v.unidadeId)?.nome} · {v.pagamento}</span>
                <b className="ml-auto">{fmtMoeda(v.total)}</b>
              </div>
              <ul className="px-4 py-2 text-sm">
                {v.itens.map((i, k) => (
                  <li key={k} className="flex justify-between gap-3 py-1"><span>{i.qtd} × {i.descricao}</span><span className="tabular-nums text-slate-600">{fmtMoeda(i.qtd * i.valorUnit)}</span></li>
                ))}
                {v.desconto > 0 && <li className="flex justify-between py-1 text-emerald-700"><span>Desconto</span><span>− {fmtMoeda(v.desconto)}</span></li>}
              </ul>
            </li>
          ))}
        </ul>
      ))}

      {aba === 'servicos' && (oss.length === 0 ? <Vazio titulo="Nenhum serviço registrado" /> : (
        <ul className="space-y-3">
          {oss.map((o) => {
            const m = db.motos.find((x) => x.id === o.motoId);
            return (
              <li key={o.id}>
                <button onClick={() => abrir({ tipo: 'os', id: o.id })} className="w-full rounded-xl border border-borda p-4 text-left hover:bg-slate-50">
                  <div className="flex flex-wrap items-center gap-2">
                    <Wrench size={16} className="text-realize" /><b>OS nº {o.numero}</b><span className="text-sm text-slate-500">{o.tipo} · {fmtData(o.abertura)}</span>
                    <span className="ml-auto"><SeloOS s={o.status} /></span>
                  </div>
                  <div className="mt-1 text-sm text-slate-600">{m?.modelo} ({m?.serie})</div>
                  {o.pecas.length > 0 && <div className="mt-1 text-sm text-slate-600">Peças: {o.pecas.map((p) => `${p.qtd} × ${db.pecas.find((x) => x.id === p.pecaId)?.nome}`).join(', ')}</div>}
                  {o.obs && <div className="mt-1 text-sm italic text-slate-500">“{o.obs}”</div>}
                </button>
              </li>
            );
          })}
        </ul>
      ))}
      {editar && <ClienteForm cliente={c} onFechar={() => setEditar(false)} />}
    </Modal>
  );
}

function Resumo({ rotulo, valor }: { rotulo: string; valor: string | number }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-3">
      <div className="text-xs text-slate-500">{rotulo}</div>
      <div className="mt-0.5 text-[15px] sm:text-xl font-extrabold tabular-nums whitespace-nowrap">{valor}</div>
    </div>
  );
}
