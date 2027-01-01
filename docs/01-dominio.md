# Regras de negócio

Fonte da verdade do sistema. Se o código e este arquivo divergirem, o arquivo vence (ou é atualizado com a decisão nova).

## Glossário

| Termo       | O que é                                                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cliente     | Empresa atendida. Tem cadastro, status, contatos, contratos e projetos.                                                                                             |
| Projeto     | Conjunto de trabalho de um cliente com início e prazo (ex.: Campanha de Volta às Aulas). Tem saúde, membros, arquivos e acessos (senhas).                           |
| Pauta       | Entrega dentro de um projeto (ex.: Conteúdo de janeiro). Tem briefing, roteiro/legenda, conteúdo, comentários, documentos e links. _Antes era chamada de "tarefa"._ |
| Criativo    | Peça produzida dentro de uma pauta: Reels, Post (feed), Carrossel, Stories, Anúncio. _Antes era chamado de "pauta"._                                                |
| Fase        | Uma das 4 etapas macro: Planejamento, Captação, Criação, Entrega.                                                                                                   |
| Passo       | Etapa micro dentro de uma fase (ex.: Decupagem). O status do criativo **é** o passo.                                                                                |
| Recebimento | Passo em que o criativo cai na **bandeja** da área e espera alguém puxar.                                                                                           |
| Bandeja     | Lista do que está em recebimento na área da pessoa.                                                                                                                 |
| Portal      | Página pública (sem login) onde o cliente aprova ou pede ajuste.                                                                                                    |
| Liberação   | Ok da Direção para seguir com uma pauta de cliente Inadimplente.                                                                                                    |

## Fluxo: fases e passos

Todo criativo passa por **todas** as fases, inclusive a Captação (vídeo ou foto). Implementação em `src/lib/fluxo.ts`.

| Fase             | Passos (em ordem)                              | Recebimento                |
| ---------------- | ---------------------------------------------- | -------------------------- |
| 1 · Planejamento | ToDo → Redação                                 | —                          |
| 2 · Captação     | **Preparação** → Captação → Decupagem → Edição | Preparação (área Captação) |
| 3 · Criação      | **Organização** → Design → Produção → Revisão  | Organização (área Criação) |
| 4 · Entrega      | Aprovação (Portal) → Entrega → Agendamento     | —                          |

Depois de Agendamento, o criativo fica `concluido` (publicado).

**Regras de avanço**

- **Puxar para mim:** num passo de recebimento, qualquer pessoa da área daquele recebimento pode puxar. Ela vira a responsável e o criativo vai para o passo seguinte (Preparação → Captação, Organização → Design).
- **Avançar para [próximo passo]:** fora do recebimento, o responsável (ou Gestor/Direção) avança um passo. Ao sair do último passo de uma fase, o criativo entra no primeiro passo da próxima. Ao entrar num passo de recebimento, o responsável é limpo e o criativo vai para a bandeja.
- **Atalho (caixa Etapa):** pauta e criativo têm um seletor que leva direto a qualquer passo. Disponível para Gestor e Direção, e para o responsável. Fica registrado como `atalho` no histórico.
- **Aprovação:** o criativo só sai de "Aprovação (Portal)" por decisão do cliente no portal (ou por atalho de Gestor/Direção, por exemplo quando o cliente aprovou por fora).
- **Ajuste pedido no portal:** o criativo volta para **Revisão**. Quem revisa decide se vai para Edição ou Produção (via atalho) ou reenvia.
- **Fase da pauta** = a fase **mais atrasada** entre seus criativos não excluídos. A barra de etapas da pauta mostra isso. Pauta sem criativo fica em Planejamento.
- O nome do criativo é **Tipo + Tema**, montado na criação: `Reels de Natal`, `Post de Venda · Fim de ano`.

## Clientes

Cinco status. **Só a Direção muda o status.** Toda mudança vai para o histórico e notifica Direção e gestores.

