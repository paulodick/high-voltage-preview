# Painel da High Voltage — subir peças e publicar no site

Abra `https://SEU-SITE/admin/`, entre com usuário e senha, toque em **+ Nova peça**, envie as fotos, preencha os dados e **Publicar no site**. Em 1 a 2 minutos a peça aparece no catálogo, na ficha própria, nos filtros e nos contadores. Também dá para **editar**, **marcar como vendida** (sai do site) e **excluir**.

## Como funciona
1. O painel (`admin/`) reduz as fotos no próprio navegador e envia para a API (`servidor/`).
2. A API confere a senha e grava **um commit** no GitHub com as fotos e `data/produtos.json`.
3. O GitHub Actions (`.github/workflows/publicar-site.yml`) roda `scripts/build-site.mjs`, que gera `produto/<peça>.html`, o card do `catalogo.html`, filtros, contagens e os números da home.
4. O site (GitHub Pages) republica sozinho.

As 32 peças originais continuam como HTML estático, não são alteradas e entram nas contagens. Só as peças criadas pelo painel são geradas/removidas pelo script.

## Colocar no ar (uma vez)
1. **Token do GitHub**: Settings → Developer settings → Fine-grained tokens → repositório `paulodick/high-voltage-preview`, permissão **Contents: Read and write**. Guarde o token.
2. **API no Render**: New → Blueprint (ou Web Service) apontando para este repositório, pasta `servidor`. Preencha as variáveis:
   - `ADMIN_USUARIO` e `ADMIN_SENHA` (a senha da loja; use uma forte)
   - `GITHUB_TOKEN` (o token do passo 1)
   - `ORIGENS_PERMITIDAS` (endereço do site, ex.: `https://paulodick.github.io`)
   - `JWT_SEGREDO` é gerada automaticamente; `GITHUB_REPO` e `GITHUB_BRANCH` já vêm preenchidas.
3. Edite `admin/config.js` com o endereço da API do Render (`https://....onrender.com`) e faça commit.
4. Em Settings → Actions → General, permita **Read and write permissions** para o workflow.

## Enviar orçamento por e-mail (Brevo)
O botão **Enviar por e-mail** do painel de orçamentos manda o orçamento (com o PDF anexado) pelo Brevo. A chave do Brevo fica só no servidor (Render), nunca no navegador.

1. No Brevo: crie uma chave de API (SMTP e API → Chaves de API) e valide o remetente (Remetentes e IPs → Remetentes, de preferência com o domínio autenticado em SPF/DKIM, senão cai em spam).
2. No Render (serviço `high-voltage-admin-api` → Environment), crie:
   - `BREVO_API_KEY` — a chave de API do Brevo
   - `BREVO_REMETENTE_EMAIL` — o e-mail validado no Brevo, de onde sai o orçamento
   - `BREVO_REMETENTE_NOME` — opcional (padrão: High Voltage Custom Shop)
   - `BREVO_RESPONDER_PARA` — opcional: e-mail que recebe as respostas do cliente (padrão: o remetente)
3. Na tela de envio, a primeira vez pede o mesmo usuário e senha do painel. Cada destinatário recebe a própria cópia. Limites: 10 destinatários por envio e PDF de até 4 MB (limite do Brevo).

## Rodar/testar localmente
- Gerador: `node scripts/build-site.mjs` (sem peças cadastradas não altera nada).
- API: `cd servidor && npm install && npm test` (usa um GitHub simulado).

## Pontos de atenção
- No plano gratuito do Render a API "dorme"; o primeiro acesso do dia pode levar ~30 s.
- Confirme na primeira publicação real se o GitHub Pages republica após o commit do bot do workflow. Se não republicar, troque `GITHUB_TOKEN` do workflow por um token pessoal no passo `git push`.
- Se editar um arquivo gerado (`produto/<peça>.html` criada pelo painel) à mão, a próxima publicação o sobrescreve: edite pelo painel.
