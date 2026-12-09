// CRM de Vendas — Dashboard, Funil, Clientes e Metas (Render)
const express = require('express');
const app = express();
app.use(express.urlencoded({ extended: true }));
const USUARIO = process.env.USUARIO || 'luciano';
const SENHA = process.env.SENHA || 'luciano12';
let logado = false;

let clientes = [
  { nome: 'Leide Gourmet', cidade: 'Cabrobó/PE', status: 'Cliente', cnpj: '34.142.195/0001-26', endereco: 'Av. João Pires da Silva, 534 — Centro, Cabrobó/PE' },
  { nome: 'CDC Tecnologia LTDA', cidade: 'Cabrobó/PE', status: 'Lead', cnpj: '17.032.974/0001-50', endereco: 'Cabrobó/PE' }
];
let oportunidades = [
  { titulo: 'Migração Softcom → Softcomshop — Leide Gourmet', valor: 400, etapa: 'Contato' }
];
let metas = [];

const css = `*{box-sizing:border-box}body{font-family:Arial,sans-serif;background:#0b1220;color:#fff;margin:0;padding:20px 16px 90px}.top{color:#2dd4bf;font-weight:bold;letter-spacing:1px;font-size:14px}.novo{float:right;background:#2dd4bf;color:#042f2e;border:0;border-radius:999px;padding:12px 22px;font-weight:bold;font-size:16px;cursor:pointer;text-decoration:none}h1{font-size:34px;line-height:1.1;margin:8px 0}.sub{color:#94a3b8;font-size:17px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.kpi{background:#111c33;border:1px solid #334155;border-radius:20px;padding:18px}.kpi.teal{background:#2dd4bf;color:#042f2e;border:0}.kpi .label{font-weight:bold;font-size:14px;text-transform:uppercase}.kpi .num{font-size:30px;font-weight:bold;margin:14px 0 6px}.kpi .desc{font-size:14px;color:#94a3b8}.kpi.teal .desc{color:#065f46}.box{background:#111c33;border:1px solid #334155;border-radius:20px;padding:18px;margin-top:14px}.box h2{margin:0;font-size:20px}.box p{color:#94a3b8;line-height:1.5}table{width:100%;border-collapse:collapse}th,td{padding:10px;text-align:left;border-bottom:1px solid #334155}th{color:#94a3b8}input,select,button{width:100%;padding:12px;margin-top:10px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#fff}button{background:#2dd4bf;border:0;font-weight:bold;color:#042f2e;cursor:pointer}.nav{position:fixed;left:0;right:0;bottom:0;background:#0b1220;border-top:1px solid #1e293b;display:flex;justify-content:space-around;padding:10px 4px;font-size:12px;color:#94a3b8}.nav a{color:#94a3b8;text-decoration:none;text-align:center}.nav a.ativo{color:#2dd4bf}.nav b{display:block;text-align:center;font-size:20px}`;
const nav = (ativo) => `<div class="nav"><a href="/dashboard" class="${ativo==='dash'?'ativo':''}"><b>▦</b>Dashboard</a><a href="/funil" class="${ativo==='funil'?'ativo':''}"><b>◧</b>Funil</a><a href="/clientes" class="${ativo==='clientes'?'ativo':''}"><b>👥</b>Clientes</a><a href="/metas" class="${ativo==='metas'?'ativo':''}"><b>◎</b>Metas</a></div>`;
const page = (ativo, body) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRM de Vendas</title><style>${css}</style></head><body>${body}${nav(ativo)}</body></html>`;

const loginPage = page('', `<div style="max-width:340px;margin:60px auto"><h1>CRM de Vendas</h1><p class="sub">Login</p><form method="POST" action="/login"><input name="usuario" placeholder="Usuário" required><input name="senha" type="password" placeholder="Senha" required><button>Entrar</button></form></div>`);

function dashboard() {
  const aberto = oportunidades.reduce((s, o) => s + o.valor, 0);
  return page('dash', `<div class="top">CRM DE VENDAS</div><a class="novo" href="/clientes">+ Novo</a><h1>Visão geral das<br>vendas</h1><p class="sub">${oportunidades.length} oportunidades abertas •<br>R$ ${aberto.toFixed(2).replace('.', ',')} em aberto</p>