| Status       | Efeito no sistema                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ativo        | Nenhum aviso                                                                                                                                          |
| Inadimplente | Etiqueta vermelha em projetos, pautas e criativos. **Criar pauta** ou **enviar ao portal** exige liberação da Direção, pauta a pauta (ver Liberação). |
| Bloqueado    | **Não pode:** criar pauta, enviar ao portal, agendar, publicar. **Pode:** avançar o que já está em produção. O link do portal não abre.               |
| Alerta       | Destaque no topo das listas (insatisfação, pendência, risco de saída). Sem bloqueio.                                                                  |
| Arquivado    | Some das listas por padrão. Projetos só para consulta.                                                                                                |

O status aparece como etiqueta em projeto, pauta e criativo sempre que não for Ativo.

**Liberação (cliente Inadimplente)** — telas em `design/Liberacao.dc.html`

- Quem não é Direção: ao criar a pauta, ela é salva como `rascunho` com selo "Aguardando Direção". A pessoa pode escrever um motivo e pedir o ok. A Direção é notificada.
- Quem pede **não vê** o valor em aberto. A Direção vê valor em aberto, dias de atraso, quantas liberações já fez no mês e o motivo.
- A Direção decide **Liberar esta pauta** ou **Não liberar**, com recado opcional. Quem pediu é notificado.
- A liberação vale para **aquela pauta**, inclusive para o envio dela ao portal. A próxima pauta pede de novo.
- Se a própria Direção cria a pauta, a liberação é automática (registrada no histórico).

**Contratos:** cada cliente tem contratos com início, término e arquivos (contrato e aditivos, PDF ou DOCX). Aviso a partir de **60 dias** antes do vencimento: na lista de clientes, no cadastro (botão Renovar) e por notificação à Direção. Só a Direção vê e edita contratos.

**Cadastro:** CNPJ ou CPF (com busca automática de razão social e endereço pelo CNPJ), nome, razão social, inscrição municipal, nicho, tamanho, logo, capa, endereço, telefone, e-mail, site, Instagram, LinkedIn e contatos (pessoas).

## Projetos e saúde

A saúde é calculada a partir das pautas e sempre exibida com o motivo em uma frase (ex.: "2 pautas atrasadas e entrega em 12 dias").

| Saúde     | Quando                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Em risco  | Pauta atrasada **e** ajuste do cliente pendente, **ou** pontualidade abaixo de 70%, **ou** criativo atrasado há mais de 3 dias |
| Atenção   | Alguma pauta atrasada, ou pontualidade entre 70% e a meta                                                                      |
| No prazo  | Nada atrasado e pontualidade na meta                                                                                           |
| Concluído | Todas as pautas entregues                                                                                                      |

Indicadores:

- **Pontualidade** = pautas entregues até o prazo ÷ pautas entregues
- **Refação** = criativos que voltaram com ajuste do cliente ÷ criativos enviados ao portal
- **Atraso médio** = média de dias de atraso das pautas entregues fora do prazo

Existem dois portfólios: o geral da agência e o de cada cliente. Os dois usam a mesma consulta, com filtro de cliente opcional.

## Pautas e criativos

- **Formatos:** Reels (9:16), Post/Feed (4:5), Carrossel (4:5, várias telas), Stories (9:16), Anúncio. A tela do criativo se adapta ao formato: prévia, abas (Roteiro ou Copy, Edição ou Design, Legenda), checklist de entrega e forma de comentar (no tempo do vídeo, com pino na arte ou por tela do carrossel).
- **Mudar o formato:** Direção e Gestores trocam o formato pela etiqueta no topo do criativo ou pelo lápis. Nome, checklist padrão e rótulos do roteiro passam para o formato novo; textos, legenda, versões, comentários, horas e passo continuam, e a troca fica no histórico. Não dá para mudar enquanto o criativo está em Aprovação (o cliente está vendo a peça). Tarefa não vira criativo, nem o contrário.
- **Estratégia da peça:** todo criativo tem Editoria, Objetivo e Público-alvo, que também aparecem no portal.
- **Publicação:** data e horário de publicação do criativo.
- **Versões:** cada envio ao portal gera uma versão (v1, v2…), com o que mudou e os ajustes pedidos.
- **Pauta:** briefing com referências, lista de criativos (Tipo, Responsável, Prazo, Status), roteiro ou legenda, conteúdo (grade de mídias), comentários, documentos, links, horas e histórico.
- **Escopos da lista:** Todos · Minha pauta (sou responsável) · Minha bandeja (recebimentos da minha área). Vistas em lista e kanban (colunas = passos ou fases; arrastar = avançar ou atalho, com as mesmas permissões).

