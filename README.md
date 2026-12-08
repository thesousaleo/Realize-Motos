# Realize Motos — Sistema de Gestão

Sistema web (React + TypeScript + Tailwind CSS v4 + Lucide Icons) com banco de dados e login no **Supabase**.
Publicado pelo GitHub Pages a partir da pasta `docs/`.

- **Modo online** (padrão): login por e-mail e senha, dados compartilhados entre todas as unidades e funcionários.
- **Modo demonstração**: rode com `SUPABASE_URL= npm run dev` (valor vazio) e os dados ficam só no navegador.

## Como rodar

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm run build    # gera a versão de produção em dist/
```

## Arquitetura

```
src/
  types.ts      Modelo de dados (entidades e enums em PT-BR)
  seed.ts       Dados de demonstração, sempre relativos à data de hoje
  utils.ts      Datas locais, moeda, CPF/telefone, link do WhatsApp, situação da revisão
  store.tsx     Estado global + TODAS as regras de negócio (ações atômicas com validação)
  nav.tsx       Navegação por hash (#painel, #vendas…) e pilha de modais globais
  ui.tsx        Componentes de interface (botões, campos, modal, selos, lista responsiva, toasts)
  App.tsx       Layout: menu lateral, seletor de unidade, seletor de perfil
  pages/        Painel, Vendas, Motos, Pecas, Clientes, Revisoes, Oficina, Unidades
```

Cada ação do `store` trabalha numa cópia do banco: ou aplica tudo, ou nada (com mensagem de erro em português).

## Modelo de dados

| Entidade | Pontos-chave |
|---|---|
| Unidade | nome, local, telefone, responsável, ativa |
| Moto | controle unitário por nº de série (único), status: Disponível, Reservada, Vendida, Em Manutenção, Em Transferência; cliente e venda vinculados |
| Peça | SKU, categoria, custo, venda, estoque mínimo, `saldo` por unidade |
| MovPeca | entrada, ajuste (motivo obrigatório), transferência, uso em OS, venda |
| Cliente | nome, CPF validado, WhatsApp, e-mail, endereço, unidade |
| Venda | itens (motos + peças), pagamento, desconto, total |
| Revisão | moto, ciclo (1ª, 2ª…), data prevista, último contato, OS vinculada |
| OrdemServico | tipo, status, checklist de 6 itens, peças, mão de obra |
| Transferência | moto ou peças, origem → destino, Em Trânsito / Recebido / Cancelado |
| Evento | histórico (últimas movimentações e linha do tempo da moto) |

## Automações

- **Venda:** a moto passa para Vendida e é vinculada ao cliente, as peças saem do estoque, a venda entra no histórico e a 1ª revisão é agendada para +90 dias.
- **Transferência:** a moto fica bloqueada para venda enquanto está em trânsito. Ao confirmar o recebimento, o estoque das duas unidades é atualizado. Ao cancelar, o item volta para a origem.
- **OS concluída:** o saldo das peças é conferido antes da baixa no estoque da unidade, o serviço fica registrado na ficha do cliente e da moto, e, se for revisão, ela é marcada como concluída e a próxima é agendada para +90 dias.

## Perfis

| | Admin | Gerente | Vendedor | Mecânico |
|---|---|---|---|---|
| Ver preço de custo | ✓ | ✓ | | |
| Cadastrar motos/peças, ajustar estoque, transferir | ✓ | ✓ | | |
| Vendas | ✓ | ✓ | ✓ | |
| Oficina (OS) | ✓ | ✓ | | ✓ |
| Gerenciar unidades / restaurar dados | ✓ | | | |

## Oficina: montagem, mecânicos e comissões

- **Montagem** é um tipo de serviço para motos do estoque. Moto cadastrada como "chegou desmontada" fica *Aguardando Montagem*, não pode ser vendida e vira *Disponível* quando a OS de montagem é concluída (com checklist próprio).
- Toda OS registra **quem fez o serviço** (um ou mais mecânicos). Com mecânicos cadastrados, a OS só é concluída com o responsável informado.
- **Equipe e comissões** (menu): cadastro de mecânicos, regras e produção.
  - Regra por tipo de serviço: valor fixo, % da mão de obra ou % do total da OS.
  - Regra própria por mecânico (opcional).
  - Divisão entre mecânicos: partes iguais ou % definido na OS.
  - Período do fechamento: semanal, quinzenal ou mensal.
  - A comissão é calculada e **congelada ao concluir a OS** (mudar a regra não altera o passado).
- PDFs: **Produção da oficina** (dia a dia: serviço, moto, modelo, série, o que foi feito, quem fez) e **Fechamento de comissão** (por mecânico, com assinatura).
- O perfil Mecânico vê a produção, mas não os valores de comissão nem as regras.

## Documentos em PDF

Menu **Documentos (PDF)**, gerados no próprio navegador com `pdf-lib` (`src/pdf/`), com a identidade da marca:

- **Fichas:** ficha do cliente, histórico de revisões do cliente, ficha da moto.
- **Comprovantes:** comprovante de venda, ordem de serviço com checklist, certificado de garantia com calendário de revisões.
- **Relatórios** (filtros de unidade e período): vendas, revisões (lista de contatos), estoque de motos, estoque de peças, lista de reposição, oficina, clientes, transferências.

Os botões de PDF também aparecem na ficha do cliente, na ficha da moto, na OS e no histórico de vendas. Preço de custo e margem só saem para Diretoria e Gerente. `motor.ts` desenha o layout; `documentos.ts` descreve cada documento em blocos.

## Banco de dados (Supabase)

`supabase/schema.sql` tem a estrutura completa:

- `perfis`: um registro por funcionário. O **primeiro cadastro vira Diretoria**; os demais ficam aguardando até a Diretoria liberar em **Usuários**.
- `estado`: os dados do sistema num documento único, com **controle de versão**. Se dois funcionários salvarem ao mesmo tempo, o segundo recebe a versão nova e a ação dele é reaplicada por cima (`src/store.tsx`). Se a ação não fizer mais sentido (ex.: a moto já foi vendida por um colega), aparece um aviso.
- Segurança: RLS ativo. Só usuários liberados leem e gravam; só a Diretoria altera perfis.

Limitação conhecida: o preço de custo é escondido na tela para Vendedor e Mecânico, mas está no mesmo documento de dados. Para esconder no nível do banco, o próximo passo é separar as tabelas.

## Publicar uma nova versão

```bash
npm run build && rm -rf docs && cp -r dist docs && touch docs/.nojekyll
git add -A && git commit -m "Nova versão" && git push
```

## Plano gratuito do Supabase

O projeto é pausado após 7 dias sem nenhum acesso (reative no painel) e não tem backup automático. Com o uso diário da loja ele fica ativo. Para backup diário, use o plano Pro.
