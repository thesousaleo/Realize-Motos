import type { DB, Moto, Peca, Cliente, Venda, Revisao, OrdemServico, Evento, MovPeca, Transferencia } from './types';
import { CHECKLIST } from './types';
import { hoje, somaDias } from './utils';
import { calcularComissoes, configPadrao, partesIguais } from './comissao';

const CHECKLIST_LEN = CHECKLIST.length;

/** Dados de demonstração, todos relativos à data de hoje para que os alertas façam sentido. */
export function criarSeed(): DB {
  const H = hoje();
  const d = (n: number) => somaDias(H, n);
  const dt = (n: number, hora = '10:00') => `${d(n)}T${hora}:00`;

  const unidades = [
    { id: 'u1', nome: 'Unidade Centro', local: 'Centro', telefone: '(98) 3221-4500', responsavel: 'Marcos Andrade', ativa: true },
    { id: 'u2', nome: 'Unidade Zona Sul', local: 'Zona Sul', telefone: '(98) 3245-7810', responsavel: 'Patrícia Lima', ativa: true },
    { id: 'u3', nome: 'Unidade Norte', local: 'Zona Norte', telefone: '(98) 3302-1190', responsavel: 'Rafael Souza', ativa: true },
  ];

  const m = (id: string, modelo: string, marca: string, cor: string, w: number, bat: string, km: number, serie: string,
    custo: number, preco: number, u: string, entrada: number, status: Moto['status'], obs = ''): Moto => ({
    id, modelo, marca, cor, potenciaW: w, bateria: bat, autonomiaKm: km, serie, custo, preco, unidadeId: u,
    entrada: d(entrada), status, obs,
  });

  const motos: Moto[] = [
    // Estoque atual (diferentes status)
    m('m1', 'Urban 1000', 'Realize City', 'Preta', 1000, 'Lítio 60V 20Ah', 50, 'RZ-UR1000-24A001', 6200, 8990, 'u1', -40, 'disponivel'),
    m('m2', 'Urban 1000', 'Realize City', 'Vermelha', 1000, 'Lítio 60V 20Ah', 50, 'RZ-UR1000-24A002', 6200, 8990, 'u1', -40, 'disponivel'),
    m('m3', 'Sprint 2000', 'Realize Sport', 'Branca', 2000, 'Lítio 72V 30Ah', 70, 'RZ-SP2000-24B014', 8900, 12490, 'u1', -25, 'reservada', 'Reservada para cliente que volta na sexta com o sinal.'),
    m('m4', 'Scooter Lite 800', 'Realize City', 'Azul', 800, 'Chumbo 48V 20Ah', 35, 'RZ-SL800-24C031', 4100, 6290, 'u2', -60, 'disponivel'),
    m('m5', 'Scooter Lite 800', 'Realize City', 'Cinza', 800, 'Chumbo 48V 20Ah', 35, 'RZ-SL800-24C032', 4100, 6290, 'u2', -60, 'disponivel'),
    m('m6', 'Cargo 1500', 'Realize Work', 'Preta', 1500, 'Lítio 60V 32Ah', 65, 'RZ-CG1500-24D007', 7800, 10990, 'u2', -15, 'manutencao', 'Ajuste no freio traseiro antes da entrega.'),
    m('m7', 'Sprint 2000', 'Realize Sport', 'Vermelha', 2000, 'Lítio 72V 30Ah', 70, 'RZ-SP2000-24B015', 8900, 12490, 'u1', -10, 'transferencia'),
    m('m8', 'Urban 1000', 'Realize City', 'Branca', 1000, 'Lítio 60V 20Ah', 50, 'RZ-UR1000-24A003', 6200, 8990, 'u3', -20, 'disponivel'),
    m('m9', 'Retrô 1200', 'Realize Classic', 'Verde Oliva', 1200, 'Lítio 60V 24Ah', 55, 'RZ-RT1200-24E004', 7100, 9890, 'u3', -5, 'disponivel'),
    m('m10', 'Mini Kids 350', 'Realize Fun', 'Rosa', 350, 'Chumbo 36V 12Ah', 20, 'RZ-MK350-24F010', 1900, 2990, 'u3', -30, 'disponivel'),
    // Motos já vendidas a clientes
    m('m11', 'Urban 1000', 'Realize City', 'Preta', 1000, 'Lítio 60V 20Ah', 50, 'RZ-UR1000-23K090', 6200, 8990, 'u1', -190, 'vendida'),
    m('m12', 'Scooter Lite 800', 'Realize City', 'Vermelha', 800, 'Chumbo 48V 20Ah', 35, 'RZ-SL800-23K120', 4100, 6290, 'u2', -120, 'vendida'),
    m('m13', 'Sprint 2000', 'Realize Sport', 'Preta', 2000, 'Lítio 72V 30Ah', 70, 'RZ-SP2000-24A050', 8900, 12490, 'u1', -110, 'vendida'),
    m('m14', 'Cargo 1500', 'Realize Work', 'Branca', 1500, 'Lítio 60V 32Ah', 65, 'RZ-CG1500-24B021', 7800, 10990, 'u3', -100, 'vendida'),
    m('m15', 'Retrô 1200', 'Realize Classic', 'Creme', 1200, 'Lítio 60V 24Ah', 55, 'RZ-RT1200-24C011', 7100, 9890, 'u2', -50, 'vendida'),
    m('m16', 'Urban 1000', 'Realize City', 'Vermelha', 1000, 'Lítio 60V 20Ah', 50, 'RZ-UR1000-24D077', 6200, 8990, 'u1', -12, 'vendida'),
    // Chegaram na caixa e aguardam montagem
    m('m17', 'Sprint 2000', 'Realize Sport', 'Azul', 2000, 'Lítio 72V 30Ah', 70, 'RZ-SP2000-24B020', 8900, 12490, 'u1', -1, 'montagem', 'Chegou na caixa.'),
    m('m18', 'Scooter Lite 800', 'Realize City', 'Branca', 800, 'Chumbo 48V 20Ah', 35, 'RZ-SL800-24C040', 4100, 6290, 'u2', -1, 'montagem', 'Chegou na caixa.'),
  ];

  const p = (id: string, nome: string, sku: string, categoria: Peca['categoria'], custo: number, preco: number, minimo: number,
    s1: number, s2: number, s3: number): Peca => ({ id, nome, sku, categoria, custo, preco, minimo, saldo: { u1: s1, u2: s2, u3: s3 } });

  const pecas: Peca[] = [
    p('p1', 'Bateria Lítio 60V 20Ah', 'BAT-L6020', 'Bateria', 1350, 1990, 2, 3, 1, 0),
    p('p2', 'Carregador 60V 3A', 'CAR-603', 'Carregador', 180, 320, 3, 5, 4, 2),
    p('p3', 'Controladora 1000W 60V', 'CTR-1060', 'Controladora', 290, 520, 2, 2, 1, 3),
    p('p4', 'Pastilha de freio dianteira', 'FRE-PD01', 'Freios', 22, 55, 10, 24, 6, 14),
    p('p5', 'Cabo de freio traseiro', 'FRE-CB02', 'Freios', 9, 25, 8, 12, 10, 9),
    p('p6', 'Pneu 3.00-10 sem câmara', 'PNE-3010', 'Pneus e Rodas', 85, 160, 6, 8, 3, 7),
    p('p7', 'Câmara de ar 2.75-10', 'PNE-CA275', 'Pneus e Rodas', 18, 40, 8, 0, 9, 11),
    p('p8', 'Farol LED dianteiro', 'ELE-FL01', 'Elétrica e Iluminação', 65, 140, 3, 4, 5, 3),
    p('p9', 'Acelerador (manopla) 60V', 'ELE-AC60', 'Elétrica e Iluminação', 35, 85, 4, 2, 6, 5),
    p('p10', 'Retrovisor par universal', 'CAR-RV01', 'Carenagem', 28, 70, 4, 6, 7, 4),
    p('p11', 'Capacete aberto Realize', 'ACE-CAP1', 'Acessórios', 95, 189, 5, 9, 6, 8),
    p('p12', 'Cadeado antifurto de disco', 'ACE-CAD1', 'Acessórios', 32, 79, 5, 10, 4, 7),
  ];

  const c = (id: string, nome: string, cpf: string, tel: string, email: string, end: string, u: string, criado: number, obs = ''): Cliente => ({
    id, nome, cpf, telefone: tel, email, endereco: end, unidadeId: u, obs, criadoEm: d(criado),
  });

  const clientes: Cliente[] = [
    c('c1', 'Ana Beatriz Carvalho', '529.982.247-25', '(98) 98811-2345', 'ana.carvalho@email.com', 'Rua do Sol, 120 - Centro', 'u1', -170, 'Prefere contato pela manhã.'),
    c('c2', 'José Ribamar Costa', '111.444.777-35', '(98) 99123-4567', '', 'Av. dos Holandeses, 800 - Calhau', 'u2', -100),
    c('c3', 'Fernanda Oliveira Santos', '390.533.447-05', '(98) 98456-7012', 'fernanda.os@email.com', 'Rua das Palmeiras, 45 - Cohama', 'u1', -95),
    c('c4', 'Carlos Henrique Mendes', '714.602.380-01', '(98) 99877-6655', '', 'Rua Grande, 1500 - Centro', 'u3', -80, 'Usa a moto para entregas.'),
    c('c5', 'Luciana Pereira Rocha', '863.074.380-29', '(98) 98123-9988', 'luciana.rocha@email.com', 'Rua 7, Qd 12 - Cohab', 'u2', -30),
    c('c6', 'Thiago Martins Araújo', '048.521.130-43', '(98) 98765-4321', 'thiago.araujo@email.com', 'Av. Daniel de La Touche, 300 - Cohama', 'u1', -3),
  ];

  // Vendas: [venda, moto, cliente, diasAtras, itens extra]
  const vendas: Venda[] = [];
  const revisoes: Revisao[] = [];
  const os: OrdemServico[] = [];
  const eventos: Evento[] = [];
  const movPecas: MovPeca[] = [];
  let nVenda = 1000;
  let nOS = 500;

  const vender = (motoId: string, clienteId: string, dias: number, pagamento: Venda['pagamento'], extras: { pecaId: string; qtd: number }[] = [], desconto = 0) => {
    const moto = motos.find((x) => x.id === motoId)!;
    const cli = clientes.find((x) => x.id === clienteId)!;
    const itens: Venda['itens'] = [{ tipo: 'moto', refId: moto.id, descricao: `${moto.modelo} ${moto.cor} — ${moto.serie}`, qtd: 1, valorUnit: moto.preco }];
    for (const e of extras) {
      const pc = pecas.find((x) => x.id === e.pecaId)!;
      itens.push({ tipo: 'peca', refId: pc.id, descricao: pc.nome, qtd: e.qtd, valorUnit: pc.preco });
      movPecas.push({ id: `mv-v${nVenda}-${pc.id}`, pecaId: pc.id, unidadeId: moto.unidadeId, tipo: 'venda', qtd: -e.qtd, motivo: `Venda nº ${nVenda + 1}`, data: dt(dias, '15:00') });
    }
    const bruto = itens.reduce((s, i) => s + i.qtd * i.valorUnit, 0);
    nVenda++;
    const v: Venda = { id: `v${nVenda}`, numero: nVenda, data: d(dias), unidadeId: moto.unidadeId, clienteId, itens, pagamento, desconto, total: bruto - desconto, obs: '' };
    vendas.push(v);
    moto.status = 'vendida';
    moto.clienteId = clienteId;
    moto.vendaId = v.id;
    moto.dataVenda = d(dias);
    eventos.push({ id: `e-${v.id}`, data: dt(dias, '15:00'), tipo: 'venda', texto: `Venda nº ${v.numero}: ${moto.modelo} para ${cli.nome}`, unidadeId: moto.unidadeId, motoId: moto.id, clienteId });
    return v;
  };

  vender('m11', 'c1', -170, 'Financiamento/Parcelado', [{ pecaId: 'p11', qtd: 1 }]);
  vender('m12', 'c2', -100, 'Pix', [{ pecaId: 'p12', qtd: 1 }], 200);
  vender('m13', 'c3', -95, 'Cartão de Crédito', [{ pecaId: 'p11', qtd: 2 }]);
  vender('m14', 'c4', -80, 'Dinheiro', [], 500);
  vender('m15', 'c5', -30, 'Pix', [{ pecaId: 'p12', qtd: 1 }, { pecaId: 'p11', qtd: 1 }]);
  vender('m16', 'c6', -3, 'Cartão de Débito', [{ pecaId: 'p11', qtd: 1 }]);

  // Revisões
  const rev = (id: string, motoId: string, ciclo: number, prevista: number, status: Revisao['status'] = 'pendente', extra: Partial<Revisao> = {}) => {
    const moto = motos.find((x) => x.id === motoId)!;
    revisoes.push({ id, motoId, clienteId: moto.clienteId!, unidadeId: moto.unidadeId, ciclo, prevista: d(prevista), status, ...extra });
  };
  // c1: 1ª concluída, 2ª vencendo
  rev('r1', 'm11', 1, -80, 'concluida', { concluidaEm: d(-78), osId: 'os1' });
  rev('r2', 'm11', 2, 10);
  rev('r3', 'm12', 1, -10); // atrasada
  rev('r4', 'm13', 1, -5); // atrasada
  rev('r5', 'm14', 1, 10); // vencendo
  rev('r6', 'm15', 1, 60); // em dia
  rev('r7', 'm16', 1, 87); // em dia

  // OS concluída da 1ª revisão de c1 (com troca de pastilha)
  nOS++;
  os.push({
    id: 'os1', numero: nOS, tipo: 'Revisão Trimestral', status: 'Concluída', unidadeId: 'u1', clienteId: 'c1', motoId: 'm11', revisaoId: 'r1',
    abertura: d(-78), conclusao: d(-78), problema: '1ª revisão trimestral', checklist: Array(CHECKLIST_LEN).fill(true),
    obs: 'Pastilha dianteira gasta, substituída. Bateria com boa saúde (96%).', pecas: [{ pecaId: 'p4', qtd: 1, valorUnit: 55 }], maoDeObra: 80,
  });
  movPecas.push({ id: 'mv-os1', pecaId: 'p4', unidadeId: 'u1', tipo: 'os', qtd: -1, motivo: `OS nº ${nOS}`, data: dt(-78, '16:00') });
  eventos.push({ id: 'e-os1', data: dt(-78, '16:00'), tipo: 'os', texto: `OS nº ${nOS} concluída — 1ª Revisão de Ana Beatriz Carvalho`, unidadeId: 'u1', motoId: 'm11', clienteId: 'c1' });

  // OS em andamento (corretiva) para c4
  nOS++;
  os.push({
    id: 'os2', numero: nOS, tipo: 'Manutenção Corretiva', status: 'Aguardando Peça', unidadeId: 'u3', clienteId: 'c4', motoId: 'm14',
    abertura: d(-2), problema: 'Acelerador falhando em subidas e farol piscando.', checklist: Array(CHECKLIST_LEN).fill(false),
    obs: 'Aguardando chegada de acelerador da Unidade Zona Sul.', pecas: [{ pecaId: 'p9', qtd: 1, valorUnit: 85 }], maoDeObra: 60,
  });
  eventos.push({ id: 'e-os2', data: dt(-2, '09:30'), tipo: 'os', texto: `OS nº ${nOS} aberta — Manutenção Corretiva de Carlos Henrique Mendes`, unidadeId: 'u3', motoId: 'm14', clienteId: 'c4' });

  // Venda avulsa de peças neste mês
  nVenda++;
  vendas.push({
    id: `v${nVenda}`, numero: nVenda, data: d(-1), unidadeId: 'u2', clienteId: 'c2',
    itens: [{ tipo: 'peca', refId: 'p2', descricao: 'Carregador 60V 3A', qtd: 1, valorUnit: 320 }], pagamento: 'Pix', desconto: 0, total: 320, obs: 'Carregador reserva',
  });
  movPecas.push({ id: 'mv-va', pecaId: 'p2', unidadeId: 'u2', tipo: 'venda', qtd: -1, motivo: `Venda nº ${nVenda}`, data: dt(-1, '11:20') });
  eventos.push({ id: 'e-va', data: dt(-1, '11:20'), tipo: 'venda', texto: `Venda nº ${nVenda}: Carregador 60V 3A para José Ribamar Costa`, unidadeId: 'u2', clienteId: 'c2' });

  // Equipe da oficina e montagens já feitas
  const mecanicos = [
    { id: 'k1', nome: 'Diego Ferreira', unidadeId: 'u1', ativo: true },
    { id: 'k2', nome: 'Wesley Santos', unidadeId: 'u2', ativo: true },
    { id: 'k3', nome: 'Paulo Henrique', unidadeId: 'u3', ativo: true },
  ];
  const comissao = configPadrao();
  const dbParcial = { mecanicos, comissao } as unknown as DB;
  os[0].mecanicos = [{ id: 'k1', parte: 100 }];
  os[0].comissoes = calcularComissoes(dbParcial, os[0]);
  os[1].mecanicos = [{ id: 'k3', parte: 100 }];
  const montar = (motoId: string, dias: number, ks: string[], obs: string) => {
    const mo = motos.find((x) => x.id === motoId)!;
    nOS++;
    const o: OrdemServico = {
      id: `os${nOS}`, numero: nOS, tipo: 'Montagem', status: 'Concluída', unidadeId: mo.unidadeId, clienteId: '', motoId,
      abertura: d(dias), conclusao: d(dias), problema: 'Montagem de moto nova (estoque)', checklist: Array(CHECKLIST_LEN).fill(true),
      obs, pecas: [], maoDeObra: 0, mecanicos: partesIguais(ks),
    };
    o.comissoes = calcularComissoes(dbParcial, o);
    os.push(o);
    eventos.push({ id: `e-${o.id}`, data: dt(dias, '17:00'), tipo: 'os', texto: `OS nº ${o.numero} concluída — Montagem de ${mo.modelo} ${mo.cor}`, unidadeId: mo.unidadeId, motoId });
  };
  montar('m16', -14, ['k1'], 'Montada e testada.');
  montar('m10', -29, ['k3'], 'Montada. Ajustado limitador de velocidade infantil.');
  montar('m8', -19, ['k3'], 'Montada e testada.');
  montar('m9', -4, ['k3'], 'Montada; retrovisor reapertado.');
  montar('m7', -9, ['k1'], 'Montada e testada.');
  montar('m3', -24, ['k1', 'k2'], 'Montagem em dupla para treinamento do Wesley.');
  montar('m15', -49, ['k2'], 'Montada e testada.');

  // Transferências em trânsito
  const transferencias: Transferencia[] = [
    { id: 't1', tipo: 'moto', motoId: 'm7', origemId: 'u1', destinoId: 'u2', status: 'transito', criadaEm: dt(-1, '08:40'), atualizadaEm: dt(-1, '08:40'), obs: 'Cliente da Zona Sul pediu a Sprint vermelha.' },
    { id: 't2', tipo: 'peca', pecaId: 'p9', qtd: 2, origemId: 'u2', destinoId: 'u3', status: 'transito', criadaEm: dt(0, '08:10'), atualizadaEm: dt(0, '08:10'), obs: 'Para a OS do Carlos.' },
  ];
  movPecas.push({ id: 'mv-t2', pecaId: 'p9', unidadeId: 'u2', tipo: 'transf_saida', qtd: -2, motivo: 'Transferência para Unidade Norte', data: dt(0, '08:10') });
  eventos.push({ id: 'e-t1', data: dt(-1, '08:40'), tipo: 'transferencia', texto: 'Transferência: Sprint 2000 Vermelha de Unidade Centro para Unidade Zona Sul (em trânsito)', unidadeId: 'u1', motoId: 'm7' });
  eventos.push({ id: 'e-t2', data: dt(0, '08:10'), tipo: 'transferencia', texto: 'Transferência: 2 × Acelerador (manopla) 60V de Unidade Zona Sul para Unidade Norte (em trânsito)', unidadeId: 'u2' });

  // Entradas das motos em estoque
  for (const mo of motos) {
    eventos.push({ id: `e-in-${mo.id}`, data: `${mo.entrada}T09:00:00`, tipo: 'entrada', texto: `Entrada no estoque: ${mo.modelo} ${mo.cor} (${mo.serie})`, unidadeId: mo.unidadeId, motoId: mo.id });
  }
  for (const cl of clientes) {
    eventos.push({ id: `e-cl-${cl.id}`, data: `${cl.criadoEm}T09:30:00`, tipo: 'cliente', texto: `Cliente cadastrado: ${cl.nome}`, unidadeId: cl.unidadeId, clienteId: cl.id });
  }

  return {
    versao: 1, unidades, motos, pecas, movPecas, clientes, vendas, revisoes, os, transferencias, eventos,
    mecanicos, comissao, seq: { venda: nVenda, os: nOS },
  };
}

/** Banco vazio para começar a usar de verdade (mantém as 3 unidades para o administrador editar). */
export function bancoVazio(): DB {
  const s = criarSeed();
  return {
    versao: 1, unidades: s.unidades, motos: [], pecas: [], movPecas: [], clientes: [], vendas: [], revisoes: [], os: [],
    transferencias: [], eventos: [], mecanicos: [], comissao: configPadrao(), seq: { venda: 1000, os: 500 },
  };
}