<div class="grid"><div class="kpi"><div class="label">$ Pipeline aberto</div><div class="num">R$ ${aberto.toFixed(2).replace('.', ',')}</div><div class="desc">${oportunidades.length} oportunidades</div></div>
<div class="kpi"><div class="label">◎ Clientes em prospecção</div><div class="num">${oportunidades.length}</div><div class="desc">Contato: ${oportunidades.filter(o=>o.etapa==='Contato').length}</div></div>
<div class="kpi teal"><div class="label">↗ Vendas ganhas</div><div class="num">R$ 0,00</div><div class="desc">0 fechadas • Comissão do vendedor: R$ 0,00</div></div>
<div class="kpi"><div class="label">Clientes / oportunidades</div><div class="num">${clientes.length}</div><div class="desc">${oportunidades.length} oportunidades • 0% conversão</div></div></div>
<div class="box"><h2>◎ Metas para bater</h2><p>${metas.length ? metas.map(m=>`${m.nome}: ${m.atual||0} / ${m.alvo} ${m.tipo}`).join('<br>') : 'Nenhuma meta definida ainda. Defina uma meta de vendas, valor ou clientes na aba Metas e acompanhe o progresso aqui.'}</p></div>
<div class="box"><h2>Prospecção — clientes por etapa</h2><p>${oportunidades.map(o=>`${o.etapa}: ${o.titulo} — R$ ${o.valor.toFixed(2).replace('.', ',')}`).join('<br>')}</p></div>`);
}
function funil() {
  return page('funil', `<h1>Funil de vendas</h1><p class="sub">${oportunidades.length} oportunidades abertas</p><div class="box"><table><tr><th>Oportunidade</th><th>Valor</th><th>Etapa</th></tr>${oportunidades.map(o=>`<tr><td>${o.titulo}</td><td>R$ ${o.valor.toFixed(2).replace('.', ',')}</td><td>${o.etapa}</td></tr>`).join('')}</table></div>`);
}
function clientesPage() {
  const mapa = (c) => { const q = encodeURIComponent(`${c.endereco || ''} ${c.cidade || ''}`); return `<a style="color:#2dd4bf" target="_blank" href="https://www.google.com/maps/search/?api=1&query=${q}">Ver no mapa</a> • <a style="color:#2dd4bf" target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${q}">Traçar rota</a>`; };
  return page('clientes', `<h1>Clientes</h1><p class="sub">${clientes.length} clientes</p><div class="box"><table><tr><th>Cliente</th><th>CNPJ</th><th>Cidade</th><th>Mapa</th></tr>${clientes.map(c=>`<tr><td>${c.nome}<br><small style="color:#94a3b8">${c.status} • ${c.endereco||''}</small></td><td>${c.cnpj||'-'}</td><td>${c.cidade}</td><td>${mapa(c)}</td></tr>`).join('')}</table></div>
<div class="box"><h2>Consultar CNPJ e cadastrar</h2><p>Digite o CNPJ, consulte, e o cadastro vem completo sozinho — depois é só tocar em Cadastrar cliente.</p><input id="cnpj" name="cnpj" placeholder="CNPJ (só números)" inputmode="numeric"><button type="button" onclick="buscarCnpj()" style="background:#334155;color:#fff">Consultar CNPJ</button><div id="resultado"></div>
<form method="POST" action="/clientes/novo"><input id="nome" name="nome" placeholder="Nome do cliente" required><input id="endereco" name="endereco" placeholder="Endereço"><input id="cidade" name="cidade" placeholder="Cidade / UF"><select name="status"><option>Cliente</option><option>Lead</option></select><button>Cadastrar cliente</button></form>
<script>async function buscarCnpj(){const v=document.getElementById('cnpj').value.replace(/\D/g,'');const el=document.getElementById('resultado');if(v.length!==14){el.innerHTML='<p>Digite um CNPJ com 14 dígitos.</p>';return}el.innerHTML='<p>Consultando...</p>';try{const r=await fetch('/api/cnpj/'+v);const d=await r.json();if(d.erro){el.innerHTML='<p>'+d.erro+'</p>';return}document.getElementById('nome').value=d.razao_social||d.nome||'';document.getElementById('cidade').value=(d.cidade||'')+(d.uf?' / '+d.uf:'');document.getElementById('endereco').value=d.endereco||'';el.innerHTML='<p><b>'+(d.razao_social||d.nome||'')+'</b><br>Nome fantasia: '+(d.nome_fantasia||'-')+'<br>CNPJ: '+(d.cnpj||'')+'<br>Situação: '+(d.situacao||'-')+'<br>Porte: '+(d.porte||'-')+'<br>CNAE: '+(d.cnae||'-')+'<br>Endereço: '+(d.endereco||'-')+'<br>CEP: '+(d.cep||'-')+'<br>Telefone: '+(d.telefone||'-')+'<br>E-mail: '+(d.email||'-')+'<br>Início das atividades: '+(d.data_inicio||'-')+'</p>';}catch(e){el.innerHTML='<p>Não consegui consultar o CNPJ agora.</p>'}}</script></div>`);
}
function metasPage() {
  return page('metas', `<h1>Metas</h1><p class="sub">${metas.length} metas definidas</p><div class="box">${metas.length ? metas.map(m=>`<p><b>${m.nome}</b><br>Meta: ${m.alvo} ${m.tipo} • Já fez: ${m.atual||0} • Falta: ${m.alvo-(m.atual||0)}</p>`).join('') : '<p>Nenhuma meta definida ainda.</p>'}</div>
<div class="box"><h2>Nova meta</h2><form method="POST" action="/metas/nova"><input name="nome" placeholder="Nome da meta" required><select name="tipo"><option value="vendas fechadas">Vendas fechadas</option><option value="R$">Valor vendido (R$)</option><option value="novos clientes">Novos clientes</option></select><input name="alvo" type="number" placeholder="Alvo (ex: 10)" required><button>Criar meta</button></form></div>`);
}

