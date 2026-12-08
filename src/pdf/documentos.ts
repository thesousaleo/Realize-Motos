/** Banco de documentos: cada função monta a descrição (blocos) de um PDF a partir dos dados. */
import type { DB, Id, StatusMoto } from '../types';
import { checklistDe } from '../types';
import { nomeMec } from '../comissao';
import type { Bloco, Celula, DocSpec, Tom } from './motor';
import { diffDias, fmtData, fmtDataHora, fmtMoeda, garantiaAte, hoje, agora, ordinal, situacaoRevisao, type SituacaoRevisao } from '../utils';

export interface Ctx { db: DB; verCusto: boolean; autor: string }

const ROT_MOTO: Record<StatusMoto, [string, Tom]> = {
  disponivel: ['Disponível', 'verde'], reservada: ['Reservada', 'azul'], vendida: ['Vendida', 'escuro'],
  manutencao: ['Em manutenção', 'cinza'], transferencia: ['Em transferência', 'ambar'], montagem: ['Aguardando montagem', 'marca'],
};
const ROT_REV: Record<SituacaoRevisao, [string, Tom]> = {
  atrasada: ['Atrasada', 'vermelho'], vencendo: ['Vence em breve', 'ambar'], emdia: ['Em dia', 'verde'], concluida: ['Concluída', 'cinza'],
};
const TOM_OS: Record<string, Tom> = { Aberta: 'azul', 'Em Andamento': 'marca', 'Aguardando Peça': 'ambar', Concluída: 'verde', Cancelada: 'cinza' };

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rodape = (c: Ctx) => `Gerado em ${fmtDataHora(agora())}${c.autor ? ` por ${c.autor}` : ''}`;
const un = (c: Ctx, id?: Id) => c.db.unidades.find((u) => u.id === id)?.nome ?? '—';
const cli = (c: Ctx, id?: Id) => c.db.clientes.find((x) => x.id === id);
const mot = (c: Ctx, id?: Id) => c.db.motos.find((x) => x.id === id);
const pec = (c: Ctx, id?: Id) => c.db.pecas.find((x) => x.id === id);
const totalOS = (o: DB['os'][number]) => o.maoDeObra + o.pecas.reduce((s, p) => s + p.qtd * p.valorUnit, 0);
const periodo = (de: string, ate: string) => (de <= '2000-01-01' ? `todo o período (até ${fmtData(ate)})` : `${fmtData(de)} a ${fmtData(ate)}`);
const noPeriodo = (d: string, de: string, ate: string) => d.slice(0, 10) >= de && d.slice(0, 10) <= ate;
const filtroUn = (u: string) => (id?: Id) => u === 'todas' || id === u;
const nomeFiltroUn = (c: Ctx, u: string) => (u === 'todas' ? 'Todas as unidades' : un(c, u));

function blocosRevisoes(c: Ctx, revs: DB['revisoes'], comCliente: boolean): Bloco {
  return {
    t: 'tabela',
    colunas: [
      { rot: 'Revisão', larg: 1.1 }, ...(comCliente ? [{ rot: 'Cliente', larg: 2 }] : []), { rot: 'Moto', larg: 1.8 },
      { rot: 'Prevista', larg: 1 }, { rot: 'Realizada', larg: 1 }, { rot: 'OS', larg: 0.7 }, { rot: 'Situação', larg: 1.3 },
    ],
    linhas: revs.map((r) => {
      const [rot, tom] = ROT_REV[situacaoRevisao(r)];
      const os = c.db.os.find((o) => o.id === r.osId);
      return [ordinal(r.ciclo), ...(comCliente ? [cli(c, r.clienteId)?.nome ?? '—'] : []), `${mot(c, r.motoId)?.modelo ?? ''}\n${mot(c, r.motoId)?.serie ?? ''}`,
        fmtData(r.prevista), fmtData(r.concluidaEm), os ? `nº ${os.numero}` : '—', { t: rot, tom }];
    }),
    vazio: 'Nenhuma revisão registrada.',
  };
}

function blocosOS(c: Ctx, oss: DB['os']): Bloco[] {
  const out: Bloco[] = [];
  for (const o of oss) {
    const m = mot(c, o.motoId);
    out.push({
      t: 'tabela',
      colunas: [{ rot: `OS nº ${o.numero} · ${o.tipo}`, larg: 3 }, { rot: 'Data', larg: 1 }, { rot: 'Status', larg: 1.2 }, { rot: 'Total', larg: 1, dir: true }],
      linhas: [
        [`${m?.modelo ?? ''} (${m?.serie ?? ''}) · ${un(c, o.unidadeId)}`, fmtData(o.conclusao ?? o.abertura), { t: o.status, tom: TOM_OS[o.status] }, fmtMoeda(totalOS(o))],
        ...(o.problema ? [[`Relato: ${o.problema}`, '', '', '']] : []),
        ...o.pecas.map((p) => [`Peça: ${p.qtd} × ${pec(c, p.pecaId)?.nome ?? ''}`, '', '', fmtMoeda(p.qtd * p.valorUnit)]),
        ...(o.maoDeObra ? [['Mão de obra', '', '', fmtMoeda(o.maoDeObra)]] : []),
        ...(o.obs ? [[`Observações do mecânico: ${o.obs}`, '', '', '']] : []),
      ] as Celula[][],
    });
  }
  return out;
}

/* ============================ FICHAS ============================ */

