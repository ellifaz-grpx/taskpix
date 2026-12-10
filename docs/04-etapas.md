# Ordem de construção

Cada etapa termina com algo usável e testado. Não pule etapas. As etapas 0 a 5 são o **MVP**; a 6 é a segunda fase.

---

## Etapa 0 · Fundação

**Fazer**

- Revisar `src/db/schema.ts` com `docs/02-modelo-de-dados.md`, gerar as tabelas do better-auth (CLI) e a primeira migration.
- better-auth com e-mail e senha, **cadastro público desligado**. Middleware/layout que exige sessão e `membro.ativo`.
- Helper de servidor `exigir(perfil | permissão)`, com a tabela de permissões de `docs/01-dominio.md` em `src/lib/permissoes.ts`.
- Layout `(app)`: menu lateral, barra superior com busca (só visual por enquanto) e sininho. No celular, abas embaixo.
- Tokens de tema no Tailwind v4 (cores de fase e de status de cliente, fundo, cartões) e componentes base shadcn.
- Componentes de estado: `Vazio`, `Erro`, `Esqueleto` (300 ms), `ConfirmarExclusao`, toast com "Desfazer".
- Seed com os dados das telas. Script para criar a primeira pessoa da Direção pela linha de comando.
- `src/lib/fluxo.ts` com testes (vitest ou `node:test`).

**Pronto quando:** a Direção criada pelo script entra, vê o layout vazio no computador e no celular, e os testes de fluxo passam.

## Etapa 1 · Equipe e acessos

**Fazer:** convite (modal), e-mail do convite (nodemailer/Resend), primeiro acesso em 2 passos, tela Acessos da equipe (abas, ações por situação), mudar perfil e áreas, desativar com repasse de criativos, reativar, reenviar, copiar e cancelar convite. Job de expiração de convites.

**Design:** `Acessos`, `Convite`, `PrimeiroAcesso`, `Login`, `M-Login`

**Pronto quando:** a Direção convida um Colaborador, ele aceita pelo e-mail, entra e não consegue abrir Configurações nem mudar o status de um cliente (testado no servidor, não só na interface). Desativar derruba a sessão na hora.

## Etapa 2 · Clientes e projetos

**Fazer**

- **Clientes:** lista com os 6 blocos de filtro, aviso de contratos que vencem em 60 dias, filtros de Status e Nicho.
- **Cadastro do cliente:** busca automática pelo CNPJ (BrasilAPI) e contatos.
- **Contratos:** contratos com arquivos (só Direção).
- **Status do cliente:** troca só pela Direção, com histórico.
- **Portfólios:** geral e por cliente, com blocos que filtram, Status, busca, "Mostrar concluídos" e as vistas Tabela e Linha do tempo.
- **Saúde dos projetos:** cálculo em `src/lib/saude.ts`.
- **Projeto:**
  - membros e senhas com revelação registrada;
  - pautas com Editar e Excluir;
  - lixeira com Restaurar.

**Design:** `Clientes`, `Cliente`, `Projetos`, `Projetos-Cliente`, `Projeto`, `M-Clientes`, `M-Cliente`, `M-Projetos`, `M-Projeto`

**Pronto quando:** criar cliente → projeto → pauta vazia funciona. Ao mudar o cliente para Bloqueado, a etiqueta aparece no projeto e o botão "Nova pauta" fica desativado com o motivo. As senhas aparecem só para quem pode ver.

## Etapa 3 · Pautas e criativos (o coração)

**Fazer**

- **Pauta:**
  - barra de fases;
  - briefing e referências;
  - criativos (nome Tipo + Tema);
  - roteiro e legenda;
  - conteúdo em grade;
  - abas Comentários, Documentos, Links, Horas e Histórico.
- **Criativo:**
  - tela adaptada ao formato;
  - estratégia (editoria, objetivo, público);
  - checklist;
  - data e horário de publicação.