app.get('/', (req, res) => res.send(logado ? dashboard() : loginPage));
app.post('/login', (req, res) => { if (req.body.usuario === USUARIO && req.body.senha === SENHA) { logado = true; res.redirect('/dashboard'); } else res.send('Usuário ou senha errados. <a href="/">Voltar</a>'); });
app.get('/dashboard', (req, res) => res.send(logado ? dashboard() : loginPage));
app.get('/funil', (req, res) => res.send(logado ? funil() : loginPage));
app.get('/clientes', (req, res) => res.send(logado ? clientesPage() : loginPage));
app.post('/clientes/novo', (req, res) => { clientes.push({ nome: req.body.nome, cidade: req.body.cidade || '-', status: req.body.status, cnpj: req.body.cnpj || '', endereco: req.body.endereco || '' }); res.redirect('/clientes'); });
app.get('/api/cnpj/:cnpj', async (req, res) => {
  try {
    const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + req.params.cnpj);
    if (!r.ok) return res.json({ erro: 'CNPJ não encontrado.' });
    const d = await r.json();
    res.json({ cnpj: d.cnpj, nome: d.razao_social || d.nome_fantasia, razao_social: d.razao_social, nome_fantasia: d.nome_fantasia, cidade: d.municipio, uf: d.uf, situacao: d.descricao_situacao_cadastral, porte: d.porte, cnae: d.cnae_fiscal_descricao || d.cnae_fiscal, cep: d.cep, logradouro: d.logradouro, numero: d.numero, complemento: d.complemento, bairro: d.bairro, telefone: d.ddd_telefone_1, email: d.email, data_inicio: d.data_inicio_atividade, endereco: [d.logradouro, d.numero, d.complemento, d.bairro, d.municipio, d.uf, d.cep].filter(Boolean).join(', ') });
  } catch (e) { res.json({ erro: 'Não consegui consultar o CNPJ agora.' }); }
});
app.get('/metas', (req, res) => res.send(logado ? metasPage() : loginPage));
app.post('/metas/nova', (req, res) => { metas.push({ nome: req.body.nome, tipo: req.body.tipo, alvo: Number(req.body.alvo), atual: 0 }); res.redirect('/metas'); });
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log('CRM rodando na porta ' + PORT));