export function fichaCliente(c: Ctx, clienteId: Id): DocSpec {
  const x = cli(c, clienteId)!;
  const motos = c.db.motos.filter((m) => m.clienteId === x.id);
  const vendas = c.db.vendas.filter((v) => v.clienteId === x.id).sort((a, b) => b.data.localeCompare(a.data));
  const oss = c.db.os.filter((o) => o.clienteId === x.id && o.status !== 'Cancelada').sort((a, b) => b.abertura.localeCompare(a.abertura));
  const revs = c.db.revisoes.filter((r) => r.clienteId === x.id).sort((a, b) => a.prevista.localeCompare(b.prevista));
  const gastoVendas = vendas.reduce((s, v) => s + v.total, 0);
  const gastoOS = oss.filter((o) => o.status === 'Concluída').reduce((s, o) => s + totalOS(o), 0);
  const prox = revs.find((r) => r.status === 'pendente');
  return {
    arquivo: `Ficha-Cliente-${slug(x.nome)}.pdf`,
    tipo: 'Ficha do cliente',
    titulo: x.nome,
    subtitulo: `Cliente desde ${fmtData(x.criadoEm)} · ${un(c, x.unidadeId)}`,
    rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Motos', String(motos.length)], ['Compras', String(vendas.length)], ['Total investido', fmtMoeda(gastoVendas + gastoOS)],
        ['Próxima revisão', prox ? fmtData(prox.prevista) : '—', prox ? ROT_REV[situacaoRevisao(prox)][1] : undefined]] },
      { t: 'secao', texto: 'Dados cadastrais' },
      { t: 'kv', itens: [['Nome completo', x.nome], ['CPF', x.cpf], ['Telefone / WhatsApp', x.telefone], ['E-mail', x.email], ['Endereço', x.endereco], ['Unidade de cadastro', un(c, x.unidadeId)]] },
      ...(x.obs ? [{ t: 'aviso', texto: `Observações: ${x.obs}` } as Bloco] : []),
      { t: 'secao', texto: 'Motos do cliente' },
      {
        t: 'tabela',
        colunas: [{ rot: 'Modelo', larg: 2 }, { rot: 'Nº de série', larg: 2 }, { rot: 'Compra', larg: 1 }, { rot: 'Garantia', larg: 1.4 }, { rot: 'Próxima revisão', larg: 1.6 }],
        linhas: motos.map((m) => {
          const g = garantiaAte(m.dataVenda);
          const r = revs.find((v) => v.motoId === m.id && v.status === 'pendente');
          return [`${m.modelo} · ${m.cor}`, m.serie, fmtData(m.dataVenda), g ? { t: g >= hoje() ? `Até ${fmtData(g)}` : 'Vencida', tom: g >= hoje() ? 'verde' : 'cinza' } : '—',
            r ? `${ordinal(r.ciclo)} · ${fmtData(r.prevista)}` : '—'];
        }),
        vazio: 'Este cliente ainda não comprou motos.',
      },
      { t: 'secao', texto: 'Histórico de compras' },
      {
        t: 'tabela',
        colunas: [{ rot: 'Venda', larg: 0.8 }, { rot: 'Data', larg: 0.9 }, { rot: 'Itens', larg: 3.1 }, { rot: 'Pagamento', larg: 1.7 }, { rot: 'Total', larg: 1.1, dir: true }],
        linhas: vendas.map((v) => [`nº ${v.numero}`, fmtData(v.data), v.itens.map((i) => `${i.qtd} × ${i.descricao}`).join('\n'), v.pagamento, fmtMoeda(v.total)]),
        total: vendas.length ? ['', '', 'Total em compras', '', fmtMoeda(gastoVendas)] : undefined,
        vazio: 'Nenhuma compra registrada.',
      },
      { t: 'secao', texto: 'Revisões trimestrais' },
      blocosRevisoes(c, revs, false),
      { t: 'secao', texto: 'Ordens de serviço' },
      ...(oss.length ? blocosOS(c, oss) : [{ t: 'texto', texto: 'Nenhum serviço registrado.', cor: 'cinza' } as Bloco]),
    ],
  };
}

export function fichaMoto(c: Ctx, motoId: Id): DocSpec {
  const m = mot(c, motoId)!;
  const dono = cli(c, m.clienteId);
  const g = garantiaAte(m.dataVenda);
  const revs = c.db.revisoes.filter((r) => r.motoId === m.id).sort((a, b) => a.ciclo - b.ciclo);
  const oss = c.db.os.filter((o) => o.motoId === m.id && o.status !== 'Cancelada').sort((a, b) => b.abertura.localeCompare(a.abertura));
  const hist = c.db.eventos.filter((e) => e.motoId === m.id).sort((a, b) => a.data.localeCompare(b.data));
  const [rot, tom] = ROT_MOTO[m.status];
  return {
    arquivo: `Ficha-Moto-${slug(m.serie)}.pdf`,
    tipo: 'Ficha da moto',
    titulo: `${m.modelo} · ${m.cor}`,
    subtitulo: `${m.marca} · Nº de série ${m.serie}`,
    codigo: m.serie,
    rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Status', rot, tom], ['Unidade', un(c, m.unidadeId)], ['Preço de venda', fmtMoeda(m.preco)], ...(c.verCusto ? [['Preço de custo', fmtMoeda(m.custo)] as [string, string]] : [])] },
      { t: 'secao', texto: 'Especificações' },
      { t: 'kv', itens: [['Modelo', m.modelo], ['Marca / linha', m.marca], ['Cor', m.cor], ['Potência do motor', `${m.potenciaW} W`], ['Bateria', m.bateria], ['Autonomia aproximada', `${m.autonomiaKm} km`], ['Nº de chassi / série', m.serie], ['Entrada no estoque', fmtData(m.entrada)], ['Categoria', 'Autopropelido (dispensa CNH)']] },
      ...(m.obs ? [{ t: 'aviso', texto: `Observações: ${m.obs}` } as Bloco] : []),
      ...(dono ? [
        { t: 'secao', texto: 'Proprietário' } as Bloco,
        { t: 'kv', itens: [['Cliente', dono.nome], ['CPF', dono.cpf], ['Telefone', dono.telefone], ['Data da compra', fmtData(m.dataVenda)], ['Garantia até', g ? `${fmtData(g)} (${g >= hoje() ? 'vigente' : 'vencida'})` : '—'], ['Venda', c.db.vendas.find((v) => v.id === m.vendaId) ? `nº ${c.db.vendas.find((v) => v.id === m.vendaId)!.numero}` : '—']] } as Bloco,
      ] : []),
      { t: 'secao', texto: 'Revisões trimestrais' },
      blocosRevisoes(c, revs, false),
      { t: 'secao', texto: 'Serviços realizados' },
      ...(oss.length ? blocosOS(c, oss) : [{ t: 'texto', texto: 'Nenhum serviço registrado.', cor: 'cinza' } as Bloco]),
      { t: 'secao', texto: 'Linha do tempo' },
      { t: 'tabela', colunas: [{ rot: 'Data', larg: 1.2 }, { rot: 'Registro', larg: 5 }], linhas: hist.map((e) => [fmtDataHora(e.data), e.texto]), vazio: 'Sem registros.' },
    ],
  };
}

export function historicoRevisoesCliente(c: Ctx, clienteId: Id): DocSpec {
  const x = cli(c, clienteId)!;
  const revs = c.db.revisoes.filter((r) => r.clienteId === x.id).sort((a, b) => a.prevista.localeCompare(b.prevista));
  const oss = c.db.os.filter((o) => o.clienteId === x.id && o.status === 'Concluída').sort((a, b) => b.abertura.localeCompare(a.abertura));
  const feitas = revs.filter((r) => r.status === 'concluida').length;
  const prox = revs.find((r) => r.status === 'pendente');
  return {
    arquivo: `Historico-Revisoes-${slug(x.nome)}.pdf`,
    tipo: 'Histórico de revisões',
    titulo: x.nome,
    subtitulo: `${x.telefone} · ${un(c, x.unidadeId)}`,
    rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Revisões feitas', String(feitas)], ['Serviços concluídos', String(oss.length)],
        ['Próxima revisão', prox ? fmtData(prox.prevista) : '—', prox ? ROT_REV[situacaoRevisao(prox)][1] : undefined]] },
      { t: 'aviso', texto: 'As motos elétricas Realize devem passar por revisão a cada 90 dias. A revisão em dia preserva a garantia, a vida útil da bateria e a sua segurança.' },
      { t: 'secao', texto: 'Revisões trimestrais' },
      blocosRevisoes(c, revs, false),
      { t: 'secao', texto: 'Detalhes dos serviços' },
      ...(oss.length ? blocosOS(c, oss) : [{ t: 'texto', texto: 'Nenhum serviço concluído.', cor: 'cinza' } as Bloco]),
    ],
  };
}

