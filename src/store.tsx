import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DB, Perfil, Unidade, Moto, Peca, Cliente, OrdemServico, Pagamento, TipoOS, Evento, MovPeca, Id, StatusMoto, Mecanico, ConfigComissao } from './types';
import { CHECKLIST, checklistDe } from './types';
import { calcularComissoes, normalizar } from './comissao';
import { criarSeed, bancoVazio } from './seed';
import { agora, cpfValido, hoje, somaDias, soDigitos, uid, ordinal } from './utils';
import { MODO_ONLINE, api, type PerfilUsuario } from './online';

const CHAVE_DB = 'realize-motos-db-v1';
const CHAVE_PREF = 'realize-motos-pref-v1';

/* ---------- persistência (localStorage com fallback em memória) ---------- */
const ler = <T,>(k: string): T | null => {
  try {
    const s = localStorage.getItem(k);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};
const gravar = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* navegador sem armazenamento: segue em memória */
  }
};

/* ---------- permissões ---------- */
export type Acao =
  | 'verCusto' | 'gerirUnidades' | 'ajustarEstoque' | 'cadastrarProduto' | 'vender'
  | 'oficina' | 'transferir' | 'restaurar' | 'verUnidades';

const REGRAS: Record<Acao, Perfil[]> = {
  verCusto: ['admin', 'gerente'],
  gerirUnidades: ['admin'],
  verUnidades: ['admin', 'gerente'],
  ajustarEstoque: ['admin', 'gerente'],
  cadastrarProduto: ['admin', 'gerente'],
  vender: ['admin', 'gerente', 'vendedor'],
  oficina: ['admin', 'gerente', 'mecanico'],
  transferir: ['admin', 'gerente'],
  restaurar: ['admin'],
};

export const NOMES_PERFIL: Record<Perfil, string> = {
  admin: 'Diretoria (Admin)',
  gerente: 'Gerente de Unidade',
  vendedor: 'Vendedor',
  mecanico: 'Mecânico',
};

/* ---------- toasts ---------- */
export interface Toast { id: string; tipo: 'ok' | 'erro' | 'info'; texto: string }

export type Resultado<T = undefined> = { ok: true; valor: T } | { ok: false; erro: string };
const ok = <T,>(valor: T): Resultado<T> => ({ ok: true, valor });
const falha = (erro: string): Resultado<never> => ({ ok: false, erro });

class ErroNegocio extends Error {}
const exigir = (cond: unknown, msg: string): asserts cond => {
  if (!cond) throw new ErroNegocio(msg);
};

/* ---------- tipos de entrada das ações ---------- */
export interface NovaVenda {
  unidadeId: Id;
  clienteId: Id;
  motoIds: Id[];
  pecas: { pecaId: Id; qtd: number }[];
  pagamento: Pagamento;
  desconto: number;
  obs: string;
}
export interface NovaTransferencia {
  tipo: 'moto' | 'peca';
  motoId?: Id;
  pecaId?: Id;
  qtd?: number;
  origemId: Id;
  destinoId: Id;
  obs: string;
}
export interface NovaOS {
  tipo: TipoOS;
  unidadeId: Id;
  clienteId: Id;
  motoId: Id;
  revisaoId?: Id;
  problema: string;
  mecanicos?: { id: Id; parte: number }[];
}

export interface Inicial {
  db: DB;
  versao: number;
  usuario: PerfilUsuario;
}

export type Sincronia = 'ok' | 'salvando' | 'offline';

