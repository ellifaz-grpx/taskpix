# Telas e rotas

O arquivo de design de cada tela fica em `design/` (ver `design/LEIA.md`). A versão celular de cada tela tem o prefixo `M-`.

| Tela                                           | Rota                                                                      | Design (computador)                                       | Design (celular)                                      | Etapa                        |
| ---------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------- | ---------------------------- |
| Login                                          | `/entrar`                                                                 | `Login`                                                   | `M-Login`                                             | 1                            |
| Primeiro acesso (convite)                      | `/convite/[token]`                                                        | `PrimeiroAcesso`                                          | —                                                     | 1                            |
| Acessos da equipe                              | `/equipe/acessos`                                                         | `Acessos`                                                 | —                                                     | 1                            |
| Convidar pessoa (modal)                        | `/equipe/acessos?convidar=1`                                              | `Convite`                                                 | —                                                     | 1                            |
| Layout: menu lateral + barra superior          | `app/(app)/layout.tsx`                                                    | `Navegacao`, `Topo`, `Notificacoes`                       | `MTabs`, `MTopo`, `M-Mais`                            | 0                            |
| Clientes                                       | `/clientes`                                                               | `Clientes`                                                | `M-Clientes`                                          | 2                            |
| Cadastro do cliente                            | `/clientes/novo`, `/clientes/[id]`                                        | `Cliente`                                                 | `M-Cliente`                                           | 2                            |
| Portfólio geral                                | `/projetos`                                                               | `Projetos`                                                | `M-Projetos`                                          | 2                            |
| Portfólio do cliente                           | `/clientes/[id]/projetos`                                                 | `Projetos-Cliente`                                        | `M-Projetos`                                          | 2                            |
| Projeto                                        | `/projetos/[id]`                                                          | `Projeto`                                                 | `M-Projeto`                                           | 2                            |
| Pautas (kanban por fase, uma pauta por cartão) | `/pautas`                                                                 | `Tarefas-Kanban`                                          | `M-Pautas`                                            | 3                            |
| Criativos (lista e kanban por passo)           | `/criativos?vista=kanban\|lista&escopo=todos\|minha-pauta\|minha-bandeja` | `Tarefas`, `Tarefas-Kanban`                               | `M-Pautas`                                            | 3                            |
| Pauta                                          | `/pautas/[id]`                                                            | `Painel`                                                  | `M-Pauta`                                             | 3                            |
| Criativo                                       | `/criativos/[id]`                                                         | `Criativo` (Reels), `Criativo-Feed`, `Criativo-Carrossel` | `M-Criativo`                                          | 3                            |
| Ok da Direção                                  | modal na pauta e na notificação                                           | `Liberacao`                                               | —                                                     | 3                            |
| Portal do cliente                              | `/p/[token]` (público)                                                    | `Portal`                                                  | `Portal-Celular`                                      | 4                            |
| Início (meu dia)                               | `/`                                                                       | `Inicio`                                                  | `M-Inicio`                                            | 5                            |
| Notificações                                   | sininho + `/notificacoes`                                                 | `Notificacoes`                                            | `M-Notificacoes`                                      | 5                            |
| Busca                                          | barra superior + `/busca?q=`                                              | `Topo`                                                    | `M-Busca`                                             | 5                            |
| Calendário editorial                           | `/calendario?vista=mes\|semana`                                           | `Calendario`                                              | `M-Calendario`                                        | 6                            |
| Equipe e capacidade                            | `/equipe`                                                                 | `Equipe`                                                  | `M-Equipe`                                            | 6                            |
| Modelos de pauta                               | `/modelos`                                                                | `Modelos`                                                 | `M-Modelos`                                           | 6                            |
| Indicadores                                    | `/indicadores`                                                            | `Indicadores`                                             | `M-Indicadores`                                       | 6                            |
| Configurações                                  | `/configuracoes/[secao]`                                                  | `Configuracoes`                                           | `M-Configuracoes`                                     | 6 (Equipe e Metas já na 1–2) |
| Captação em campo (celular)                    | `/campo`, `/campo/[criativoId]`, `/campo/[criativoId]/enviar`             | —                                                         | `Captacao-Hoje`, `Captacao-Roteiro`, `Captacao-Envio` | 6                            |
| Estados (vazio, erro, carregando, exclusão)    | componentes compartilhados                                                | `Estados`                                                 | —                                                     | 0 e em todas                 |

## Grupos de rota sugeridos

```
app/
  (publico)/entrar, (publico)/convite/[token]
  (portal)/p/[token]            ← sem sessão, layout próprio do cliente
  (app)/layout.tsx              ← exige sessão + membro ativo
  (app)/page.tsx                ← Início
  (app)/pautas, criativos, projetos, clientes, calendario, equipe, modelos, indicadores, configuracoes
  (app)/campo                   ← layout celular de captação
```