/* ============================ COMPROVANTES ============================ */

export function reciboVenda(c: Ctx, vendaId: Id): DocSpec {
  const v = c.db.vendas.find((x) => x.id === vendaId)!;
  const x = cli(c, v.clienteId);
  const bruto = v.itens.reduce((s, i) => s + i.qtd * i.valorUnit, 0);
  const motos = v.itens.filter((i) => i.tipo === 'moto');
  const rev1 = c.db.revisoes.find((r) => motos.some((m) => m.refId === r.motoId) && r.ciclo === 1);
  return {
    arquivo: `Venda-${v.numero}-${slug(x?.nome ?? '')}.pdf`,
    tipo: 'Comprovante de venda',
    titulo: x?.nome ?? 'Cliente',
    subtitulo: `${fmtData(v.data)} · ${un(c, v.unidadeId)}`,
    codigo: `Venda nº ${v.numero}`,
    rodape: rodape(c),
    blocos: [
      { t: 'kv', itens: [['Cliente', x?.nome ?? ''], ['CPF', x?.cpf ?? ''], ['Telefone', x?.telefone ?? ''], ['Data', fmtData(v.data)], ['Unidade', un(c, v.unidadeId)], ['Forma de pagamento', v.pagamento]] },
      { t: 'secao', texto: 'Itens' },
      {
        t: 'tabela',
        colunas: [{ rot: 'Descrição', larg: 4 }, { rot: 'Qtd.', larg: 0.6, dir: true }, { rot: 'Unitário', larg: 1.2, dir: true }, { rot: 'Total', larg: 1.2, dir: true }],
        linhas: [
          ...v.itens.map((i) => [i.descricao, String(i.qtd), fmtMoeda(i.valorUnit), fmtMoeda(i.qtd * i.valorUnit)]),
          ...(v.desconto ? [['Desconto', '', '', `- ${fmtMoeda(v.desconto)}`]] : []),
        ],
        total: ['Total pago', '', '', fmtMoeda(v.total)],
      },
      ...(v.obs ? [{ t: 'aviso', texto: `Observações: ${v.obs}` } as Bloco] : []),
      ...(motos.length ? [{ t: 'aviso', texto: `Garantia de 12 meses a partir de ${fmtData(v.data)}, mantida com as revisões trimestrais em dia.${rev1 ? ` Sua 1ª revisão está prevista para ${fmtData(rev1.prevista)}.` : ''}` } as Bloco] : []),
      { t: 'texto', texto: `Valor bruto ${fmtMoeda(bruto)}${v.desconto ? ` · desconto ${fmtMoeda(v.desconto)}` : ''} · total ${fmtMoeda(v.total)}. Este documento não substitui a nota fiscal.`, tam: 8.5, cor: 'cinza' },
      { t: 'assinaturas', nomes: [x?.nome ?? 'Cliente', `Realize Motos · ${un(c, v.unidadeId)}`] },
    ],
  };
}

export function comprovanteOS(c: Ctx, osId: Id): DocSpec {
  const o = c.db.os.find((x) => x.id === osId)!;
  const x = cli(c, o.clienteId);
  const m = mot(c, o.motoId);
  const prox = c.db.revisoes.filter((r) => r.motoId === o.motoId && r.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0];
  return {
    arquivo: `OS-${o.numero}-${slug(x?.nome ?? m?.serie ?? '')}.pdf`,
    tipo: 'Ordem de serviço',
    titulo: `${o.tipo}`,
    subtitulo: `${x?.nome ?? 'Moto do estoque'} · ${m?.modelo ?? ''} (${m?.serie ?? ''})`,
    codigo: `OS nº ${o.numero}`,
    rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Status', o.status, TOM_OS[o.status]], ['Abertura', fmtData(o.abertura)], ['Conclusão', fmtData(o.conclusao)], ['Total', fmtMoeda(totalOS(o))]] },
      { t: 'kv', itens: x ? [['Cliente', x.nome], ['CPF', x.cpf], ['Telefone', x.telefone], ['Moto', `${m?.modelo ?? ''} · ${m?.cor ?? ''}`], ['Nº de série', m?.serie ?? ''], ['Unidade', un(c, o.unidadeId)]]
        : [['Moto', `${m?.modelo ?? ''} · ${m?.cor ?? ''}`], ['Nº de série', m?.serie ?? ''], ['Unidade', un(c, o.unidadeId)]] },
      ...(o.problema ? [{ t: 'aviso', texto: `Relato do cliente: ${o.problema}` } as Bloco] : []),
      ...(checklistDe(o.tipo) ? [{ t: 'secao', texto: o.tipo === 'Montagem' ? 'Checklist da montagem' : 'Checklist da revisão' } as Bloco, { t: 'checklist', itens: checklistDe(o.tipo)!.map((it, i) => [it, !!o.checklist[i]]) } as Bloco] : []),
      ...((o.mecanicos ?? []).length ? [{ t: 'kv', cols: 2, itens: [['Mecânico(s) responsável(is)', (o.mecanicos ?? []).map((x) => `${nomeMec(c.db, x.id)}${(o.mecanicos ?? []).length > 1 ? ` (${x.parte}%)` : ''}`).join(', ')], ['Tipo de serviço', o.tipo]] } as Bloco] : []),
      { t: 'secao', texto: 'Peças e serviços' },
      {
        t: 'tabela',
        colunas: [{ rot: 'Descrição', larg: 4 }, { rot: 'Qtd.', larg: 0.6, dir: true }, { rot: 'Unitário', larg: 1.2, dir: true }, { rot: 'Total', larg: 1.2, dir: true }],
        linhas: [
          ...o.pecas.map((p) => [pec(c, p.pecaId)?.nome ?? '', String(p.qtd), fmtMoeda(p.valorUnit), fmtMoeda(p.qtd * p.valorUnit)]),
          ['Mão de obra', '1', fmtMoeda(o.maoDeObra), fmtMoeda(o.maoDeObra)],
        ],
        total: ['Total', '', '', fmtMoeda(totalOS(o))],
      },
      ...(o.obs ? [{ t: 'secao', texto: 'Observações do mecânico' } as Bloco, { t: 'texto', texto: o.obs } as Bloco] : []),
      ...(prox ? [{ t: 'aviso', texto: `Sua próxima revisão (${ordinal(prox.ciclo)}) está prevista para ${fmtData(prox.prevista)}. Nós avisamos pelo WhatsApp!` } as Bloco] : []),
      { t: 'assinaturas', nomes: x ? [x.nome, 'Mecânico responsável'] : ['Mecânico responsável', 'Gerente da unidade'] },
    ],
  };
}

