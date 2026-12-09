// CRM de Vendas — Dashboard igual ao do Muse
const express = require('express');
const app = express();
app.use(express.urlencoded({ extended: true }));
const USUARIO = process.env.USUARIO || 'luciano';
const SENHA = process.env.SENHA || 'teste123';

const loginPage = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRM de Vendas</title>
<style>body{font-family:Arial,sans-serif;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}form{background:#1e293b;padding:24px;border-radius:16px;width:320px}input,button{width:100%;padding:12px;margin-top:10px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#fff;box-sizing:border-box}button{background:#2dd4bf;border:0;font-weight:bold;color:#042f2e;cursor:pointer}</style></head>
<body><form method="POST" action="/login"><h2>CRM de Vendas</h2><p>Login</p><input name="usuario" placeholder="Usuário" required><input name="senha" type="password" placeholder="Senha" required><button>Entrar</button></form></body></html>`;

const dashboard = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRM de Vendas</title>
<style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;background:#0b1220;color:#fff;margin:0;padding:20px 16px 90px}.top{color:#2dd4bf;font-weight:bold;letter-spacing:1px;font-size:14px}.novo{float:right;background:#2dd4bf;color:#042f2e;border:0;border-radius:999px;padding:12px 22px;font-weight:bold;font-size:16px;cursor:pointer}h1{font-size:36px;line-height:1.1;margin:8px 0}.sub{color:#94a3b8;font-size:17px;margin:0 0 20px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.kpi{background:#111c33;border:1px solid #334155;border-radius:20px;padding:18px}.kpi.teal{background:#2dd4bf;color:#042f2e;border:0}.kpi .label{font-weight:bold;font-size:15px;text-transform:uppercase;letter-spacing:.5px}.kpi .num{font-size:32px;font-weight:bold;margin:14px 0 6px}.kpi .desc{font-size:15px;color:#94a3b8}.kpi.teal .desc{color:#065f46}.box{background:#111c33;border:1px solid #334155;border-radius:20px;padding:18px;margin-top:14px}.box h2{margin:0;font-size:21px}.box .link{float:right;color:#2dd4bf;font-weight:bold}.box p{color:#94a3b8;line-height:1.5}.nav{position:fixed;left:0;right:0;bottom:0;background:#0b1220;border-top:1px solid #1e293b;display:flex;justify-content:space-around;padding:10px 4px;font-size:12px;color:#94a3b8}.nav b{color:#2dd4bf;display:block;text-align:center;font-size:20px}.nav span{position:relative}.badge{position:absolute;top:-8px;right:-10px;background:#f59e0b;color:#111;border-radius:50%;width:18px;height:18px;font-size:11px;display:flex;align-items:center;justify-content:center}</style></head>
<body><div class="top">CRM DE VENDAS</div><button class="novo">+ Novo</button><h1>Visão geral das<br>vendas</h1><p class="sub">1 oportunidades abertas •<br>R$ 400,00 em aberto</p>
<div class="grid">
<div class="kpi"><div class="label">$ Pipeline<br>aberto</div><div class="num">R$ 400,00</div><div class="desc">1 oportunidades</div></div>
<div class="kpi"><div class="label">◎ Clientes em<br>prospecção</div><div class="num">1</div><div class="desc">Contato: 1</div></div>
<div class="kpi teal"><div class="label">↗ Vendas<br>ganhas</div><div class="num">R$ 0,00</div><div class="desc">0 fechadas • Comissão do vendedor: R$ 0,00</div></div>
<div class="kpi"><div class="label">👥 Clientes /<br>oportunidades</div><div class="num">2</div><div class="desc">1 oportunidades • 0% conversão</div></div>
</div>
<div class="box"><span class="link">Ver metas →</span><h2>◎ Metas para bater</h2><p>Nenhuma meta definida ainda. Defina uma meta de vendas, valor ou clientes na aba Metas e acompanhe o progresso aqui.</p></div>
<div class="box"><span class="link">Ver funil →</span><h2>Prospecção — clientes por etapa</h2><p>Contato: 1 — Leide Gourmet (Migração Softcom → Softcomshop, R$ 400,00)</p></div>
<div class="nav"><div><b>▦</b>Dashboard</div><div><span><b>◧</b><i class="badge">1</i></span>Funil</div><div><span><b>👥</b><i class="badge">2</i></span>Clientes</div><div><b>◎</b>Metas</div><div><b>▣</b>Tarefas</div><div><span><b>▦</b><i class="badge">1</i></span>Agenda</div><div><b>⬡</b>Produtos</div><div><span><b>▤</b><i class="badge">1</i></span>Contadores</div><div><span><b>✉</b><i class="badge">1</i></span>Mensagens</div></div>
</body></html>`;

app.get('/', (req, res) => res.send(loginPage));
app.post('/login', (req, res) => {
  if (req.body.usuario === USUARIO && req.body.senha === SENHA) res.send(dashboard);
  else res.send('Usuário ou senha errados. <a href="/">Voltar</a>');
});
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log('CRM rodando na porta ' + PORT));
