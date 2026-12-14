# Jobs, e-mail e integrações

## pg-boss

Rodar o worker num processo separado (`dist/worker.mjs`, gerado pelo esbuild), no mesmo container ou num serviço à parte no Coolify. Horários em `America/Sao_Paulo`.

| Job                  | Quando          | O que faz                                                                                                                                                   |
| -------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email.enviar`       | fila            | Envia um e-mail (nodemailer/Resend), com retry e backoff                                                                                                    |
| `convite.expirar`    | diário 03:00    | Convites pendentes vencidos passam a aparecer como "Convite expirado" (status derivado de `expira_em`)                                                      |
| `portal.lembrete`    | diário 09:00    | Links ativos com criativos pendentes há ≥ `portal.lembrete_dias` e sem lembrete desde então: manda e-mail ao contato principal e grava `ultimo_lembrete_em` |
| `criativo.atrasos`   | diário 08:00    | Criativos com prazo de ontem e não concluídos: notifica o responsável                                                                                       |
| `contrato.vencendo`  | diário 08:00    | Contratos que vencem em ≤ 60 dias: notifica a Direção (uma vez por marco: 60, 30, 7 dias)                                                                   |
| `resumo.dia`         | diário 08:00    | E-mail com o dia de quem ativou a preferência                                                                                                               |
| `lixeira.purgar`     | diário 04:00    | Apaga de vez o que está com `excluido_em` há mais de 30 dias, incluindo os arquivos do storage                                                              |
| `drive.sincronizar`  | a cada minuto   | Cria as pastas do Drive (cliente › projeto › pauta › criativo), preenche "Pasta no Drive" e acompanha renomeações. Só com `GOOGLE_DRIVE_CREDENCIAIS`        |
| `notificacao.fanout` | fila            | Recebe um evento de domínio e cria as notificações e os e-mails conforme as preferências                                                                    |
| `previa.gerar`       | fila (opcional) | Gera prévia leve de vídeo e imagem para o portal (ffmpeg/sharp). Decisão em aberto                                                                          |

Padrão: a regra de negócio emite um evento (`emitir("ajuste_cliente", {...})`) dentro da transação, e o `notificacao.fanout` decide quem recebe. Assim a regra de "quem recebe o quê" fica num lugar só.

## E-mail

Usar nodemailer com SMTP do Resend. Os modelos de e-mail são em pt-BR, simples, com o logo da Girapix e um botão:

- convite
- novo link do portal
- lembrete de aprovação
- notificação genérica
- resumo do dia

O remetente é definido em env (`EMAIL_REMETENTE`).

## Armazenamento de arquivos (decisão em aberto)

- Peças finais e prévias: storage compatível com S3, com upload **direto do navegador** por URL pré-assinada multipart (até 2 GB). Download por URL assinada de curta duração.
- Material bruto: Google Drive. Na primeira etapa o sistema guarda só o link. A integração automática fica na Etapa 6.
- Env sugerida: `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`.

## Google Drive (Etapa 6)

- Conta de serviço do Google Cloud, participante (Administrador de conteúdo) de um **Drive compartilhado** da Girapix. Sem biblioteca: `lib/drive.ts` assina o JWT e chama a API v3.
- Job `drive.sincronizar` (worker, a cada minuto): cria as pastas `Cliente › Projeto › Pauta › Criativo` do que ainda não tem, guarda em `pasta_drive` e preenche `drive_url` só quando está vazio. Link colado à mão para uma pasta acessível é adotado; renomeou no sistema, renomeia a pasta. Até 60 pastas novas por rodada.
- Env: `GOOGLE_DRIVE_CREDENCIAIS` (JSON da chave, puro ou base64) e, opcional, `GOOGLE_DRIVE_ID`.
- Material bruto da captação (/campo): quando o criativo já tem pasta, o celular envia direto para ela (sessão resumable aberta pelo servidor). Sem pasta, vai para o R2.

## Variáveis de ambiente

```
DATABASE_URL=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=https://feito.girapix.com
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASS=
EMAIL_REMETENTE="Girapix <sistema@girapix.com.br>"
ACESSOS_CHAVE=            # 32 bytes base64, para cifrar senhas de clientes
S3_ENDPOINT= S3_BUCKET= S3_ACCESS_KEY= S3_SECRET_KEY= S3_REGION=
```