export function certificadoGarantia(c: Ctx, motoId: Id): DocSpec {
  const m = mot(c, motoId)!;
  const x = cli(c, m.clienteId);
  const g = garantiaAte(m.dataVenda);
  return {
    arquivo: `Garantia-${slug(m.serie)}.pdf`,
    tipo: 'Certificado de garantia',
    titulo: `${m.modelo} · ${m.cor}`,
    subtitulo: `Nº de série ${m.serie}`,
    codigo: g ? `Válido até ${fmtData(g)}` : undefined,
    rodape: rodape(c),
    blocos: [
      { t: 'kv', itens: [['Proprietário', x?.nome ?? ''], ['CPF', x?.cpf ?? ''], ['Telefone', x?.telefone ?? ''], ['Data da compra', fmtData(m.dataVenda)], ['Garantia até', fmtData(g)], ['Unidade', un(c, m.unidadeId)], ['Potência', `${m.potenciaW} W`], ['Bateria', m.bateria], ['Autonomia', `${m.autonomiaKm} km`]] },
      { t: 'secao', texto: 'Condições da garantia' },
      { t: 'texto', texto: 'A Realize Motos garante este veículo autopropelido contra defeitos de fabricação por 12 meses a partir da data da compra, desde que as revisões trimestrais (a cada 90 dias) sejam feitas em uma unidade Realize Motos.' },
      { t: 'texto', texto: 'Não estão cobertos: desgaste natural de pneus, pastilhas e lâmpadas; danos por queda, colisão, alagamento ou uso fora das especificações; uso de carregador não original; modificações feitas fora da rede Realize Motos.' },
      { t: 'aviso', texto: 'Este veículo é um autopropelido e dispensa CNH e emplacamento. Respeite as regras de circulação da sua cidade e use capacete.' },
      { t: 'secao', texto: 'Calendário de revisões' },
      {
        t: 'tabela',
        colunas: [{ rot: 'Revisão', larg: 1 }, { rot: 'Data prevista', larg: 1 }, { rot: 'Data realizada', larg: 1.2 }, { rot: 'Carimbo / assinatura', larg: 2.2 }],
        linhas: [1, 2, 3, 4].map((n) => {
          const r = c.db.revisoes.find((v) => v.motoId === m.id && v.ciclo === n);
          const prev = r?.prevista ?? (m.dataVenda ? addDias(m.dataVenda, 90 * n) : '');
          return [ordinal(n), fmtData(prev), fmtData(r?.concluidaEm), ''];
        }),
      },
      { t: 'assinaturas', nomes: [x?.nome ?? 'Proprietário', `Realize Motos · ${un(c, m.unidadeId)}`] },
    ],
  };
}
const addDias = (d: string, n: number) => {
  const [y, mo, da] = d.split('-').map(Number);
  const x = new Date(y, mo - 1, da + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/* ============================ RELATÓRIOS ============================ */

export interface Filtros { unidade: string; de: string; ate: string; situacoes?: SituacaoRevisao[]; status?: string; soAlerta?: boolean; mecanicoId?: string }

export function relVendas(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const vs = c.db.vendas.filter((v) => fu(v.unidadeId) && noPeriodo(v.data, f.de, f.ate)).sort((a, b) => a.data.localeCompare(b.data) || a.numero - b.numero);
  const total = vs.reduce((s, v) => s + v.total, 0);
  const motos = vs.reduce((s, v) => s + v.itens.filter((i) => i.tipo === 'moto').length, 0);
  const pagamentos = [...new Set(vs.map((v) => v.pagamento))].map((p) => [p, vs.filter((v) => v.pagamento === p)] as const).sort((a, b) => b[1].length - a[1].length);
  const unidades = c.db.unidades.filter((u) => fu(u.id));
  // lucro estimado só para quem vê custo
  const custo = vs.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.qtd * (i.tipo === 'moto' ? mot(c, i.refId)?.custo ?? 0 : pec(c, i.refId)?.custo ?? 0), 0), 0);
  return {
    arquivo: `Relatorio-Vendas-${f.de}-a-${f.ate}.pdf`,
    tipo: 'Relatório de vendas',
    titulo: `Vendas de ${periodo(f.de, f.ate)}`,
    subtitulo: nomeFiltroUn(c, f.unidade),
    rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Faturamento', fmtMoeda(total), 'marca'], ['Vendas', String(vs.length)], ['Motos vendidas', String(motos)], ['Ticket médio', fmtMoeda(vs.length ? total / vs.length : 0)]] },
      ...(c.verCusto ? [{ t: 'kv', cols: 3, itens: [['Custo dos itens vendidos', fmtMoeda(custo)], ['Margem bruta estimada', fmtMoeda(total - custo)], ['Margem %', total ? `${(((total - custo) / total) * 100).toFixed(1).replace('.', ',')}%` : '—']] } as Bloco] : []),
      { t: 'secao', texto: 'Por unidade' },
      { t: 'tabela', colunas: [{ rot: 'Unidade', larg: 3 }, { rot: 'Vendas', larg: 1, dir: true }, { rot: 'Motos', larg: 1, dir: true }, { rot: 'Faturamento', larg: 1.6, dir: true }],
        linhas: unidades.map((u) => { const x = vs.filter((v) => v.unidadeId === u.id); return [u.nome, String(x.length), String(x.reduce((s, v) => s + v.itens.filter((i) => i.tipo === 'moto').length, 0)), fmtMoeda(x.reduce((s, v) => s + v.total, 0))]; }),
        total: ['Total', String(vs.length), String(motos), fmtMoeda(total)] },
      { t: 'secao', texto: 'Por forma de pagamento' },
      { t: 'tabela', colunas: [{ rot: 'Forma de pagamento', larg: 3 }, { rot: 'Vendas', larg: 1, dir: true }, { rot: 'Valor', larg: 1.6, dir: true }, { rot: '% do total', larg: 1, dir: true }],
        linhas: pagamentos.map(([p, x]) => { const s = x.reduce((a, v) => a + v.total, 0); return [p, String(x.length), fmtMoeda(s), total ? `${((s / total) * 100).toFixed(0)}%` : '—']; }),
        vazio: 'Nenhuma venda no período.' },
      { t: 'secao', texto: 'Vendas do período' },
      { t: 'tabela', colunas: [{ rot: 'Nº', larg: 0.6 }, { rot: 'Data', larg: 0.9 }, { rot: 'Cliente', larg: 1.9 }, { rot: 'Itens', larg: 2.4 }, { rot: 'Pagamento', larg: 1.6 }, { rot: 'Total', larg: 1.1, dir: true }],
        linhas: vs.map((v) => [String(v.numero), fmtData(v.data), cli(c, v.clienteId)?.nome ?? '', v.itens.map((i) => `${i.qtd > 1 ? `${i.qtd} × ` : ''}${i.descricao.split(' — ')[0]}`).join(', '), v.pagamento, fmtMoeda(v.total)]),
        total: vs.length ? ['', '', '', '', 'Total', fmtMoeda(total)] : undefined, vazio: 'Nenhuma venda no período.' },
    ],
  };
}

