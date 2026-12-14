# Colocar no ar: pauta.girapix.com

Servidor e domínio na Hostinger; o app roda no Coolify, dentro de uma VPS. Ordem dos passos:

## 1. VPS com Coolify (Hostinger)

- Precisa ser **VPS** (KVM 2 ou maior: 2 vCPU, 8 GB). Hospedagem compartilhada não roda o worker nem o Postgres.
- Hostinger → VPS → **Sistema operacional** → modelo **Ubuntu com Coolify**. Se a VPS já tem outro sistema, instale pelo terminal:
  `curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash`
- Abra `http://IP-DA-VPS:8000` e crie a conta de administrador do Coolify.

## 2. DNS (Hostinger → Domínios → girapix.com → DNS)

| Tipo | Nome  | Aponta para | TTL |
| ---- | ----- | ----------- | --- |
| A    | pauta | IP da VPS   | 300 |

## 3. Banco (Coolify)

- **+ New → Database → PostgreSQL 17**, nome `taskpix-db`. Não expor publicamente.
- Copie a **Postgres URL (internal)**: vira `DATABASE_URL`.
- Backups: aba **Backups**, todo dia às 3h. De preferência para um bucket do R2 (S3) separado do de arquivos.

## 4. App (Coolify)

- **+ New → Private Repository (with GitHub App)** → instalar o app do Coolify no GitHub, com acesso só a `ellifaz-grpx/taskpix`.
- Branch `main`, **Build Pack: Dockerfile**, porta **3000**.
- Domínio: `https://pauta.girapix.com` (o Coolify gera o certificado sozinho).
- Deploy automático a cada push na `main`: ligado.
- Variáveis (aba **Environment Variables**):

| Variável                                                     | Valor                                                                                                                  |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                               | a URL interna do passo 3                                                                                               |
| `BETTER_AUTH_URL`                                            | `https://pauta.girapix.com`                                                                                            |
| `BETTER_AUTH_SECRET`                                         | nova, gerada com `openssl rand -base64 32` (não reaproveitar a do Mac)                                                 |
| `ACESSOS_CHAVE`                                              | nova, gerada com `openssl rand -base64 32`. **Guardar num cofre**: sem ela as senhas de clientes salvas não abrem mais |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | as do R2 (de preferência um bucket só de produção)                                                                     |
| `S3_REGION`                                                  | `auto`                                                                                                                 |
| `SMTP_HOST`                                                  | `smtp.resend.com`                                                                                                      |
| `SMTP_PORT`                                                  | `465`                                                                                                                  |
| `SMTP_USER`                                                  | `resend`                                                                                                               |
| `SMTP_PASS`                                                  | a chave da API do Resend                                                                                               |
| `EMAIL_REMETENTE`                                            | `Girapix <sistema@girapix.com>`                                                                                        |

## 5. R2 (Cloudflare)

Bucket → Settings → CORS Policy: incluir `https://pauta.girapix.com` em `AllowedOrigins` (modelo no README).

## 6. E-mail (Resend)

Resend → Domains → adicionar `girapix.com` e criar, no DNS da Hostinger, os registros que ele mostrar (MX, TXT de SPF e DKIM). Sem isso, convites, "esqueci a senha" e avisos por e-mail não saem.

## 7. Primeiro acesso

1. Deploy. O container aplica as migrations sozinho e sobe o worker.
2. Coolify → app → **Terminal**:
   `node dist/criar-direcao.mjs --nome "Ellifaz Siqueira" --email ellifaz@girapix.com` (a senha é pedida ali).
3. Entrar em `https://pauta.girapix.com` e convidar a equipe em **Equipe**.

Nunca rodar `db:seed` em produção: ele apaga o banco e cria dados de exemplo.
