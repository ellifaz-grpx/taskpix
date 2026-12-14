# Girapix · Sistema de operação da agência

Regras, modelo de dados e ordem de construção estão em `CLAUDE.md` e `docs/`.

## Rodar localmente

Precisa de Node 22, pnpm 10 e Docker.

```bash
cp .env.example .env          # preencha BETTER_AUTH_SECRET e ACESSOS_CHAVE (openssl rand -base64 32)
docker compose up -d          # Postgres em localhost:5432
pnpm install
pnpm db:migrate               # aplica as migrations
pnpm db:seed                  # dados das telas (APAGA tudo). Senha de todos: girapix2026
pnpm dev                      # http://localhost:3000
pnpm worker                   # em outro terminal: fila de e-mails e jobs agendados
```

Sem `SMTP_PASS` no `.env`, os e-mails (convite, nova senha, link de acesso) não são enviados: aparecem no terminal do worker, com o link.

Testes de integração usam um banco separado (`TEST_DATABASE_URL`, ex.: `createdb girapix_teste`). Sem essa variável, `pnpm test` roda só os testes de regra.

Pessoas do seed: `debora@` (Direção), `marcos@` (Gestor), `ursula@`, `carla@`, `bruno@` (Colaboradores), todas `@girapix.com.br`.

Para criar a primeira pessoa da Direção num banco limpo:

```bash
pnpm criar-direcao --nome "Nome Sobrenome" --email pessoa@girapix.com.br
```

## Comandos

| Comando                     | O que faz                                           |
| --------------------------- | --------------------------------------------------- |
| `pnpm lint` / `pnpm format` | Biome (checar / corrigir)                           |
| `pnpm typecheck`            | TypeScript                                          |
| `pnpm test`                 | Vitest (regras de `src/lib`)                        |
| `pnpm db:generate`          | Gera migration a partir de `src/db/schema.ts`       |
| `pnpm build`                | Build do Next (standalone) e dos scripts em `dist/` |

## Produção (Coolify)

O `Dockerfile` gera a imagem: ao subir (`iniciar.sh`), aplica as migrations pendentes, sobe o worker do pg-boss e inicia o Next na porta 3000. Variáveis de ambiente em `.env.example`. A primeira pessoa da Direção é criada com `node dist/criar-direcao.mjs --nome ... --email ...` no terminal do container. Passo a passo em `docs/06-no-ar.md`.

## Arquivos (Cloudflare R2)

Contratos, documentos e peças ficam no bucket do R2 (variáveis `S3_*`). O navegador envia direto para o R2, então o bucket precisa desta regra de CORS (R2 → bucket → Settings → CORS Policy), trocando o domínio de produção:

```json
[
	{
		"AllowedOrigins": ["http://localhost:3000", "https://SEU-DOMINIO"],
		"AllowedMethods": ["PUT", "GET"],
		"AllowedHeaders": ["content-type"],
		"MaxAgeSeconds": 3600
	}
]
```

Sem as variáveis `S3_*`, em desenvolvimento os arquivos vão para `.armazenamento/`.