export function relRevisoes(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const sits = f.situacoes?.length ? f.situacoes : (['atrasada', 'vencendo', 'emdia'] as SituacaoRevisao[]);
  const H = hoje();
  const base = c.db.revisoes.filter((r) => fu(r.unidadeId));
  const conta = (s: SituacaoRevisao) => base.filter((r) => situacaoRevisao(r) === s).length;
  const blocos: Bloco[] = [{ t: 'cards', itens: [['Atrasadas', String(conta('atrasada')), 'vermelho'], ['Vencem em 15 dias', String(conta('vencendo')), 'ambar'], ['Em dia', String(conta('emdia')), 'verde'], ['Concluídas', String(conta('concluida'))]] }];
  for (const s of sits) {
    const rs = base.filter((r) => situacaoRevisao(r) === s).sort((a, b) => (s === 'concluida' ? (b.concluidaEm ?? '').localeCompare(a.concluidaEm ?? '') : a.prevista.localeCompare(b.prevista)));
    blocos.push({ t: 'secao', texto: `${ROT_REV[s][0]} (${rs.length})` });
    blocos.push({
      t: 'tabela',
      colunas: [{ rot: 'Cliente', larg: 2 }, { rot: 'Telefone', larg: 1.3 }, { rot: 'Moto / série', larg: 2 }, { rot: 'Unidade', larg: 1.2 }, { rot: 'Ciclo', larg: 0.9 }, { rot: s === 'concluida' ? 'Feita em' : 'Prevista', larg: 1 }, { rot: s === 'concluida' ? 'OS' : 'Contato', larg: 1.1 }],
      linhas: rs.map((r) => {
        const x = cli(c, r.clienteId); const m = mot(c, r.motoId); const d = diffDias(r.prevista, H);
        return [x?.nome ?? '', x?.telefone ?? '', `${m?.modelo ?? ''}\n${m?.serie ?? ''}`, un(c, r.unidadeId).replace('Unidade ', ''), ordinal(r.ciclo),
          s === 'concluida' ? fmtData(r.concluidaEm) : `${fmtData(r.prevista)}${d < 0 ? `\n${-d} dias atraso` : ''}`,
          s === 'concluida' ? (c.db.os.find((o) => o.id === r.osId) ? `nº ${c.db.os.find((o) => o.id === r.osId)!.numero}` : '—') : r.ultimoContato ? `Contatado ${fmtData(r.ultimoContato)}` : '[ ] ligar'];
      }),
      vazio: 'Nenhuma revisão nesta situação.',
    });
  }
  return { arquivo: `Relatorio-Revisoes-${H}.pdf`, tipo: 'Relatório de revisões', titulo: 'Revisões trimestrais', subtitulo: `${nomeFiltroUn(c, f.unidade)} · posição em ${fmtData(H)}`, rodape: rodape(c), paisagem: true, blocos };
}

export function relEstoqueMotos(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const ms = c.db.motos.filter((m) => fu(m.unidadeId) && (f.status ? f.status === 'estoque' ? m.status !== 'vendida' : m.status === f.status : m.status !== 'vendida'))
    .sort((a, b) => a.unidadeId.localeCompare(b.unidadeId) || a.modelo.localeCompare(b.modelo));
  const venda = ms.reduce((s, m) => s + m.preco, 0);
  const custo = ms.reduce((s, m) => s + m.custo, 0);
  const modelos = [...new Set(ms.map((m) => m.modelo))].map((mod) => [mod, ms.filter((m) => m.modelo === mod)] as const);
  return {
    arquivo: `Estoque-Motos-${hoje()}.pdf`, tipo: 'Estoque de motos', titulo: 'Estoque de motos elétricas', subtitulo: `${nomeFiltroUn(c, f.unidade)} · posição em ${fmtData(hoje())}`, rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Motos', String(ms.length)], ['Disponíveis', String(ms.filter((m) => m.status === 'disponivel').length), 'verde'], ['Valor de venda', fmtMoeda(venda)], ...(c.verCusto ? [['Valor de custo', fmtMoeda(custo)] as [string, string]] : [])] },
      { t: 'secao', texto: 'Resumo por modelo' },
      { t: 'tabela', colunas: [{ rot: 'Modelo', larg: 2.5 }, ...c.db.unidades.filter((u) => fu(u.id)).map((u) => ({ rot: u.nome.replace('Unidade ', ''), larg: 1, dir: true })), { rot: 'Total', larg: 0.9, dir: true }],
        linhas: modelos.map(([mod, x]) => [mod, ...c.db.unidades.filter((u) => fu(u.id)).map((u) => String(x.filter((m) => m.unidadeId === u.id).length)), String(x.length)]), vazio: 'Nenhuma moto.' },
      { t: 'secao', texto: 'Motos uma a uma' },
      { t: 'tabela', colunas: [{ rot: 'Modelo / cor', larg: 2 }, { rot: 'Nº de série', larg: 2 }, { rot: 'Unidade', larg: 1.2 }, { rot: 'Entrada', larg: 1 }, { rot: 'Status', larg: 1.4 }, ...(c.verCusto ? [{ rot: 'Custo', larg: 1.1, dir: true }] : []), { rot: 'Preço', larg: 1.1, dir: true }],
        linhas: ms.map((m) => [`${m.modelo} · ${m.cor}`, m.serie, un(c, m.unidadeId).replace('Unidade ', ''), fmtData(m.entrada), { t: ROT_MOTO[m.status][0], tom: ROT_MOTO[m.status][1] }, ...(c.verCusto ? [fmtMoeda(m.custo)] : []), fmtMoeda(m.preco)]),
        total: ms.length ? ['Total', '', '', '', String(ms.length), ...(c.verCusto ? [fmtMoeda(custo)] : []), fmtMoeda(venda)] : undefined, vazio: 'Nenhuma moto.' },
    ],
  };
}