function useStoreInterno(inicial?: Inicial) {
  const [db, setDb] = useState<DB>(() => normalizar(inicial?.db ?? ler<DB>(CHAVE_DB) ?? criarSeed()));
  const pref = ler<{ perfil: Perfil; unidade: string }>(CHAVE_PREF);
  const [perfilDemo, setPerfil] = useState<Perfil>(pref?.perfil ?? 'admin');
  const perfil: Perfil = inicial ? (inicial.usuario.perfil ?? 'vendedor') : perfilDemo;
  const [unidade, setUnidade] = useState<string>(pref?.unidade ?? 'todas');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [sincronia, setSincronia] = useState<Sincronia>('ok');
  const dbRef = useRef(db);
  dbRef.current = db;

  useEffect(() => { if (!MODO_ONLINE) gravar(CHAVE_DB, db); }, [db]);
  useEffect(() => gravar(CHAVE_PREF, { perfil: perfilDemo, unidade }), [perfilDemo, unidade]);

  const toast = useCallback((texto: string, tipo: Toast['tipo'] = 'ok') => {
    const id = uid();
    setToasts((t) => [...t, { id, tipo, texto }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const fecharToast = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));

  /* ---------- sincronização com o servidor (modo online) ---------- */
  const versaoRef = useRef(inicial?.versao ?? 0);
  const pendentes = useRef<((d: DB) => unknown)[]>([]);
  const enviando = useRef(false);

  const enviar = useCallback(async () => {
    if (!MODO_ONLINE || enviando.current) return;
    enviando.current = true;
    setSincronia('salvando');
    try {
      while (pendentes.current.length) {
        const n = pendentes.current.length;
        let v: number;
        try {
          v = await api.salvar(dbRef.current, versaoRef.current);
        } catch {
          setSincronia('offline');
          enviando.current = false;
          setTimeout(() => void enviar(), 5000);
          return;
        }
        if (v >= 0) {
          versaoRef.current = v;
          pendentes.current.splice(0, n);
          continue;
        }
        // Conflito: alguém salvou antes. Reaplica as ações pendentes sobre a versão mais nova.
        const srv = await api.lerEstado();
        versaoRef.current = srv.versao;
        const base = normalizar(structuredClone(srv.dados as DB));
        const aplicadas: typeof pendentes.current = [];
        for (const fn of pendentes.current) {
          const tentativa = structuredClone(base);
          try {
            fn(tentativa);
            Object.assign(base, tentativa);
            aplicadas.push(fn);
          } catch (e) {
            toast(`Um colega alterou os dados ao mesmo tempo e sua última ação não pôde ser salva${e instanceof Error ? `: ${e.message}` : '.'}`, 'erro');
          }
        }
        pendentes.current = aplicadas;
        dbRef.current = base;
        setDb(base);
      }
      setSincronia('ok');
    } catch {
      setSincronia('offline');
      setTimeout(() => void enviar(), 5000);
    } finally {
      enviando.current = false;
    }
  }, [toast]);

  // Busca alterações feitas por colegas
  useEffect(() => {
    if (!MODO_ONLINE) return;
    const buscar = async () => {
      if (pendentes.current.length || enviando.current) return;
      try {
        const v = await api.versao();
        if (v > versaoRef.current && !pendentes.current.length) {
          const srv = await api.lerEstado();
          if (pendentes.current.length) return;
          versaoRef.current = srv.versao;
          const novo = normalizar(srv.dados as DB);
          dbRef.current = novo;
          setDb(novo);
        }
        setSincronia((s) => (s === 'offline' ? 'ok' : s));
      } catch {
        setSincronia('offline');
      }
    };
    const t = setInterval(buscar, 12000);
    const foco = () => document.visibilityState === 'visible' && void buscar();
    document.addEventListener('visibilitychange', foco);
    const sair = (e: BeforeUnloadEvent) => { if (pendentes.current.length) e.preventDefault(); };
    window.addEventListener('beforeunload', sair);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', foco); window.removeEventListener('beforeunload', sair); };
  }, []);

  /** Executa uma alteração atômica: ou tudo é aplicado, ou nada (com mensagem de erro em PT-BR). */
  const executar = useCallback(<T,>(fn: (d: DB) => T, msgOk?: string | ((v: T) => string)): Resultado<T> => {
    const rascunho = structuredClone(dbRef.current);
    try {
      const v = fn(rascunho);
      dbRef.current = rascunho;
      setDb(rascunho);
      if (MODO_ONLINE) {
        pendentes.current.push(fn);
        void enviar();
      }
      if (msgOk) toast(typeof msgOk === 'function' ? msgOk(v) : msgOk, 'ok');
      return ok(v);
    } catch (e) {
      const msg = e instanceof ErroNegocio ? e.message : 'Algo deu errado. Tente novamente.';
      if (!(e instanceof ErroNegocio)) console.error(e);
      toast(msg, 'erro');
      return falha(msg);
    }
  }, [toast, enviar]);

  const pode = useCallback((a: Acao) => REGRAS[a].includes(perfil), [perfil]);

  /* ---------- helpers internos ---------- */
  const evento = (d: DB, e: Omit<Evento, 'id' | 'data'>) => d.eventos.push({ id: uid(), data: agora(), ...e });
  const mov = (d: DB, m: Omit<MovPeca, 'id' | 'data'>) => d.movPecas.push({ id: uid(), data: agora(), ...m });
  const nomeUn = (d: DB, id: Id) => d.unidades.find((u) => u.id === id)?.nome ?? 'unidade';
  const pecaDe = (d: DB, id: Id) => {
    const p = d.pecas.find((x) => x.id === id);
    exigir(p, 'Peça não encontrada.');
    return p;
  };
  const motoDe = (d: DB, id: Id) => {
    const m = d.motos.find((x) => x.id === id);
    exigir(m, 'Moto não encontrada.');
    return m;
  };

  const substituir = (novo: DB, msg: string) =>
    executar((d) => {
      for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k];
      Object.assign(d, structuredClone(novo));
    }, msg);

  const acoes = {
    restaurar: () => substituir(criarSeed(), 'Dados de exemplo carregados.'),
    comecarDoZero: () => substituir(bancoVazio(), 'Sistema pronto para começar.'),

    salvarUnidade: (u: Unidade) =>
      executar((d) => {
        exigir(u.nome.trim(), 'Informe o nome da unidade.');
        exigir(
          !d.unidades.some((x) => x.id !== u.id && x.nome.trim().toLowerCase() === u.nome.trim().toLowerCase()),
          'Já existe uma unidade com esse nome.',
        );
        const i = d.unidades.findIndex((x) => x.id === u.id);
        if (i >= 0) {
          if (!u.ativa) {
            const temMotos = d.motos.some((m) => m.unidadeId === u.id && m.status !== 'vendida');
            exigir(!temMotos, 'Esta unidade ainda tem motos em estoque. Transfira-as antes de desativar.');
          }
          d.unidades[i] = u;
        } else {
          d.unidades.push(u);
          d.pecas.forEach((p) => (p.saldo[u.id] = 0));
        }
        return u.id;
      }, 'Unidade salva com sucesso.'),

    salvarMoto: (m: Moto) =>
      executar((d) => {
        exigir(m.modelo.trim(), 'Informe o modelo da moto.');
        exigir(m.serie.trim(), 'Informe o número de chassi/série.');
        exigir(m.preco > 0, 'Informe o preço de venda.');
        const serie = m.serie.trim().toUpperCase();
        exigir(!d.motos.some((x) => x.id !== m.id && x.serie.toUpperCase() === serie), `Já existe uma moto com o número de série ${serie}.`);
        const i = d.motos.findIndex((x) => x.id === m.id);
        const nova = { ...m, serie };
        if (i >= 0) d.motos[i] = nova;
        else {
          d.motos.push(nova);
          evento(d, { tipo: 'entrada', texto: `Entrada no estoque: ${nova.modelo} ${nova.cor} (${serie})`, unidadeId: nova.unidadeId, motoId: nova.id });
        }
        return nova.id;
      }, 'Moto salva com sucesso.'),

    alterarStatusMoto: (id: Id, status: StatusMoto) =>
      executar((d) => {
        const m = motoDe(d, id);
        exigir(m.status !== 'vendida', 'Esta moto já foi vendida e não pode mudar de status.');
        exigir(m.status !== 'transferencia', 'A moto está em trânsito. Confirme o recebimento ou cancele a transferência.');
        exigir(status === 'disponivel' || status === 'reservada' || status === 'manutencao' || status === 'montagem', 'Status inválido.');
        m.status = status;
        evento(d, { tipo: 'estoque', texto: `Status alterado: ${m.modelo} (${m.serie})`, unidadeId: m.unidadeId, motoId: m.id });
      }, 'Status da moto atualizado.'),

    salvarPeca: (p: Peca) =>
      executar((d) => {
        exigir(p.nome.trim(), 'Informe o nome da peça.');
        exigir(p.sku.trim(), 'Informe o código (SKU).');
        exigir(!d.pecas.some((x) => x.id !== p.id && x.sku.toUpperCase() === p.sku.trim().toUpperCase()), 'Já existe uma peça com esse código.');
        exigir(p.minimo >= 0, 'O estoque mínimo não pode ser negativo.');
        const i = d.pecas.findIndex((x) => x.id === p.id);
        const nova = { ...p, sku: p.sku.trim().toUpperCase() };
        d.unidades.forEach((u) => (nova.saldo[u.id] ??= 0));
        if (i >= 0) d.pecas[i] = { ...nova, saldo: d.pecas[i].saldo };
        else d.pecas.push(nova);
        return nova.id;
      }, 'Peça salva com sucesso.'),

    entradaPeca: (pecaId: Id, unidadeId: Id, qtd: number, motivo: string) =>
      executar((d) => {
        exigir(qtd > 0 && Number.isInteger(qtd), 'Informe uma quantidade inteira maior que zero.');
        const p = pecaDe(d, pecaId);
        p.saldo[unidadeId] = (p.saldo[unidadeId] ?? 0) + qtd;
        mov(d, { pecaId, unidadeId, tipo: 'entrada', qtd, motivo: motivo.trim() || 'Compra / reposição' });
        evento(d, { tipo: 'estoque', texto: `Entrada de ${qtd} × ${p.nome} na ${nomeUn(d, unidadeId)}`, unidadeId });
      }, 'Entrada registrada no estoque.'),

    ajustePeca: (pecaId: Id, unidadeId: Id, novoSaldo: number, motivo: string) =>
      executar((d) => {
        exigir(motivo.trim().length >= 3, 'O motivo do ajuste é obrigatório.');
        exigir(novoSaldo >= 0 && Number.isInteger(novoSaldo), 'O novo saldo deve ser um número inteiro, zero ou maior.');
        const p = pecaDe(d, pecaId);
        const dif = novoSaldo - (p.saldo[unidadeId] ?? 0);
        exigir(dif !== 0, 'O novo saldo é igual ao atual.');
        p.saldo[unidadeId] = novoSaldo;
        mov(d, { pecaId, unidadeId, tipo: 'ajuste', qtd: dif, motivo: motivo.trim() });
        evento(d, { tipo: 'estoque', texto: `Ajuste de estoque: ${p.nome} (${dif > 0 ? '+' : ''}${dif}) — ${motivo.trim()}`, unidadeId });
      }, 'Ajuste de estoque registrado.'),

    salvarCliente: (c: Cliente) =>
      executar((d) => {
        exigir(c.nome.trim().split(/\s+/).length >= 2, 'Informe o nome completo do cliente.');
        exigir(cpfValido(c.cpf), 'CPF inválido. Confira os números digitados.');
        const tel = soDigitos(c.telefone);
        exigir(tel.length >= 10, 'Informe um telefone/WhatsApp com DDD.');
        exigir(!c.email || /^\S+@\S+\.\S+$/.test(c.email), 'E-mail inválido.');
        exigir(!d.clientes.some((x) => x.id !== c.id && soDigitos(x.cpf) === soDigitos(c.cpf)), 'Já existe um cliente com esse CPF.');
        const i = d.clientes.findIndex((x) => x.id === c.id);
        if (i >= 0) d.clientes[i] = c;
        else {
          d.clientes.push(c);
          evento(d, { tipo: 'cliente', texto: `Cliente cadastrado: ${c.nome}`, unidadeId: c.unidadeId, clienteId: c.id });
        }
        return c.id;
      }, 'Cliente salvo com sucesso.'),

    registrarVenda: (v: NovaVenda) =>
      executar((d) => {
        exigir(v.unidadeId, 'Selecione a unidade da venda.');
        const cli = d.clientes.find((c) => c.id === v.clienteId);
        exigir(cli, 'Selecione o cliente.');
        exigir(v.motoIds.length + v.pecas.length > 0, 'Adicione ao menos uma moto ou peça à venda.');
        const itens: DB['vendas'][number]['itens'] = [];
        for (const mid of v.motoIds) {
          const m = motoDe(d, mid);
          exigir(m.status !== 'vendida', `A moto ${m.serie} já foi vendida.`);
          exigir(m.status !== 'transferencia', `A moto ${m.serie} está em trânsito e não pode ser vendida.`);
          exigir(m.status !== 'manutencao', `A moto ${m.serie} está em manutenção.`);
          exigir(m.status !== 'montagem', `A moto ${m.serie} ainda não foi montada. Registre a montagem na oficina antes de vender.`);
          exigir(m.unidadeId === v.unidadeId, `A moto ${m.serie} não está nesta unidade.`);
          itens.push({ tipo: 'moto', refId: m.id, descricao: `${m.modelo} ${m.cor} — ${m.serie}`, qtd: 1, valorUnit: m.preco });
        }
        for (const it of v.pecas) {
          const p = pecaDe(d, it.pecaId);
          exigir(it.qtd > 0, `Quantidade inválida para ${p.nome}.`);
          const saldo = p.saldo[v.unidadeId] ?? 0;
          exigir(saldo >= it.qtd, `Saldo insuficiente de ${p.nome}: disponível ${saldo}, pedido ${it.qtd}.`);
          itens.push({ tipo: 'peca', refId: p.id, descricao: p.nome, qtd: it.qtd, valorUnit: p.preco });
        }
        const bruto = itens.reduce((s, i) => s + i.qtd * i.valorUnit, 0);
        exigir(v.desconto >= 0 && v.desconto <= bruto, 'O desconto não pode ser maior que o valor da venda.');
        d.seq.venda++;
        const venda = {
          id: uid(), numero: d.seq.venda, data: hoje(), unidadeId: v.unidadeId, clienteId: cli.id, itens,
          pagamento: v.pagamento, desconto: v.desconto, total: bruto - v.desconto, obs: v.obs.trim(),
        };
        d.vendas.push(venda);
        // Automações
        for (const mid of v.motoIds) {
          const m = motoDe(d, mid);
          m.status = 'vendida';
          m.clienteId = cli.id;
          m.vendaId = venda.id;
          m.dataVenda = venda.data;
          d.revisoes.push({
            id: uid(), motoId: m.id, clienteId: cli.id, unidadeId: v.unidadeId, ciclo: 1,
            prevista: somaDias(venda.data, 90), status: 'pendente',
          });
        }
        for (const it of v.pecas) {
          const p = pecaDe(d, it.pecaId);
          p.saldo[v.unidadeId] -= it.qtd;
          mov(d, { pecaId: p.id, unidadeId: v.unidadeId, tipo: 'venda', qtd: -it.qtd, motivo: `Venda nº ${venda.numero}` });
        }
        const resumo = itens.length === 1 ? itens[0].descricao.split(' — ')[0] : `${itens.length} itens`;
        evento(d, {
          tipo: 'venda', texto: `Venda nº ${venda.numero}: ${resumo} para ${cli.nome}`, unidadeId: v.unidadeId,
          clienteId: cli.id, motoId: v.motoIds[0],
        });
        return venda;
      }, (v) => `Venda nº ${v.numero} registrada!${v.itens.some((i) => i.tipo === 'moto') ? ' 1ª revisão agendada para daqui a 90 dias.' : ''}`),

    criarTransferencia: (t: NovaTransferencia) =>
      executar((d) => {
        exigir(t.origemId && t.destinoId, 'Selecione a unidade de origem e de destino.');
        exigir(t.origemId !== t.destinoId, 'A unidade de destino deve ser diferente da origem.');
        const destinoAtivo = d.unidades.find((u) => u.id === t.destinoId)?.ativa;
        exigir(destinoAtivo, 'A unidade de destino está inativa.');
        let texto = '';
        let motoId: Id | undefined;
        if (t.tipo === 'moto') {
          const m = motoDe(d, t.motoId ?? '');
          exigir(m.unidadeId === t.origemId, 'Essa moto não está na unidade de origem.');
          exigir(m.status === 'disponivel' || m.status === 'reservada', 'Só é possível transferir motos disponíveis ou reservadas.');
          m.status = 'transferencia';
          motoId = m.id;
          texto = `${m.modelo} ${m.cor} (${m.serie})`;
        } else {
          const p = pecaDe(d, t.pecaId ?? '');
          const q = t.qtd ?? 0;
          exigir(q > 0 && Number.isInteger(q), 'Informe uma quantidade inteira maior que zero.');
          const s = p.saldo[t.origemId] ?? 0;
          exigir(s >= q, `Saldo insuficiente na origem: disponível ${s}.`);
          p.saldo[t.origemId] = s - q;
          mov(d, { pecaId: p.id, unidadeId: t.origemId, tipo: 'transf_saida', qtd: -q, motivo: `Transferência para ${nomeUn(d, t.destinoId)}` });
          texto = `${q} × ${p.nome}`;
        }
        const agoraIso = agora();
        d.transferencias.push({
          id: uid(), tipo: t.tipo, motoId: t.motoId, pecaId: t.pecaId, qtd: t.qtd, origemId: t.origemId,
          destinoId: t.destinoId, status: 'transito', criadaEm: agoraIso, atualizadaEm: agoraIso, obs: t.obs.trim(),
        });
        evento(d, {
          tipo: 'transferencia', texto: `Transferência: ${texto} de ${nomeUn(d, t.origemId)} para ${nomeUn(d, t.destinoId)} (em trânsito)`,
          unidadeId: t.origemId, motoId,
        });
      }, 'Transferência criada. Status: Em Trânsito.'),

    receberTransferencia: (id: Id) =>
      executar((d) => {
        const t = d.transferencias.find((x) => x.id === id);
        exigir(t && t.status === 'transito', 'Esta transferência não está mais em trânsito.');
        let texto = '';
        if (t.tipo === 'moto') {
          const m = motoDe(d, t.motoId!);
          m.unidadeId = t.destinoId;
          m.status = 'disponivel';
          texto = `${m.modelo} ${m.cor} (${m.serie})`;
        } else {
          const p = pecaDe(d, t.pecaId!);
          p.saldo[t.destinoId] = (p.saldo[t.destinoId] ?? 0) + (t.qtd ?? 0);
          mov(d, { pecaId: p.id, unidadeId: t.destinoId, tipo: 'transf_entrada', qtd: t.qtd ?? 0, motivo: `Recebido de ${nomeUn(d, t.origemId)}` });
          texto = `${t.qtd} × ${p.nome}`;
        }
        t.status = 'recebido';
        t.atualizadaEm = agora();
        evento(d, { tipo: 'transferencia', texto: `Recebido na ${nomeUn(d, t.destinoId)}: ${texto}`, unidadeId: t.destinoId, motoId: t.motoId });
      }, 'Recebimento confirmado. Estoques atualizados.'),

    cancelarTransferencia: (id: Id) =>
      executar((d) => {
        const t = d.transferencias.find((x) => x.id === id);
        exigir(t && t.status === 'transito', 'Esta transferência não está mais em trânsito.');
        if (t.tipo === 'moto') {
          const m = motoDe(d, t.motoId!);
          m.status = 'disponivel';
        } else {
          const p = pecaDe(d, t.pecaId!);
          p.saldo[t.origemId] = (p.saldo[t.origemId] ?? 0) + (t.qtd ?? 0);
          mov(d, { pecaId: p.id, unidadeId: t.origemId, tipo: 'transf_estorno', qtd: t.qtd ?? 0, motivo: 'Transferência cancelada' });
        }
        t.status = 'cancelado';
        t.atualizadaEm = agora();
        evento(d, { tipo: 'transferencia', texto: 'Transferência cancelada; item devolvido à origem', unidadeId: t.origemId, motoId: t.motoId });
      }, 'Transferência cancelada. Item voltou para a origem.'),

    registrarContato: (revisaoId: Id) =>
      executar((d) => {
        const r = d.revisoes.find((x) => x.id === revisaoId);
        exigir(r, 'Revisão não encontrada.');
        r.ultimoContato = hoje();
      }),

    reagendarRevisao: (revisaoId: Id, data: string) =>
      executar((d) => {
        const r = d.revisoes.find((x) => x.id === revisaoId);
        exigir(r && r.status === 'pendente', 'Revisão não encontrada.');
        exigir(/^\d{4}-\d{2}-\d{2}$/.test(data), 'Informe uma data válida.');
        r.prevista = data;
      }, 'Data da revisão atualizada.'),

    abrirOS: (o: NovaOS) =>
      executar((d) => {
        const montagem = o.tipo === 'Montagem';
        if (montagem) {
          const mo = motoDe(d, o.motoId);
          exigir(mo.status !== 'vendida', 'Esta moto já foi vendida. Use outro tipo de serviço.');
          const aberta = d.os.find((x) => x.motoId === mo.id && x.tipo === 'Montagem' && !['Concluída', 'Cancelada'].includes(x.status));
          exigir(!aberta, `Já existe a OS nº ${aberta?.numero} de montagem para esta moto.`);
        } else {
          exigir(o.clienteId, 'Selecione o cliente.');
          exigir(o.motoId, 'Selecione a moto do cliente.');
        }
        if (o.revisaoId) {
          const ja = d.os.find((x) => x.revisaoId === o.revisaoId && x.status !== 'Cancelada');
          exigir(!ja, `Já existe a OS nº ${ja?.numero} para esta revisão.`);
        }
        d.seq.os++;
        const nova: OrdemServico = {
          id: uid(), numero: d.seq.os, tipo: o.tipo, status: 'Aberta', unidadeId: o.unidadeId, clienteId: o.clienteId,
          motoId: o.motoId, revisaoId: montagem ? undefined : o.revisaoId, abertura: hoje(), problema: o.problema.trim(),
          checklist: (checklistDe(o.tipo) ?? CHECKLIST).map(() => false), obs: '', pecas: [], maoDeObra: o.tipo === 'Revisão Trimestral' ? 80 : 0,
          mecanicos: o.mecanicos ?? [],
        };
        if (montagem) nova.clienteId = '';
        d.os.push(nova);
        const cli = d.clientes.find((c) => c.id === o.clienteId);
        const mo = d.motos.find((x) => x.id === o.motoId);
        evento(d, { tipo: 'os', texto: `OS nº ${nova.numero} aberta — ${o.tipo} ${montagem ? `de ${mo?.modelo ?? ''} ${mo?.cor ?? ''}` : `de ${cli?.nome ?? ''}`}`, unidadeId: o.unidadeId, motoId: o.motoId, clienteId: montagem ? undefined : o.clienteId });
        return nova;
      }, (o) => `OS nº ${o.numero} aberta.`),

    salvarOS: (o: OrdemServico, silencioso = false) =>
      executar((d) => {
        const i = d.os.findIndex((x) => x.id === o.id);
        exigir(i >= 0, 'OS não encontrada.');
        exigir(d.os[i].status !== 'Concluída' && d.os[i].status !== 'Cancelada', 'Esta OS já foi encerrada e não pode ser alterada.');
        exigir(o.status !== 'Concluída', 'Use o botão "Concluir OS" para finalizar.');
        exigir(o.maoDeObra >= 0, 'A mão de obra não pode ser negativa.');
        d.os[i] = o;
      }, silencioso ? undefined : 'OS salva.'),

    concluirOS: (o: OrdemServico) =>
      executar((d) => {
        const i = d.os.findIndex((x) => x.id === o.id);
        exigir(i >= 0, 'OS não encontrada.');
        exigir(d.os[i].status !== 'Concluída', 'Esta OS já foi concluída.');
        exigir(d.os[i].status !== 'Cancelada', 'Esta OS foi cancelada.');
        if (checklistDe(o.tipo)) {
          exigir(o.checklist.every(Boolean), `Marque todos os itens do checklist ${o.tipo === 'Montagem' ? 'da montagem' : 'da revisão'} antes de concluir.`);
        }
        const mecs = o.mecanicos ?? [];
        if (d.mecanicos.some((m) => m.ativo)) {
          exigir(mecs.length > 0, 'Informe quem fez o serviço (mecânico responsável) antes de concluir.');
        }
        if (mecs.length) {
          const soma = mecs.reduce((s, x) => s + x.parte, 0);
          exigir(Math.abs(soma - 100) < 0.05, `A divisão entre os mecânicos precisa somar 100% (está em ${soma.toFixed(0)}%).`);
        }
        // agrupa quantidades por peça e valida saldo
        const porPeca = new Map<Id, number>();
        for (const it of o.pecas) {
          exigir(it.qtd > 0, 'Há peça com quantidade inválida na OS.');
          porPeca.set(it.pecaId, (porPeca.get(it.pecaId) ?? 0) + it.qtd);
        }
        for (const [pid, q] of porPeca) {
          const p = pecaDe(d, pid);
          const s = p.saldo[o.unidadeId] ?? 0;
          exigir(s >= q, `Saldo insuficiente de ${p.nome} nesta unidade: disponível ${s}, necessário ${q}.`);
        }
        d.seq.os = Math.max(d.seq.os, o.numero);
        for (const [pid, q] of porPeca) {
          const p = pecaDe(d, pid);
          p.saldo[o.unidadeId] -= q;
          mov(d, { pecaId: pid, unidadeId: o.unidadeId, tipo: 'os', qtd: -q, motivo: `OS nº ${o.numero}` });
        }
        const fim: OrdemServico = { ...o, status: 'Concluída', conclusao: hoje() };
        fim.comissoes = calcularComissoes(d, fim);
        d.os[i] = fim;
        if (o.tipo === 'Montagem') {
          const mo = d.motos.find((x) => x.id === o.motoId);
          if (mo && mo.status === 'montagem') mo.status = 'disponivel';
        }
        let proxima: string | undefined;
        if (o.tipo === 'Revisão Trimestral') {
          let r = o.revisaoId ? d.revisoes.find((x) => x.id === o.revisaoId) : undefined;
          if (!r) {
            r = d.revisoes.filter((x) => x.motoId === o.motoId && x.status === 'pendente').sort((a, b) => a.prevista.localeCompare(b.prevista))[0];
          }
          const ciclo = r ? r.ciclo : d.revisoes.filter((x) => x.motoId === o.motoId).length + 1;
          if (r) {
            r.status = 'concluida';
            r.concluidaEm = hoje();
            r.osId = o.id;
            fim.revisaoId = r.id;
          }
          proxima = somaDias(hoje(), 90);
          d.revisoes.push({
            id: uid(), motoId: o.motoId, clienteId: o.clienteId, unidadeId: o.unidadeId, ciclo: ciclo + 1, prevista: proxima, status: 'pendente',
          });
          evento(d, { tipo: 'revisao', texto: `${ordinal(ciclo + 1)} agendada automaticamente`, unidadeId: o.unidadeId, motoId: o.motoId, clienteId: o.clienteId });
        }
        const cli = d.clientes.find((c) => c.id === o.clienteId);
        const mo = d.motos.find((x) => x.id === o.motoId);
        evento(d, { tipo: 'os', texto: `OS nº ${o.numero} concluída — ${o.tipo} ${cli ? `de ${cli.nome}` : `de ${mo?.modelo ?? ''} ${mo?.cor ?? ''}`}`, unidadeId: o.unidadeId, motoId: o.motoId, clienteId: o.clienteId || undefined });
        return proxima;
      }, (p) => (p ? `OS concluída! Peças baixadas e próxima revisão agendada.` : 'OS concluída e comissão registrada.')),

    salvarMecanico: (m: Mecanico) =>
      executar((d) => {
        exigir(m.nome.trim().length >= 3, 'Informe o nome do mecânico.');
        exigir(!d.mecanicos.some((x) => x.id !== m.id && x.nome.trim().toLowerCase() === m.nome.trim().toLowerCase()), 'Já existe um mecânico com esse nome.');
        if (m.regraPropria) for (const r of Object.values(m.regraPropria)) exigir(r.valor >= 0 && (r.modo === 'fixo' || r.valor <= 100), 'Confira os valores da regra de comissão.');
        const i = d.mecanicos.findIndex((x) => x.id === m.id);
        const novo = { ...m, nome: m.nome.trim() };
        if (i >= 0) d.mecanicos[i] = novo;
        else d.mecanicos.push(novo);
      }, 'Mecânico salvo.'),

    salvarConfigComissao: (c: ConfigComissao) =>
      executar((d) => {
        for (const r of Object.values(c.regra)) exigir(r.valor >= 0 && (r.modo === 'fixo' || r.valor <= 100), 'Confira os valores: porcentagem entre 0 e 100.');
        d.comissao = c;
      }, 'Regras de comissão salvas. Valem para os serviços concluídos a partir de agora.'),

    cancelarOS: (id: Id) =>
      executar((d) => {
        const o = d.os.find((x) => x.id === id);
        exigir(o && o.status !== 'Concluída', 'Uma OS concluída não pode ser cancelada.');
        o.status = 'Cancelada';
        evento(d, { tipo: 'os', texto: `OS nº ${o.numero} cancelada`, unidadeId: o.unidadeId, motoId: o.motoId, clienteId: o.clienteId });
      }, 'OS cancelada.'),
  };

  return { db, perfil, setPerfil, unidade, setUnidade, toasts, toast, fecharToast, pode, acoes, sincronia, usuario: inicial?.usuario };
}

type Store = ReturnType<typeof useStoreInterno>;
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children, inicial }: { children: ReactNode; inicial?: Inicial }) {
  const s = useStoreInterno(inicial);
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fora do provider');
  return s;
}

