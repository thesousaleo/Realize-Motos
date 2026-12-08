import { useState } from 'react';
import { Wrench, CalendarClock, CircleCheck } from 'lucide-react';
import { useConsultas, useStore } from '../store';
import { useNav, useWhatsRevisao } from '../nav';
import type { Revisao } from '../types';
import { Abas, Botao, BotaoWhats, Busca, Cabecalho, Campo, Cartao, Entrada, Lista, Modal, Selo, SeloRevisao, Vazio } from '../ui';
import { diffDias, fmtData, hoje, normaliza, ordinal, situacaoRevisao, type SituacaoRevisao } from '../utils';

export default function Revisoes() {
  const { db, pode } = useStore();
  const { noFiltro, cli, moto, un } = useConsultas();
  const { filtroInicial, abrir } = useNav();
  const whats = useWhatsRevisao();
  const [aba, setAba] = useState<SituacaoRevisao>((filtroInicial as SituacaoRevisao) || 'atrasada');
  const [busca, setBusca] = useState('');
  const [reagendar, setReagendar] = useState<Revisao | null>(null);
  const H = hoje();

  const base = db.revisoes.filter((r) => noFiltro(r.unidadeId));
  const conta = (s: SituacaoRevisao) => base.filter((r) => situacaoRevisao(r) === s).length;
  const lista = base
    .filter((r) => situacaoRevisao(r) === aba)
    .filter((r) => !busca || normaliza(`${cli(r.clienteId)?.nome} ${cli(r.clienteId)?.telefone} ${moto(r.motoId)?.modelo} ${moto(r.motoId)?.serie}`).includes(normaliza(busca)))
    .sort((a, b) => (aba === 'concluida' ? (b.concluidaEm ?? '').localeCompare(a.concluidaEm ?? '') : a.prevista.localeCompare(b.prevista)));

  const osDa = (r: Revisao) => db.os.find((o) => o.revisaoId === r.id && o.status !== 'Cancelada');

  return (
    <div>
      <Cabecalho titulo="Central de Revisões" descricao="Revisões trimestrais a cada 90 dias — o sistema lembra por você." />
      <Abas ativa={aba} onTroca={setAba} abas={[
        { id: 'atrasada', rotulo: 'Atrasadas', qtd: conta('atrasada'), tom: 'bg-red-600' },
        { id: 'vencendo', rotulo: 'Vencendo em breve (15 dias)', qtd: conta('vencendo'), tom: 'bg-amber-500' },
        { id: 'emdia', rotulo: 'Agendadas / Em dia', qtd: conta('emdia'), tom: 'bg-emerald-600' },
        { id: 'concluida', rotulo: 'Concluídas', qtd: conta('concluida'), tom: 'bg-slate-400' },
      ]} />
      <Cartao>
        <div className="border-b border-borda p-3"><Busca valor={busca} onChange={setBusca} placeholder="Buscar cliente, telefone, modelo ou série…" /></div>
        <Lista
          linhas={lista}
          chave={(r) => r.id}
          vazio={<Vazio titulo={aba === 'atrasada' ? 'Nenhuma revisão atrasada' : 'Nenhuma revisão nesta lista'} />}
          onLinha={(r) => abrir({ tipo: 'cliente', id: r.clienteId, aba: 'motos' })}
          colunas={[
            { rotulo: 'Cliente', principal: true, render: (r) => (
              <div>
                <div className="font-semibold">{cli(r.clienteId)?.nome}</div>
                <div className="text-xs text-slate-500 whitespace-nowrap">{cli(r.clienteId)?.telefone}</div>
              </div>) },
            { rotulo: 'Moto', render: (r) => <div><div>{moto(r.motoId)?.modelo}</div><div className="font-mono text-xs text-slate-500">{moto(r.motoId)?.serie}</div></div> },
            { rotulo: 'Unidade', render: (r) => un(r.unidadeId)?.nome },
            { rotulo: 'Ciclo', render: (r) => ordinal(r.ciclo) },
            { rotulo: aba === 'concluida' ? 'Feita em' : 'Data prevista', render: (r) => {
              if (r.status === 'concluida') return fmtData(r.concluidaEm);
              const d = diffDias(r.prevista, H);
              return (
                <div className="whitespace-nowrap">
                  <div className="font-medium">{fmtData(r.prevista)}</div>
                  <div className={d < 0 ? 'text-xs font-semibold text-red-700' : 'text-xs text-slate-500'}>{d < 0 ? `${-d} dias de atraso` : d === 0 ? 'hoje' : `em ${d} dias`}</div>
                </div>
              );
            } },
            { rotulo: 'Situação', render: (r) => (
              <div className="flex flex-col items-start gap-1">
                <SeloRevisao s={situacaoRevisao(r)} />
                {r.ultimoContato && r.status === 'pendente' && <Selo tom="verde"><CircleCheck size={11} /> Contatado {r.ultimoContato === H ? 'hoje' : fmtData(r.ultimoContato)}</Selo>}
                {osDa(r) && r.status === 'pendente' && <Selo tom="azul">OS nº {osDa(r)!.numero}</Selo>}
              </div>) },
          ]}
          acoes={(r) => r.status === 'pendente' ? (
            <>
              <BotaoWhats compacto {...whats(r)} />
              {pode('oficina') && (osDa(r)
                ? <Botao tamanho="sm" variante="secundario" icone={<Wrench size={15} />} onClick={() => abrir({ tipo: 'os', id: osDa(r)!.id })}>Ver OS</Botao>
                : <Botao tamanho="sm" variante="escuro" icone={<Wrench size={15} />} onClick={() => abrir({ tipo: 'novaOS', revisaoId: r.id })}>Abrir Ordem de Serviço</Botao>)}
              <Botao tamanho="sm" variante="fantasma" icone={<CalendarClock size={15} />} onClick={() => setReagendar(r)}>Reagendar</Botao>
            </>
          ) : r.osId ? <Botao tamanho="sm" variante="secundario" onClick={() => abrir({ tipo: 'os', id: r.osId! })}>Ver OS</Botao> : null}
        />
      </Cartao>
      {reagendar && <Reagendar r={reagendar} onFechar={() => setReagendar(null)} />}
    </div>
  );
}

function Reagendar({ r, onFechar }: { r: Revisao; onFechar: () => void }) {
  const { acoes } = useStore();
  const [data, setData] = useState(r.prevista);
  return (
    <Modal titulo="Reagendar revisão" subtitulo="Use quando o cliente combinar outra data." largura="sm" onFechar={onFechar}
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={() => acoes.reagendarRevisao(r.id, data).ok && onFechar()}>Salvar data</Botao></>}>
      <Campo rotulo="Nova data prevista"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
    </Modal>
  );
}