export function relEstoquePecas(c: Ctx, f: Filtros): DocSpec {
  const us = c.db.unidades.filter((u) => u.ativa && filtroUn(f.unidade)(u.id));
  const alerta = (p: DB['pecas'][number]) => us.some((u) => (p.saldo[u.id] ?? 0) < p.minimo);
  const ps = c.db.pecas.filter((p) => !f.soAlerta || alerta(p)).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome));
  const qtd = (p: DB['pecas'][number]) => us.reduce((s, u) => s + (p.saldo[u.id] ?? 0), 0);
  const valorCusto = ps.reduce((s, p) => s + qtd(p) * p.custo, 0);
  const valorVenda = ps.reduce((s, p) => s + qtd(p) * p.preco, 0);
  const repor = c.db.pecas.flatMap((p) => us.filter((u) => (p.saldo[u.id] ?? 0) < p.minimo).map((u) => ({ p, u, s: p.saldo[u.id] ?? 0 })));
  return {
    arquivo: `${f.soAlerta ? 'Lista-Reposicao' : 'Estoque-Pecas'}-${hoje()}.pdf`, tipo: f.soAlerta ? 'Lista de reposição' : 'Estoque de peças',
    titulo: f.soAlerta ? 'Peças para repor' : 'Estoque de peças e acessórios', subtitulo: `${nomeFiltroUn(c, f.unidade)} · posição em ${fmtData(hoje())}`, rodape: rodape(c), paisagem: !f.soAlerta,
    blocos: [
      { t: 'cards', itens: [['Itens', String(ps.length)], ['Abaixo do mínimo', String(repor.length), repor.length ? 'ambar' : undefined], ['Zerados', String(repor.filter((r) => r.s === 0).length), repor.some((r) => r.s === 0) ? 'vermelho' : undefined],
        [c.verCusto ? 'Valor em estoque (custo)' : 'Valor em estoque (venda)', fmtMoeda(c.verCusto ? valorCusto : valorVenda)]] },
      ...(f.soAlerta ? [
        { t: 'secao', texto: 'Comprar ou transferir' } as Bloco,
        { t: 'tabela', colunas: [{ rot: 'Peça', larg: 2.6 }, { rot: 'Código', larg: 1.1 }, { rot: 'Unidade', larg: 1.3 }, { rot: 'Saldo', larg: 0.7, dir: true }, { rot: 'Mínimo', larg: 0.7, dir: true }, { rot: 'Repor', larg: 0.7, dir: true }, { rot: 'Feito', larg: 0.7 }],
          linhas: repor.sort((a, b) => a.s - b.s).map((r) => [r.p.nome, r.p.sku, r.u.nome.replace('Unidade ', ''), r.s === 0 ? { t: '0', tom: 'vermelho' } : String(r.s), String(r.p.minimo), { t: String(Math.max(r.p.minimo * 2 - r.s, 1)), negrito: true }, '[  ]']),
          vazio: 'Nenhuma peça abaixo do mínimo.' } as Bloco,
      ] : [
        { t: 'tabela', colunas: [{ rot: 'Peça', larg: 2.6 }, { rot: 'Código', larg: 1.1 }, { rot: 'Categoria', larg: 1.5 }, ...us.map((u) => ({ rot: u.nome.replace('Unidade ', ''), larg: 0.9, dir: true })), { rot: 'Mín.', larg: 0.6, dir: true }, { rot: 'Total', larg: 0.7, dir: true }, ...(c.verCusto ? [{ rot: 'Custo', larg: 1, dir: true }] : []), { rot: 'Venda', larg: 1, dir: true }],
          linhas: ps.map((p) => [p.nome, p.sku, p.categoria, ...us.map((u): Celula => { const s = p.saldo[u.id] ?? 0; return s === 0 ? { t: '0', tom: 'vermelho' } : s < p.minimo ? { t: String(s), tom: 'ambar' } : String(s); }), String(p.minimo), String(qtd(p)), ...(c.verCusto ? [fmtMoeda(p.custo)] : []), fmtMoeda(p.preco)]),
          vazio: 'Nenhuma peça.' } as Bloco,
      ]),
    ],
  };
}

export function relOS(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const os = c.db.os.filter((o) => fu(o.unidadeId) && noPeriodo(o.abertura, f.de, f.ate) && (!f.status || f.status === 'todas' || (f.status === 'abertas' ? !['Concluída', 'Cancelada'].includes(o.status) : o.status === f.status)))
    .sort((a, b) => a.numero - b.numero);
  const concl = os.filter((o) => o.status === 'Concluída');
  const fat = concl.reduce((s, o) => s + totalOS(o), 0);
  const mo = concl.reduce((s, o) => s + o.maoDeObra, 0);
  const pecasUsadas = new Map<string, number>();
  concl.forEach((o) => o.pecas.forEach((p) => pecasUsadas.set(p.pecaId, (pecasUsadas.get(p.pecaId) ?? 0) + p.qtd)));
  return {
    arquivo: `Relatorio-OS-${f.de}-a-${f.ate}.pdf`, tipo: 'Relatório da oficina', titulo: `Ordens de serviço de ${periodo(f.de, f.ate)}`, subtitulo: nomeFiltroUn(c, f.unidade), rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['OS no período', String(os.length)], ['Concluídas', String(concl.length), 'verde'], ['Em aberto', String(os.filter((o) => !['Concluída', 'Cancelada'].includes(o.status)).length), 'ambar'], ['Faturado', fmtMoeda(fat), 'marca']] },
      { t: 'kv', cols: 3, itens: [['Mão de obra', fmtMoeda(mo)], ['Peças aplicadas', fmtMoeda(fat - mo)], ['Revisões trimestrais', String(os.filter((o) => o.tipo === 'Revisão Trimestral').length)]] },
      { t: 'secao', texto: 'Ordens de serviço' },
      { t: 'tabela', colunas: [{ rot: 'OS', larg: 0.6 }, { rot: 'Abertura', larg: 0.9 }, { rot: 'Cliente', larg: 1.8 }, { rot: 'Moto', larg: 1.3 }, { rot: 'Tipo', larg: 1.5 }, { rot: 'Status', larg: 1.3 }, { rot: 'Total', larg: 1, dir: true }],
        linhas: os.map((o) => [String(o.numero), fmtData(o.abertura), cli(c, o.clienteId)?.nome ?? '', mot(c, o.motoId)?.modelo ?? '', o.tipo, { t: o.status, tom: TOM_OS[o.status] }, fmtMoeda(totalOS(o))]),
        vazio: 'Nenhuma OS no período.' },
      { t: 'secao', texto: 'Peças mais usadas (OS concluídas)' },
      { t: 'tabela', colunas: [{ rot: 'Peça', larg: 4 }, { rot: 'Quantidade', larg: 1, dir: true }],
        linhas: [...pecasUsadas].sort((a, b) => b[1] - a[1]).map(([id, q]) => [pec(c, id)?.nome ?? '', String(q)]), vazio: 'Nenhuma peça aplicada.' },
    ],
  };
}

export function relClientes(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const cs = c.db.clientes.filter((x) => fu(x.unidadeId)).sort((a, b) => a.nome.localeCompare(b.nome));
  return {
    arquivo: `Clientes-${hoje()}.pdf`, tipo: 'Cadastro de clientes', titulo: 'Clientes cadastrados', subtitulo: `${nomeFiltroUn(c, f.unidade)} · ${cs.length} clientes`, rodape: rodape(c), paisagem: true,
    blocos: [{
      t: 'tabela',
      colunas: [{ rot: 'Nome', larg: 2.2 }, { rot: 'CPF', larg: 1.3 }, { rot: 'Telefone', larg: 1.3 }, { rot: 'E-mail', larg: 2 }, { rot: 'Unidade', larg: 1 }, { rot: 'Motos', larg: 0.6, dir: true }, { rot: 'Compras', larg: 1.1, dir: true }, { rot: 'Próx. revisão', larg: 1.1 }],
      linhas: cs.map((x) => {
        const r = c.db.revisoes.filter((v) => v.clienteId === x.id && v.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0];
        return [x.nome, x.cpf, x.telefone, x.email || '—', un(c, x.unidadeId).replace('Unidade ', ''), String(c.db.motos.filter((m) => m.clienteId === x.id).length),
          fmtMoeda(c.db.vendas.filter((v) => v.clienteId === x.id).reduce((s, v) => s + v.total, 0)), r ? { t: fmtData(r.prevista), tom: ROT_REV[situacaoRevisao(r)][1] } : '—'];
      }),
      vazio: 'Nenhum cliente.',
    }],
  };
}