## Portal de aprovação

- **Um link por pauta**, com todos os criativos que estão em Aprovação. O cliente aprova um a um ou usa "Aprovar os restantes".
- **Quem manda o link é a equipe:** "Copiar link para o cliente", no criativo ou na pauta, cria (ou reaproveita) o link e copia. O sistema não envia o link ao cliente.
- Criativo e legenda são aprovados juntos. A prévia imita o Instagram e a legenda fica embaixo.
- **Sem login:** link com token longo e aleatório (guardar só o hash). Na primeira vez o cliente informa o nome. Cada decisão grava nome, data/hora e IP.
- **O link vale 30 dias.** Expirado, mostra "Peça um novo link", e o pedido vira notificação para quem atende o cliente.
- **Pedir ajuste:** o cliente marca o ponto (tempo do vídeo, pino na arte, tela do carrossel ou legenda), escreve e escolhe um **motivo de refação**. O criativo volta para Revisão.
- Depois de cada decisão, o portal pula para o próximo criativo pendente.
- **Lembrete** automático ao cliente depois de 2 dias sem resposta, por e-mail.
- Cliente **Bloqueado**: o link não abre.
- Motivos de refação (lista editável em Configurações): texto ou legenda, cores ou identidade visual, corte ou ritmo do vídeo, falta de timing, informação errada no briefing.

## Equipe, perfis e acessos

Acesso **só por convite**. Não existe cadastro aberto.

| Pode fazer                                | Direção | Gestor | Colaborador                 |
| ----------------------------------------- | ------- | ------ | --------------------------- |
| Mudar status do cliente                   | ✓       | —      | —                           |
| Ver e editar contratos e valores          | ✓       | —      | —                           |
| Convidar, mudar perfil, desativar pessoas | ✓       | —      | —                           |
| Mudar configurações                       | ✓       | —      | —                           |
| Liberar pauta de cliente Inadimplente     | ✓       | —      | —                           |
| Apagar da lixeira antes de 30 dias        | ✓       | —      | —                           |
| Criar clientes, projetos e pautas         | ✓       | ✓      | —                           |
| Atribuir criativos a outras pessoas       | ✓       | ✓      | —                           |
| Usar o atalho de etapa                    | ✓       | ✓      | só nos seus                 |
| Produzir, puxar e avançar criativos       | ✓       | ✓      | ✓                           |
| Ver senhas e acessos do projeto           | ✓       | ✓      | só se for membro do projeto |

**Áreas** (uma pessoa pode ter várias): Planejamento, Captação, Criação, Atendimento, Tráfego. A área define a bandeja: Captação recebe Preparação e Criação recebe Organização.

**Convite** (`design/Convite.dc.html`, `PrimeiroAcesso.dc.html`, `Acessos.dc.html`)

- Dados: nome, e-mail, perfil, áreas, horas por semana e projeto inicial (opcional).
- Link por e-mail, válido por **7 dias**. Pode ser reenviado (gera link novo), copiado ou cancelado.
- Primeiro acesso em 2 passos: (1) criar senha (mín. 8 caracteres, com letra e número); (2) foto, apelido e WhatsApp opcional. Depois vai para Início.
- Situações: Ativo, Convite enviado, Convite expirado, Desativado.

**Desativar:** bloqueia o login na hora e encerra as sessões. Comentários, horas e histórico continuam com o nome da pessoa. Ao desativar, pergunta para quem vão os criativos em andamento: outra pessoa ou de volta para a bandeja da área. Dá para reativar com o mesmo perfil e áreas.