- **Ações de fluxo:** "Puxar para mim", "Avançar para…" e a caixa Etapa. **Uma única** server action `moverCriativo()` aplica `motivoParaNaoPermitir()` e grava `criativo_transicao`.
- **Lista e kanban:** escopos Todos, Minha pauta e Minha bandeja. No kanban, arrastar usa a mesma action, com @dnd-kit.
- **Comentários:** com menções e âncora (tempo, pino, tela).
- **Upload de peça final:** storage S3 com URL pré-assinada multipart, até 2 GB, com progresso em segundo plano. Link de material bruto do Drive (só a URL nesta etapa).
- **Registro de horas.**
- **Cliente Inadimplente:** pauta em `aguardando_direcao` e o fluxo completo do ok da Direção (pedido, decisão, notificação).
- **Cliente Bloqueado:** os bloqueios de `fluxo.ts` aplicados na interface e no servidor.

**Design:** `Painel`, `Criativo`, `Criativo-Feed`, `Criativo-Carrossel`, `Tarefas`, `Tarefas-Kanban`, `Liberacao`, `M-Pautas`, `M-Pauta`, `M-Criativo`, `Estados`

**Pronto quando:** um Reels percorre os 13 passos do início ao fim, com duas pessoas de áreas diferentes puxando da bandeja, e o Histórico mostra cada passo. Um Colaborador não consegue avançar o criativo de outra pessoa (testado na action).

## Etapa 4 · Portal de aprovação

**Fazer**

- **Envio para aprovação:**
  - "Enviar ao portal" na pauta: cria versão dos criativos em Aprovação e gera um link com validade de 30 dias.
  - O link pode ser copiado ou enviado por e-mail ao contato principal do cliente.
- **Página pública `/p/[token]`:**
  - O cliente informa o nome uma vez.
  - Prévia no estilo Instagram, com a legenda embaixo.
  - Editoria, objetivo e público visíveis.
  - Aprovar, "Aprovar os restantes" e Pedir ajuste (âncora + motivo).
  - Depois de cada decisão, pula para o próximo criativo pendente.
- **O que cada decisão faz no sistema:**
  - Ajuste: o criativo volta para Revisão.
  - Aprovação: o criativo vai para Entrega.
- **Estados do link:**
  - Link expirado: "Pedir novo link".
  - Cliente bloqueado: o link não abre.
- **Job de lembrete:** e-mail ao cliente depois de 2 dias sem resposta.

**Design:** `Portal`, `Portal-Celular`

**Pronto quando:**

- O cliente aprova 2 criativos e pede ajuste em 1 pelo celular, sem login.
- O ajuste aparece no criativo com a âncora.
- A refação conta no indicador do projeto.

## Etapa 5 · Início, notificações e busca (fecha o MVP)

**Fazer**

- **Início (meu dia):** minha pauta, minha bandeja, atrasados e aprovações recentes.
- **Notificações:** sininho com lista e "marcar como lidas", página de notificações e envio por e-mail conforme a preferência de cada pessoa.
- **Jobs de rotina:** atraso (8h), contrato vencendo, resumo do dia e purga da lixeira.
- **Busca:** clientes, projetos, pautas e criativos.

**Design:** `Inicio`, `Notificacoes`, `Topo`, `M-Inicio`, `M-Notificacoes`, `M-Busca`

**Pronto quando:** cada evento da tabela de notificações em `01-dominio.md` gera a notificação certa para a pessoa certa (teste por evento).

---

## Etapa 6 · Segunda fase

Itens independentes, na ordem de valor para a Girapix:

1. **Calendário editorial**, por mês e por semana (`Calendario`, `M-Calendario`).
2. **Equipe e capacidade**, com carga calculada por `horas_estimadas` e sugestão de quem tem menos carga ao atribuir (`Equipe`, `M-Equipe`).
3. **Configurações completas:** metas, horas estimadas editáveis, listas, notificações e portal (`Configuracoes`).
4. **Modelos de pauta** (`Modelos`).
5. **Indicadores**, por cliente e por pessoa, com os motivos de refação (`Indicadores`).
6. **Google Drive:** pasta automática por projeto e envio de material bruto direto para ela.
7. **Captação em campo no celular**, com funcionamento sem internet (PWA + fila em IndexedDB), nas telas `Captacao-*`.