export function relTransferencias(c: Ctx, f: Filtros): DocSpec {
  const ts = c.db.transferencias.filter((t) => noPeriodo(t.criadaEm, f.de, f.ate) && (filtroUn(f.unidade)(t.origemId) || filtroUn(f.unidade)(t.destinoId))).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
  const ST: Record<string, [string, Tom]> = { transito: ['Em trânsito', 'ambar'], recebido: ['Recebido', 'verde'], cancelado: ['Cancelado', 'cinza'] };
  return {
    arquivo: `Transferencias-${f.de}-a-${f.ate}.pdf`, tipo: 'Transferências', titulo: `Transferências de ${periodo(f.de, f.ate)}`, subtitulo: nomeFiltroUn(c, f.unidade), rodape: rodape(c),
    blocos: [
      { t: 'cards', itens: [['Total', String(ts.length)], ['Em trânsito', String(ts.filter((t) => t.status === 'transito').length), 'ambar'], ['Recebidas', String(ts.filter((t) => t.status === 'recebido').length), 'verde']] },
      { t: 'tabela', colunas: [{ rot: 'Data', larg: 1.1 }, { rot: 'Item', larg: 2.8 }, { rot: 'Origem', larg: 1 }, { rot: 'Destino', larg: 1 }, { rot: 'Status', larg: 1.1 }, { rot: 'Obs.', larg: 1.8 }],
        linhas: ts.map((t) => [fmtDataHora(t.criadaEm), t.tipo === 'moto' ? `${mot(c, t.motoId)?.modelo ?? ''} ${mot(c, t.motoId)?.serie ?? ''}` : `${t.qtd} × ${pec(c, t.pecaId)?.nome ?? ''}`,
          un(c, t.origemId).replace('Unidade ', ''), un(c, t.destinoId).replace('Unidade ', ''), { t: ST[t.status][0], tom: ST[t.status][1] }, t.obs || '—']),
        vazio: 'Nenhuma transferência no período.' },
    ],
  };
}

/* ============================ OFICINA: PRODUÇÃO E COMISSÕES ============================ */

const diaSemana = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  const n = new Date(y, m - 1, dd).toLocaleDateString('pt-BR', { weekday: 'long' });
  return n.charAt(0).toUpperCase() + n.slice(1);
};
const oQueFoiFeito = (c: Ctx, o: DB['os'][number]) => {
  const partes = [o.obs || o.problema || o.tipo];
  if (o.pecas.length) partes.push(`Peças: ${o.pecas.map((p) => `${p.qtd} × ${pec(c, p.pecaId)?.nome ?? ''}`).join(', ')}`);
  return partes.join('\n');
};
const mecsTxt = (c: Ctx, o: DB['os'][number]) => (o.mecanicos ?? []).map((x) => `${nomeMec(c.db, x.id)}${(o.mecanicos ?? []).length > 1 ? ` (${x.parte}%)` : ''}`).join(', ') || 'não informado';
const comissaoDe = (o: DB['os'][number], mecId?: string) => (o.comissoes ?? []).filter((x) => !mecId || x.mecanicoId === mecId).reduce((s, x) => s + x.valor, 0);

export function relProducao(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const doMec = (o: DB['os'][number]) => !f.mecanicoId || f.mecanicoId === 'todos' || (o.mecanicos ?? []).some((x) => x.id === f.mecanicoId);
  const concl = c.db.os.filter((o) => o.status === 'Concluída' && o.conclusao && fu(o.unidadeId) && noPeriodo(o.conclusao, f.de, f.ate) && doMec(o))
    .sort((a, b) => (a.conclusao ?? '').localeCompare(b.conclusao ?? '') || a.numero - b.numero);
  const andamento = c.db.os.filter((o) => ['Aberta', 'Em Andamento', 'Aguardando Peça'].includes(o.status) && fu(o.unidadeId) && doMec(o)).sort((a, b) => a.numero - b.numero);
  const mecId = f.mecanicoId && f.mecanicoId !== 'todos' ? f.mecanicoId : undefined;
  const totalCom = concl.reduce((s, o) => s + comissaoDe(o, mecId), 0);
  const dias = [...new Set(concl.map((o) => o.conclusao!))];
  const blocos: Bloco[] = [
    { t: 'cards', itens: [['Serviços concluídos', String(concl.length)], ['Montagens', String(concl.filter((o) => o.tipo === 'Montagem').length)], ['Revisões', String(concl.filter((o) => o.tipo === 'Revisão Trimestral').length)], [mecId ? 'Comissão do mecânico' : 'Comissões no período', fmtMoeda(totalCom), 'marca']] },
  ];
  for (const d of dias) {
    const doDia = concl.filter((o) => o.conclusao === d);
    blocos.push({ t: 'secao', texto: `${diaSemana(d)}, ${fmtData(d)} — ${doDia.length} serviço${doDia.length > 1 ? 's' : ''}` });
    blocos.push({
      t: 'tabela',
      colunas: [{ rot: 'OS', larg: 0.55 }, { rot: 'Serviço', larg: 1.15 }, { rot: 'Moto / modelo', larg: 1.5 }, { rot: 'Cliente', larg: 1.3 }, { rot: 'O que foi feito', larg: 2.6 }, { rot: 'Mecânico', larg: 1.4 }, { rot: 'Comissão', larg: 0.95, dir: true }],
      linhas: doDia.map((o) => {
        const m = mot(c, o.motoId);
        return [String(o.numero), { t: o.tipo, tom: o.tipo === 'Montagem' ? 'marca' : o.tipo === 'Revisão Trimestral' ? 'verde' : 'cinza' }, `${m?.modelo ?? ''} ${m?.cor ?? ''}\n${m?.serie ?? ''}`, cli(c, o.clienteId)?.nome ?? 'Estoque', oQueFoiFeito(c, o), mecsTxt(c, o), fmtMoeda(comissaoDe(o, mecId))];
      }),
      total: ['', '', '', '', '', 'Total do dia', fmtMoeda(doDia.reduce((s, o) => s + comissaoDe(o, mecId), 0))],
    });
  }
  if (!dias.length) blocos.push({ t: 'texto', texto: 'Nenhum serviço concluído no período.', cor: 'cinza' });
  blocos.push({ t: 'secao', texto: `Em andamento agora (${andamento.length}) — ainda sem comissão` });
  blocos.push({
    t: 'tabela',
    colunas: [{ rot: 'OS', larg: 0.6 }, { rot: 'Aberta em', larg: 1 }, { rot: 'Serviço', larg: 1.4 }, { rot: 'Moto', larg: 1.8 }, { rot: 'Mecânico', larg: 1.6 }, { rot: 'Status', larg: 1.3 }],
    linhas: andamento.map((o) => [String(o.numero), fmtData(o.abertura), o.tipo, `${mot(c, o.motoId)?.modelo ?? ''} · ${mot(c, o.motoId)?.serie ?? ''}`, mecsTxt(c, o), { t: o.status, tom: TOM_OS[o.status] }]),
    vazio: 'Nenhum serviço em andamento.',
  });
  blocos.push({ t: 'texto', texto: 'A comissão é registrada no dia em que a OS é concluída, com a regra válida naquele momento.', tam: 8.5, cor: 'cinza' });
  return {
    arquivo: `Producao-Oficina-${f.de}-a-${f.ate}.pdf`, tipo: 'Produção da oficina', paisagem: true,
    titulo: `Produção de ${periodo(f.de, f.ate)}`, subtitulo: `${nomeFiltroUn(c, f.unidade)}${mecId ? ` · ${nomeMec(c.db, mecId)}` : ' · todos os mecânicos'}`, rodape: rodape(c), blocos,
  };
}