**Senhas de clientes:** ficam criptografadas no banco (AES-GCM com chave em variável de ambiente) e escondidas na tela. Revelar grava no histórico quem revelou e quando.

## Metas e capacidade

Ficam em Configurações → Metas e regras, editáveis pela Direção.

| Regra                                 | Valor inicial                      |
| ------------------------------------- | ---------------------------------- |
| Pontualidade mínima                   | 90%                                |
| Refação máxima                        | 10%                                |
| Atraso médio máximo                   | 1 dia                              |
| Prazo de produção antes da publicação | 5 dias úteis                       |
| Aviso de contrato vencendo            | 60 dias                            |
| Lembrete ao cliente para aprovar      | 2 dias                             |
| Capacidade por pessoa                 | 40 h/semana (ajustável por pessoa) |
| Alerta de sobrecarga                  | acima de 100%                      |

**Horas estimadas** por passo e por formato (Configurações → Horas estimadas). Alimentam a carga da equipe, os modelos de pauta e os prazos. ToDo, Preparação, Organização e Aprovação não contam (são fila ou tempo do cliente). Valores iniciais estão no seed de `src/lib/fluxo.ts` (`HORAS_PADRAO`). Totais: Reels 9h, Post 4h30, Carrossel 7h15, Stories 2h45, Anúncio 6h.

## Notificações

Chegam pelo sininho e por e-mail, conforme a preferência de cada pessoa. WhatsApp fica para a próxima versão.

| Evento                            | Quem recebe                               |
| --------------------------------- | ----------------------------------------- |
| Menção em comentário              | A pessoa mencionada                       |
| Criativo chegou na bandeja        | Pessoas da área do recebimento            |
| Cliente pediu ajuste              | Responsável pelo criativo                 |
| Criativo atrasado                 | Responsável, no dia seguinte ao prazo     |
| Cliente aprovou                   | Responsável e gestor do projeto           |
| Pedido de liberação               | Direção                                   |
| Liberação decidida                | Quem pediu                                |
| Contrato vencendo                 | Direção                                   |
| Cliente mudou de status           | Direção e gestores                        |
| Cliente pediu novo link do portal | Quem atende o cliente (gestor do projeto) |
| Resumo do dia                     | Quem ativar, às 8h, por e-mail            |

## Lixeira, arquivos e conexão

- **Excluir:** pauta, criativo e projeto vão para a lixeira do projeto. "Desfazer" aparece na hora e "Restaurar" fica disponível por **30 dias**. Depois, um job apaga de vez. Só a Direção pode apagar antes.
- **Arquivos:** limite de **2 GB por arquivo**. O **material bruto** fica na pasta do projeto no **Google Drive** (o sistema guarda o link). As **peças finais e as prévias do portal** ficam no sistema (storage S3). Acima de 2 GB, o sistema orienta a usar a pasta do Drive.
- **Envio em segundo plano:** a pessoa pode sair da tela e o envio continua. Se um arquivo falha, os outros seguem.
- **Sem internet** (principalmente Captação no celular): o que a pessoa faz fica salvo no aparelho e é enviado quando a conexão volta. Uma faixa no topo avisa.

## Estados de tela

Em `design/Estados.dc.html`. Regra de texto: dizer o que aconteceu e qual é o próximo passo.

- **Vazio:** sempre com uma ação (ex.: "+ Novo projeto", "Limpar filtros").
- **Carregando:** esqueleto só se demorar mais de 300 ms.
- **Erro:** "Tentar de novo". Se o erro se repetir, mostrar "Avisar o suporte".
- **Bloqueado:** botões desativados com o motivo escrito ao lado, nunca só cinza.

## Integrações

- **Primeira versão:** só **Google Drive** (pasta por projeto, material bruto).
- **Próxima versão:** Instagram/Meta (agendar e publicar), WhatsApp (portal e lembretes), Google Agenda. Em Configurações elas aparecem como "Próxima versão".
