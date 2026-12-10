# Modelo de dados

O rascunho está em `src/db/schema.ts`. Este arquivo explica as decisões. Revise e ajuste na Etapa 0, antes da primeira migration.

## Mapa

```
cliente ─┬─ cliente_contato
         ├─ cliente_status_historico
         ├─ contrato ── arquivo (contrato, aditivo)
         └─ projeto ─┬─ projeto_membro ── membro
                     ├─ projeto_acesso ── acesso_revelado
                     └─ pauta ─┬─ liberacao
                               ├─ portal_link ── portal_decisao
                               ├─ comentario, arquivo (conteúdo, documentos, referências)
                               └─ criativo ─┬─ criativo_transicao
                                            ├─ versao ── arquivo (peça final, prévia), portal_decisao
                                            ├─ comentario (com âncora)
                                            └─ registro_horas

user (better-auth) ── membro ── convite, notificacao, preferencia_notificacao
configuracao, lista, horas_estimadas, auditoria
```

## Decisões

- **`user` e `membro` separados.** `user`, `session` e `account` são do better-auth (geradas pela CLI dele). `membro` guarda o que é da Girapix: perfil, áreas, horas, ativo. Desativar = `membro.ativo = false` + revogar sessões no better-auth.
- **O status do criativo é o passo.** Um enum único (`status_criativo`) com os 13 passos + `concluido`. A fase é derivada em `src/lib/fluxo.ts` e não é gravada. Se a Girapix quiser editar o fluxo em Configurações no futuro, troca-se o enum por tabela. Na primeira versão o fluxo é fixo (a tela de Configurações → Fluxo pode mostrar, sem editar).
- **Fase da pauta não é gravada:** é calculada pela fase mais atrasada dos criativos.
- **Bandeja = consulta:** criativos com status `preparacao` ou `organizacao`, filtrados pelas áreas do membro. Não existe tabela de bandeja.
- **`criativo_transicao` é a base dos indicadores.** Pontualidade, refação (transições `ajuste_cliente`), atraso e a aba Histórico saem dela. Toda mudança de status passa por uma única função de servidor que grava a transição na mesma transação.
- **Pauta de cliente Inadimplente** nasce com `status = aguardando_direcao` (exceto se criada pela Direção). Ao liberar, vira `ativa`.
- **Portal:** o token vai no link, e no banco só fica o `token_hash` (SHA-256). A decisão é por **versão**: reenviar após ajuste cria `versao` nova.
- **Arquivos num lugar só** (`arquivo`), com colunas de dono opcionais. Validar no código que exatamente uma está preenchida (ou trocar por check constraint).
- **Senhas de clientes:** `projeto_acesso.senha_cifrada` com AES-256-GCM, chave em `ACESSOS_CHAVE` (env). Nunca devolver a senha na listagem, só numa action "revelar", que grava `acesso_revelado`.
- **Valores financeiros** (`cliente.valor_em_aberto`, `contrato.valor_mensal`) só são lidos em consultas da Direção. Não incluir esses campos em selects genéricos.
- **Configuração chave → valor** para as metas, com estas chaves iniciais:
  - `meta.pontualidade = 90`
  - `meta.refacao = 10`
  - `meta.atraso_medio_dias = 1`
  - `prazo.producao_dias_uteis = 5`
  - `aviso.contrato_dias = 60`
  - `portal.lembrete_dias = 2`
  - `portal.validade_dias = 30`
  - `convite.validade_dias = 7`
  - `lixeira.dias = 30`
  - `capacidade.alerta_pct = 100`
  - `saude.risco_pontualidade = 70`
  - `saude.risco_atraso_dias = 3`

## Seed

O seed deve ter os dados usados nas telas, para comparar o resultado com o design:

- **Clientes:** Educação Sul Brasil, Móveis Serra (Bloqueado), Clínica Vitta (Inadimplente) e mais 3 Ativos.
- **Pessoas:** Débora Girardi (Direção), Marcos Prado (Gestor), Ursula Reis (Criação), Carla Souza e Bruno Lima (Captação).
- **Conteúdo:** projetos e pautas com criativos espalhados por todos os passos.
- **Configurações:** listas, `horas_estimadas` (de `HORAS_PADRAO`) e `configuracao`.
