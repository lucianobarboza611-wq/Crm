# CRM de Vendas — versão completa para o Render (com banco de dados)

CRM de vendas completo, igual ao CRM do Muse, mas standalone para rodar no Render
com **PostgreSQL de verdade** — os clientes, oportunidades e metas cadastrados
**não somem** quando o servidor dorme ou reinicia.

## O que tem dentro

- **Login por usuário** (sessão com cookie). Usuário inicial: `luciano` / senha `luciano12`
  (a senha fica guardada com hash bcrypt; dá para trocar pelas variáveis `USUARIO` / `SENHA` no Render).
- **Dashboard** — Visão geral das vendas, pipeline aberto, clientes em prospecção,
  vendas ganhas + comissão do vendedor, clientes/oportunidades, metas para bater,
  prospecção por etapa.
- **Funil** — 6 etapas (Novo Lead, Contato, Proposta, Negociação, Ganho, Perdido),
  mudança de etapa no cartão e botão “Não deu certo” com motivo.
- **Clientes** — cadastro com **consulta de CNPJ (BrasilAPI, gratuita, sem chave)**:
  preenche sozinho razão social, nome fantasia, situação, porte, CNAE principal
  (código + descrição) e CNAEs secundários, endereço completo, CEP, cidade/UF,
  telefone, e-mail e data de início. Botões “Ver no mapa”, “Traçar rota”
  (Google Maps) e “Chamar no WhatsApp”.
- **Oportunidades** — sistema Softcom / Softrio / Digisat, valor de aquisição +
  mensalidade × meses de contrato, parcelamento, **comissão do vendedor (padrão
  1,5%, editável por oportunidade, calculada sobre o valor total do contrato)**,
  **migração Softcom → Softcomshop (reforma tributária)** com status
  Pendente / Agendada / Em andamento / Concluída.
- **Contadores parceiros** — cadastro com consulta de CNPJ e vínculo cliente ↔
  contador nos dois sentidos.
- **Produtos, Tarefas (follow-ups), Agenda (visitas com rota no Maps)**,
  **Mensagens** (textos prontos para WhatsApp gerados dos dados reais:
  migração pendente, proposta em aberto, follow-up atrasado, venda ganha) e
  **Metas** (progresso calculado dos dados reais, selo “✓ Meta batida”).

## Dados iniciais (já vêm no banco)

- Leide Gourmet — CNPJ 34.142.195/0001-26, Cabrobó/PE (Cliente)
- CDC Tecnologia LTDA — CNPJ 17.032.974/0001-50 (Lead)
- Oportunidade: Migração Softcom → Softcomshop — Leide Gourmet, R$ 400, etapa Contato, migração Pendente
- CONAE Contabilidade — CNPJ 59.230.588/0001-12, Daiana Ramos, Cabrobó/PE
- Produtos Softcom, Softrio e Digisat

## Como colocar no ar (GitHub + Render)

1. **Crie um repositório novo no GitHub** (ex.: `crm-completo`) — pode ser público
   ou privado, como preferir.
2. **Suba os 5 arquivos** desta pasta na raiz do repositório (sem pasta dentro):
   `server.js`, `package.json`, `Dockerfile`, `render.yaml`, `README.md`.
   Dica: descompacte o zip no app Arquivos do iPhone e suba pelo Safari, não
   pelo app do GitHub.
3. **No Render** (https://dashboard.render.com):
   - New + → **Blueprint** → escolha o repositório → Apply.
   - O `render.yaml` cria sozinho o serviço web `crm-de-vendas` e o banco
     `crm-db` (Postgres gratuito), já ligando os dois pela `DATABASE_URL`.
   - Aguarde o deploy terminar (alguns minutos na primeira vez).
4. **Abra o endereço** que o Render mostrar (ex.: `crm-de-vendas.onrender.com`)
   e entre com `luciano` / `luciano12`.
   - Na primeira vez o serviço gratuito pode demorar ~1 minuto para acordar.
   - Se der erro, veja os Logs no Render e confira: o `Dockerfile` tem que
     se chamar exatamente `Dockerfile` (D maiúsculo) e o Start Command é
     `npm start`.

## Observações importantes

- **Banco de dados:** as tabelas são criadas sozinhas na primeira inicialização
  (`CREATE TABLE IF NOT EXISTS`) — não precisa rodar SQL manualmente.
- **Plano gratuito do Render:** o banco Postgres gratuito expira em 30 dias
  (regra do Render). Para uso definitivo, vale migrar o banco para um plano
  pago barato ou outro Postgres (ex.: Neon/Supabase gratuito) e trocar só a
  `DATABASE_URL`.
- **Sem `DATABASE_URL`** (teste local): o app sobe em modo memória e avisa no
  log — funciona para testar, mas os dados se perdem ao reiniciar.
- **Senha:** troque a senha inicial depois do primeiro acesso (por enquanto,
  alterando `SENHA` no Render e fazendo redeploy; uma tela de troca de senha
  pode ser adicionada depois).

## Rodar local (opcional)

```bash
npm install
# com Postgres local:
DATABASE_URL=postgres://usuario:senha@localhost:5432/crm node server.js
# sem banco (modo memória, só para testar):
node server.js
```

Depois abra http://localhost:10000 e entre com `luciano` / `luciano12`.
