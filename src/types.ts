// Modelo de dados da Realize Motos
export type Id = string;

export type Perfil = 'admin' | 'gerente' | 'vendedor' | 'mecanico';

export interface Unidade {
  id: Id;
  nome: string;
  local: string; // cidade / bairro
  telefone: string;
  responsavel: string;
  ativa: boolean;
}

export type StatusMoto = 'disponivel' | 'reservada' | 'vendida' | 'manutencao' | 'transferencia' | 'montagem';

export interface Moto {
  id: Id;
  modelo: string;
  marca: string;
  cor: string;
  potenciaW: number;
  bateria: string;
  autonomiaKm: number;
  serie: string; // chassi / número de série (único)
  custo: number;
  preco: number;
  unidadeId: Id;
  entrada: string; // YYYY-MM-DD
  obs: string;
  status: StatusMoto;
  clienteId?: Id;
  vendaId?: Id;
  dataVenda?: string;
}

export const CATEGORIAS = [
  'Bateria', 'Carregador', 'Controladora', 'Freios', 'Pneus e Rodas',
  'Elétrica e Iluminação', 'Carenagem', 'Acessórios', 'Outros',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export interface Peca {
  id: Id;
  nome: string;
  sku: string;
  categoria: Categoria;
  custo: number;
  preco: number;
  minimo: number;
  saldo: Record<Id, number>; // saldo por unidade
}

export type TipoMovPeca = 'entrada' | 'ajuste' | 'transf_saida' | 'transf_entrada' | 'transf_estorno' | 'os' | 'venda';

export interface MovPeca {
  id: Id;
  pecaId: Id;
  unidadeId: Id;
  tipo: TipoMovPeca;
  qtd: number; // positivo = entrada, negativo = saída
  motivo: string;
  data: string; // ISO local
}

export interface Cliente {
  id: Id;
  nome: string;
  cpf: string;
  telefone: string;
  email: string;
  endereco: string;
  unidadeId: Id;
  obs: string;
  criadoEm: string;
}

export const PAGAMENTOS = ['Pix', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro', 'Financiamento/Parcelado'] as const;
export type Pagamento = (typeof PAGAMENTOS)[number];

export interface ItemVenda {
  tipo: 'moto' | 'peca';
  refId: Id;
  descricao: string;
  qtd: number;
  valorUnit: number;
}

export interface Venda {
  id: Id;
  numero: number;
  data: string; // YYYY-MM-DD
  unidadeId: Id;
  clienteId: Id;
  itens: ItemVenda[];
  pagamento: Pagamento;
  desconto: number;
  total: number;
  obs: string;
}

export interface Revisao {
  id: Id;
  motoId: Id;
  clienteId: Id;
  unidadeId: Id;
  ciclo: number;
  prevista: string; // YYYY-MM-DD
  status: 'pendente' | 'concluida';
  concluidaEm?: string;
  osId?: Id;
  ultimoContato?: string;
}

export const TIPOS_OS = ['Montagem', 'Revisão Trimestral', 'Manutenção Corretiva', 'Garantia', 'Instalação de Acessório'] as const;
export type TipoOS = (typeof TIPOS_OS)[number];
export const STATUS_OS = ['Aberta', 'Em Andamento', 'Aguardando Peça', 'Concluída', 'Cancelada'] as const;
export type StatusOS = (typeof STATUS_OS)[number];

export const CHECKLIST = [
  'Saúde da bateria e teste de carga/carregador',
  'Sistema de freios (pastilhas, cabos e regulagem)',
  'Pneus, calibragem e rolamentos',
  'Parte elétrica, controladora e acelerador',
  'Farol, lanternas, setas e buzina',
  'Aperto geral de parafusos, guidão e suspensão',
];

export const CHECKLIST_MONTAGEM = [
  'Guidão, banco, rodas e para-lamas instalados',
  'Parte elétrica conectada e controladora testada',
  'Freios montados e regulados',
  'Pneus calibrados e rodas alinhadas',
  'Bateria carregada e carregador testado',
  'Luzes, buzina e teste de rodagem',
];

/** Lista de verificação de cada tipo de serviço (ou null quando não há). */
export const checklistDe = (tipo: string) => (tipo === 'Revisão Trimestral' ? CHECKLIST : tipo === 'Montagem' ? CHECKLIST_MONTAGEM : null);

/* ---------- Equipe e comissões ---------- */
export type ModoComissao = 'fixo' | 'percMaoObra' | 'percTotal';
export type RegraComissao = Record<TipoOS, { modo: ModoComissao; valor: number }>;

export interface Mecanico {
  id: Id;
  nome: string;
  unidadeId: Id;
  ativo: boolean;
  regraPropria?: RegraComissao; // se vazio, usa a regra geral
}

export interface ConfigComissao {
  regra: RegraComissao;
  divisao: 'igual' | 'manual'; // como dividir quando mais de um mecânico faz o serviço
  periodo: 'semanal' | 'quinzenal' | 'mensal'; // período padrão do fechamento
}

export interface ItemOS {
  pecaId: Id;
  qtd: number;
  valorUnit: number;
}

export interface OrdemServico {
  id: Id;
  numero: number;
  tipo: TipoOS;
  status: StatusOS;
  unidadeId: Id;
  clienteId: Id;
  motoId: Id;
  revisaoId?: Id;
  abertura: string; // YYYY-MM-DD
  conclusao?: string;
  problema: string;
  checklist: boolean[];
  obs: string;
  pecas: ItemOS[];
  maoDeObra: number;
  mecanicos?: { id: Id; parte: number }[]; // parte em % (soma 100)
  comissoes?: { mecanicoId: Id; valor: number }[]; // calculadas e congeladas ao concluir
}

export interface Transferencia {
  id: Id;
  tipo: 'moto' | 'peca';
  motoId?: Id;
  pecaId?: Id;
  qtd?: number;
  origemId: Id;
  destinoId: Id;
  status: 'transito' | 'recebido' | 'cancelado';
  criadaEm: string;
  atualizadaEm: string;
  obs: string;
}

export type TipoEvento = 'venda' | 'os' | 'transferencia' | 'entrada' | 'estoque' | 'cliente' | 'revisao';

export interface Evento {
  id: Id;
  data: string; // ISO local
  tipo: TipoEvento;
  texto: string;
  unidadeId?: Id;
  motoId?: Id;
  clienteId?: Id;
}

export interface DB {
  versao: number;
  unidades: Unidade[];
  motos: Moto[];
  pecas: Peca[];
  movPecas: MovPeca[];
  clientes: Cliente[];
  vendas: Venda[];
  revisoes: Revisao[];
  os: OrdemServico[];
  transferencias: Transferencia[];
  eventos: Evento[];
  mecanicos: Mecanico[];
  comissao: ConfigComissao;
  seq: { venda: number; os: number };
}