/** Atalhos de consulta derivados do banco. */
export function useConsultas() {
  const { db, unidade } = useStore();
  return useMemo(() => {
    const noFiltro = (uId?: Id) => unidade === 'todas' || uId === unidade;
    const un = (id?: Id) => db.unidades.find((u) => u.id === id);
    const cli = (id?: Id) => db.clientes.find((c) => c.id === id);
    const moto = (id?: Id) => db.motos.find((m) => m.id === id);
    const peca = (id?: Id) => db.pecas.find((p) => p.id === id);
    const saldoFiltro = (p: Peca) =>
      unidade === 'todas' ? Object.values(p.saldo).reduce((a, b) => a + b, 0) : p.saldo[unidade] ?? 0;
    const minimoFiltro = (p: Peca) => (unidade === 'todas' ? p.minimo * db.unidades.filter((u) => u.ativa).length : p.minimo);
    /** Peças abaixo do mínimo em alguma unidade (respeitando o filtro). */
    const alertasPeca = () => {
      const out: { peca: Peca; unidadeId: Id; saldo: number }[] = [];
      for (const p of db.pecas) {
        for (const u of db.unidades) {
          if (!u.ativa || !noFiltro(u.id)) continue;
          const s = p.saldo[u.id] ?? 0;
          if (s < p.minimo) out.push({ peca: p, unidadeId: u.id, saldo: s });
        }
      }
      return out.sort((a, b) => a.saldo - b.saldo);
    };
    return { noFiltro, un, cli, moto, peca, saldoFiltro, minimoFiltro, alertasPeca };
  }, [db, unidade]);
}