export function fechamentoComissao(c: Ctx, f: Filtros): DocSpec {
  const fu = filtroUn(f.unidade);
  const concl = c.db.os.filter((o) => o.status === 'Concluída' && o.conclusao && noPeriodo(o.conclusao, f.de, f.ate) && fu(o.unidadeId));
  const mecs = c.db.mecanicos.filter((m) => (!f.mecanicoId || f.mecanicoId === 'todos' || m.id === f.mecanicoId) && (m.ativo || concl.some((o) => (o.mecanicos ?? []).some((x) => x.id === m.id))));
  const dele = (id: string) => concl.filter((o) => (o.mecanicos ?? []).some((x) => x.id === id)).sort((a, b) => (a.conclusao ?? '').localeCompare(b.conclusao ?? '') || a.numero - b.numero);
  const tot = (id: string) => dele(id).reduce((s, o) => s + comissaoDe(o, id), 0);
  const blocos: Bloco[] = [];
  if (mecs.length > 1) {
    blocos.push({ t: 'cards', itens: [['Mecânicos', String(mecs.length)], ['Serviços', String(concl.length)], ['Total a pagar', fmtMoeda(mecs.reduce((s, m) => s + tot(m.id), 0)), 'marca']] });
    blocos.push({ t: 'secao', texto: 'Resumo por mecânico' });
    blocos.push({
      t: 'tabela',
      colunas: [{ rot: 'Mecânico', larg: 2 }, { rot: 'Unidade', larg: 1.2 }, { rot: 'Montagens', larg: 0.9, dir: true }, { rot: 'Revisões', larg: 0.9, dir: true }, { rot: 'Outros', larg: 0.8, dir: true }, { rot: 'Comissão', larg: 1.2, dir: true }],
      linhas: mecs.map((m) => { const x = dele(m.id); return [m.nome, un(c, m.unidadeId).replace('Unidade ', ''), String(x.filter((o) => o.tipo === 'Montagem').length), String(x.filter((o) => o.tipo === 'Revisão Trimestral').length), String(x.filter((o) => o.tipo !== 'Montagem' && o.tipo !== 'Revisão Trimestral').length), fmtMoeda(tot(m.id))]; }),
      total: ['Total', '', '', '', '', fmtMoeda(mecs.reduce((s, m) => s + tot(m.id), 0))],
    });
    const semMec = concl.filter((o) => !(o.mecanicos ?? []).length);
    if (semMec.length) blocos.push({ t: 'aviso', texto: `Atenção: ${semMec.length} serviço(s) concluído(s) no período sem mecânico informado (OS ${semMec.map((o) => o.numero).join(', ')}). Eles não entram na comissão.` });
  }
  mecs.forEach((m, i) => {
    const x = dele(m.id);
    if (mecs.length > 1) blocos.push({ t: 'quebra' });
    else if (i === 0) blocos.push({ t: 'cards', itens: [['Serviços', String(x.length)], ['Montagens', String(x.filter((o) => o.tipo === 'Montagem').length)], ['Revisões', String(x.filter((o) => o.tipo === 'Revisão Trimestral').length)], ['A receber', fmtMoeda(tot(m.id)), 'marca']] });
    blocos.push({ t: 'secao', texto: `${m.nome} · ${un(c, m.unidadeId)}` });
    blocos.push({ t: 'texto', texto: `Regra: ${m.regraPropria ? 'própria do mecânico' : 'regra geral da oficina'}. Período: ${periodo(f.de, f.ate)}.`, tam: 9, cor: 'cinza' });
    blocos.push({
      t: 'tabela',
      colunas: [{ rot: 'Data', larg: 0.9 }, { rot: 'OS', larg: 0.55 }, { rot: 'Serviço', larg: 1.3 }, { rot: 'Moto / série', larg: 2 }, { rot: 'Cliente', larg: 1.4 }, { rot: 'Parte', larg: 0.6, dir: true }, { rot: 'Comissão', larg: 1, dir: true }],
      linhas: x.map((o) => [fmtData(o.conclusao), String(o.numero), o.tipo, `${mot(c, o.motoId)?.modelo ?? ''}\n${mot(c, o.motoId)?.serie ?? ''}`, cli(c, o.clienteId)?.nome ?? 'Estoque',
        `${(o.mecanicos ?? []).find((y) => y.id === m.id)?.parte ?? 0}%`, fmtMoeda(comissaoDe(o, m.id))]),
      total: x.length ? ['', '', '', '', '', 'Total', fmtMoeda(tot(m.id))] : undefined,
      vazio: 'Nenhum serviço concluído no período.',
    });
    blocos.push({ t: 'texto', texto: `Declaro que conferi os serviços acima e recebi ${fmtMoeda(tot(m.id))} referente à comissão do período.`, tam: 9.5 });
    blocos.push({ t: 'assinaturas', nomes: [m.nome, 'Diretoria / Gerente'] });
  });
  if (!mecs.length) blocos.push({ t: 'texto', texto: 'Nenhum mecânico cadastrado.', cor: 'cinza' });
  const um = mecs.length === 1 ? mecs[0] : undefined;
  return {
    arquivo: `Comissao-${um ? slug(um.nome) : 'Oficina'}-${f.de}-a-${f.ate}.pdf`, tipo: 'Fechamento de comissão',
    titulo: um ? um.nome : 'Comissões da oficina', subtitulo: `${periodo(f.de, f.ate)} · ${nomeFiltroUn(c, f.unidade)}`, rodape: rodape(c), blocos,
  };
}
