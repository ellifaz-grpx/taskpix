# Girapix · Sistema de operação da agência

Sistema interno da Girapix (agência de marketing) para tirar a operação do WhatsApp e das planilhas. Ele cobre o ciclo inteiro: cliente → projeto → pauta → criativo → aprovação do cliente → publicação.

Deploy: Docker + Coolify em **feito.girapix.com**.

## Onde está cada coisa

| Arquivo                         | O que tem                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `docs/01-dominio.md`            | **Regras de negócio.** Fluxo de fases e passos, status de cliente, portal, permissões, metas. É a fonte da verdade. |
| `docs/02-modelo-de-dados.md`    | Entidades, relações e decisões de modelagem                                                                         |
| `src/db/schema.ts`              | Rascunho do schema Drizzle. Ponto de partida, não é definitivo                                                      |
| `src/lib/fluxo.ts`              | Fases, passos e regras de avanço, já em código                                                                      |
| `docs/03-telas-e-rotas.md`      | Cada tela do design, sua rota e o arquivo de referência                                                             |
| `docs/04-etapas.md`             | **Ordem de construção**, com critérios de pronto por etapa                                                          |
| `docs/05-jobs-e-integracoes.md` | Jobs do pg-boss, e-mail, Google Drive, armazenamento                                                                |
| `design/*.dc.html`              | Telas desenhadas (referência visual). Ver `design/LEIA.md`                                                          |

Documento original de regras (vivo, com comentários): https://claude.ai/artifact/GkVjWSqUknnePAnAiNqY1x
Canvas navegável com todas as telas: https://claude.ai/artifact/NyqUy4xkwNbpiXxJw1rMmK

## Stack (já definida, não trocar)

- **Next.js 16.5**: App Router, React Server Components, Turbopack, `output: "standalone"`
- **React 19.3**, **TypeScript 5** (strict)
- **Tailwind CSS v4 + shadcn/ui**, lucide-react, @dnd-kit (kanban), react-hook-form + zod v4
- **PostgreSQL** (`pg`) + **Drizzle ORM** com `casing: "snake_case"`
- **better-auth 1.7** (e-mail + senha, sem cadastro aberto: só por convite)
- **pg-boss 12** (jobs agendados e fila), **nodemailer** via SMTP do Resend
- pnpm, Biome, esbuild (scripts de servidor → `dist/*.mjs`), Docker multi-stage

> Next.js 16.5 tem APIs diferentes das versões antigas (ex.: `middleware` agora é `src/proxy.ts`). Antes de usar uma API do Next, leia o guia em `node_modules/next/dist/docs/` (ver `AGENTS.md`).

## Convenções

- **O domínio fica em português**, igual às telas e ao time: `cliente`, `projeto`, `pauta`, `criativo`, `passo`, `bandeja`. Código técnico (utils, hooks) pode ficar em inglês.
- Toda a interface é em **pt-BR**. Datas no formato `10 dez`, `10/12/2026`. Fuso `America/Sao_Paulo`. Moeda em `R$ 4.800`.
- Para mutações, use **Server Actions** com validação zod no servidor. A permissão é checada no servidor sempre, nunca só escondendo o botão.
- A regra de negócio fica em `src/lib/*` (funções puras e testáveis). Componentes não decidem regra.
- **Nada é apagado de verdade.** Pauta, criativo e projeto têm `excluido_em`, ficam 30 dias na lixeira e um job purga depois. Pessoa é **desativada**, nunca apagada.
- Toda mudança de passo, status de cliente, liberação e revelação de senha grava **histórico** (quem, quando, de → para).
- **Responsivo desde o início.** Existe versão celular de todas as telas internas (`design/M-*.dc.html`). No celular a navegação é por abas embaixo.
- Cores de fase são tokens: Planejamento azul `#1E40AF/#EFF6FF`, Captação laranja `#9A3412/#FFF7ED`, Criação roxo `#5B21B6/#F5F3FF`, Entrega verde-azulado `#115E59/#F0FDFA`. Destaque `#0F766E`, fundo `#F7F7F5`, cartões brancos com borda `#ECEBE8` e raio 16.
- Fonte Inter. Estilo minimalista, sem sombras pesadas.

## Como trabalhar neste projeto

1. Siga `docs/04-etapas.md` **na ordem**. Não comece uma etapa sem a anterior passar nos critérios de pronto.
2. Antes de cada etapa, leia as seções do `docs/01-dominio.md` e os arquivos de design listados nela.
3. Se uma regra não estiver escrita, **pergunte** em vez de inventar. Se precisar decidir algo pequeno, decida, registre em `docs/decisoes.md` e siga.
4. Ao fim de cada etapa: `pnpm biome check`, `pnpm tsc --noEmit`, migrations geradas e aplicadas, seed atualizado e um resumo do que ficou pronto e do que ficou de fora.

## Decisões ainda em aberto (perguntar antes de implementar)

- **Armazenamento das peças finais e prévias** (até 2 GB por arquivo): precisa de um storage compatível com S3, como MinIO no Coolify, Cloudflare R2 ou AWS S3. Upload direto do navegador com URL pré-assinada multipart. Não passar arquivo grande pelo servidor Next.
- **Conta Google do Drive:** qual conta ou Workspace da Girapix e qual pasta raiz.
- **Transcodificação de vídeo para prévia no portal:** se vale gerar versão leve (ffmpeg num job) ou servir o original.
