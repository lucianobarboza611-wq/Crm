// CRM de Vendas completo — Express + PostgreSQL (Render)
// Login por usuário (sessão), Dashboard, Funil, Clientes (CNPJ), Oportunidades,
// Contadores parceiros, Produtos, Tarefas, Agenda, Mensagens e Metas.
// Dados reais iniciais: Leide Gourmet, CDC Tecnologia, CONAE Contabilidade.
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'crm-segredo-trocar-depois',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 12 } // 12h
}));

const PORT = process.env.PORT || 10000;
const DATABASE_URL = process.env.DATABASE_URL || '';
const ADMIN_USER = process.env.USUARIO || 'luciano';
const ADMIN_PASS = process.env.SENHA || 'luciano12';

let pool = null;
let usePg = false;
if (DATABASE_URL) {
  pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
  usePg = true;
}

// ---------- Armazenamento em memória (fallback local, sem DATABASE_URL) ----------
const mem = {
  users: [], clientes: [], oportunidades: [], contadores: [], links: [],
  produtos: [], tarefas: [], visitas: [], metas: [],
  seq: { users: 2, clientes: 1, oportunidades: 1, contadores: 1, produtos: 1, tarefas: 1, visitas: 1, metas: 1 }
};
function memNext(table) { return mem.seq[table]++; }
function nowISO() { return new Date().toISOString(); }

// ---------- Inicialização do Postgres ----------
const DDL = `
CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, senha_hash TEXT NOT NULL, criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS clientes (id SERIAL PRIMARY KEY, nome TEXT NOT NULL, nome_fantasia TEXT, razao_social TEXT, cnpj TEXT, situacao TEXT, porte TEXT, cnae TEXT, cnae_secundarios TEXT, endereco TEXT, cep TEXT, cidade TEXT, uf TEXT, telefone TEXT, email TEXT, data_inicio TEXT, status TEXT DEFAULT 'Cliente', criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS oportunidades (id SERIAL PRIMARY KEY, titulo TEXT NOT NULL, cliente_id INT, cliente_nome TEXT, sistema TEXT, valor_aquisicao NUMERIC DEFAULT 0, mensalidade NUMERIC DEFAULT 0, meses INT DEFAULT 12, parcelas INT DEFAULT 1, comissao_pct NUMERIC DEFAULT 1.5, etapa TEXT DEFAULT 'Contato', motivo_perda TEXT, migracao BOOLEAN DEFAULT false, migracao_status TEXT, criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS contadores (id SERIAL PRIMARY KEY, nome TEXT NOT NULL, escritorio TEXT, cnpj TEXT, telefone TEXT, whatsapp TEXT, email TEXT, cidade TEXT, uf TEXT, endereco TEXT, criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS cliente_contador (cliente_id INT NOT NULL, contador_id INT NOT NULL, PRIMARY KEY (cliente_id, contador_id));
CREATE TABLE IF NOT EXISTS produtos (id SERIAL PRIMARY KEY, nome TEXT NOT NULL, sistema TEXT, valor NUMERIC DEFAULT 0, descricao TEXT, criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS tarefas (id SERIAL PRIMARY KEY, titulo TEXT NOT NULL, cliente TEXT, data TEXT, feito BOOLEAN DEFAULT false, criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS visitas (id SERIAL PRIMARY KEY, cliente TEXT NOT NULL, data TEXT, hora TEXT, duracao INT DEFAULT 60, endereco TEXT, status TEXT DEFAULT 'Agendada', motivo TEXT, criado_em TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS metas (id SERIAL PRIMARY KEY, nome TEXT NOT NULL, tipo TEXT NOT NULL, alvo NUMERIC NOT NULL, data_inicio DATE, data_fim DATE, criado_em TIMESTAMPTZ DEFAULT now());
`;

async function initDb() {
  if (!usePg) {
    // Seed do usuário admin em memória
    if (!mem.users.find(u => u.username === ADMIN_USER)) {
      mem.users.push({ id: 1, username: ADMIN_USER, senha_hash: bcrypt.hashSync(ADMIN_PASS, 10) });
    }
    await seedMemory();
    console.log('CRM sem DATABASE_URL: usando armazenamento em memória (os dados se perdem ao reiniciar). Configure o Postgres no Render.');
    return;
  }
  try {
    await pool.query(DDL);
    const u = await pool.query('SELECT id FROM users WHERE username=$1', [ADMIN_USER]);
    if (u.rows.length === 0) {
      await pool.query('INSERT INTO users (username, senha_hash) VALUES ($1,$2)', [ADMIN_USER, bcrypt.hashSync(ADMIN_PASS, 10)]);
    }
    await seedPg();
    console.log('CRM conectado ao PostgreSQL.');
  } catch (e) {
    console.error('Falha ao conectar no PostgreSQL, caindo para memória:', e.message);
    usePg = false;
    if (!mem.users.find(x => x.username === ADMIN_USER)) {
      mem.users.push({ id: 1, username: ADMIN_USER, senha_hash: bcrypt.hashSync(ADMIN_PASS, 10) });
    }
    await seedMemory();
  }
}

async function seedPg() {
  const c = await pool.query('SELECT COUNT(*)::int AS n FROM clientes');
  if (c.rows[0].n === 0) {
    await pool.query(`INSERT INTO clientes (nome, nome_fantasia, razao_social, cnpj, situacao, porte, cidade, uf, endereco, status) VALUES
      ('Leide Gourmet','LEIDE GOURMET','LEIDIANE FERREIRA DA SILVA LEIDE GOURMET','34.142.195/0001-26','Ativa','Micro Empresa','Cabrobó','PE','Av. João Pires da Silva, 534 — Centro, Cabrobó/PE','Cliente'),
      ('CDC Tecnologia LTDA','CDC TECNOLOGIA','CDC TECNOLOGIA LTDA','17.032.974/0001-50','Ativa','','Cabrobó','PE','Cabrobó/PE','Lead')`);
  }
  const o = await pool.query('SELECT COUNT(*)::int AS n FROM oportunidades');
  if (o.rows[0].n === 0) {
    const cli = await pool.query("SELECT id FROM clientes WHERE cnpj='34.142.195/0001-26'");
    await pool.query(`INSERT INTO oportunidades (titulo, cliente_id, cliente_nome, sistema, valor_aquisicao, mensalidade, meses, parcelas, comissao_pct, etapa, migracao, migracao_status)
      VALUES ('Migração Softcom → Softcomshop — Leide Gourmet', $1, 'Leide Gourmet', 'Softcom', 400, 0, 12, 1, 1.5, 'Contato', true, 'Pendente')`, [cli.rows[0] ? cli.rows[0].id : null]);
  }
  const k = await pool.query('SELECT COUNT(*)::int AS n FROM contadores');
  if (k.rows[0].n === 0) {
    await pool.query(`INSERT INTO contadores (nome, escritorio, cnpj, telefone, whatsapp, email, cidade, uf, endereco) VALUES
      ('Daiana Ramos','CONAE Contabilidade','59.230.588/0001-12','87 99280-9494','87992809494','conae.contabil@gmail.com','Cabrobó','PE','Rua Pref. Antônio André Cavalcanti, 218, Sala 01 — Centro, Cabrobó/PE')`);
  }
  const p = await pool.query('SELECT COUNT(*)::int AS n FROM produtos');
  if (p.rows[0].n === 0) {
    await pool.query(`INSERT INTO produtos (nome, sistema, valor, descricao) VALUES
      ('Softcom','Softcom',0,'Sistema de gestão comercial'),
      ('Softrio','Softrio',0,'Sistema de gestão'),
      ('Digisat','Digisat',0,'Sistema de gestão')`);
  }
}

async function seedMemory() {
  if (mem.clientes.length === 0) {
    mem.clientes.push(
      { id: memNext('clientes'), nome: 'Leide Gourmet', nome_fantasia: 'LEIDE GOURMET', razao_social: 'LEIDIANE FERREIRA DA SILVA LEIDE GOURMET', cnpj: '34.142.195/0001-26', situacao: 'Ativa', porte: 'Micro Empresa', cnae: '', cnae_secundarios: '', endereco: 'Av. João Pires da Silva, 534 — Centro, Cabrobó/PE', cep: '56180-000', cidade: 'Cabrobó', uf: 'PE', telefone: '', email: '', data_inicio: '', status: 'Cliente', criado_em: nowISO() },
      { id: memNext('clientes'), nome: 'CDC Tecnologia LTDA', nome_fantasia: 'CDC TECNOLOGIA', razao_social: 'CDC TECNOLOGIA LTDA', cnpj: '17.032.974/0001-50', situacao: 'Ativa', porte: '', cnae: '', cnae_secundarios: '', endereco: 'Cabrobó/PE', cep: '', cidade: 'Cabrobó', uf: 'PE', telefone: '', email: '', data_inicio: '', status: 'Lead', criado_em: nowISO() }
    );
  }
  if (mem.oportunidades.length === 0) {
    mem.oportunidades.push({ id: memNext('oportunidades'), titulo: 'Migração Softcom → Softcomshop — Leide Gourmet', cliente_id: 1, cliente_nome: 'Leide Gourmet', sistema: 'Softcom', valor_aquisicao: 400, mensalidade: 0, meses: 12, parcelas: 1, comissao_pct: 1.5, etapa: 'Contato', motivo_perda: '', migracao: true, migracao_status: 'Pendente', criado_em: nowISO() });
  }
  if (mem.contadores.length === 0) {
    mem.contadores.push({ id: memNext('contadores'), nome: 'Daiana Ramos', escritorio: 'CONAE Contabilidade', cnpj: '59.230.588/0001-12', telefone: '87 99280-9494', whatsapp: '87992809494', email: 'conae.contabil@gmail.com', cidade: 'Cabrobó', uf: 'PE', endereco: 'Rua Pref. Antônio André Cavalcanti, 218, Sala 01 — Centro, Cabrobó/PE', criado_em: nowISO() });
  }
  if (mem.produtos.length === 0) {
    mem.produtos.push(
      { id: memNext('produtos'), nome: 'Softcom', sistema: 'Softcom', valor: 0, descricao: 'Sistema de gestão comercial', criado_em: nowISO() },
      { id: memNext('produtos'), nome: 'Softrio', sistema: 'Softrio', valor: 0, descricao: 'Sistema de gestão', criado_em: nowISO() },
      { id: memNext('produtos'), nome: 'Digisat', sistema: 'Digisat', valor: 0, descricao: 'Sistema de gestão', criado_em: nowISO() }
    );
  }
}

// ---------- Camada de dados (Postgres ou memória, mesma interface) ----------
const store = {
  async getUser(username) {
    if (usePg) { const r = await pool.query('SELECT * FROM users WHERE username=$1', [username]); return r.rows[0] || null; }
    return mem.users.find(u => u.username === username) || null;
  },
  async listUsers() {
    if (usePg) { const r = await pool.query('SELECT id, username, criado_em FROM users ORDER BY username'); return r.rows; }
    return mem.users.map(u => ({ id: u.id, username: u.username, criado_em: u.criado_em }));
  },
  async addUser(username, senha) {
    const hash = bcrypt.hashSync(senha, 10);
    if (usePg) { const r = await pool.query('INSERT INTO users (username, senha_hash) VALUES ($1,$2) RETURNING id, username', [username, hash]); return r.rows[0]; }
    if (mem.users.find(u => u.username === username)) return null;
    const row = { id: memNext('users'), username, senha_hash: hash, criado_em: nowISO() };
    mem.users.push(row); return row;
  },
  async changePassword(userId, senha) {
    const hash = bcrypt.hashSync(senha, 10);
    if (usePg) { await pool.query('UPDATE users SET senha_hash=$1 WHERE id=$2', [hash, userId]); return true; }
    const u = mem.users.find(x => x.id === Number(userId)); if (!u) return false; u.senha_hash = hash; return true;
  },
  async listClientes() {
    if (usePg) { const r = await pool.query('SELECT * FROM clientes ORDER BY nome'); return r.rows; }
    return [...mem.clientes].sort((a, b) => a.nome.localeCompare(b.nome));
  },
  async getCliente(id) {
    if (usePg) { const r = await pool.query('SELECT * FROM clientes WHERE id=$1', [id]); return r.rows[0] || null; }
    return mem.clientes.find(c => c.id === Number(id)) || null;
  },
  async addCliente(c) {
    if (usePg) {
      const r = await pool.query(`INSERT INTO clientes (nome,nome_fantasia,razao_social,cnpj,situacao,porte,cnae,cnae_secundarios,endereco,cep,cidade,uf,telefone,email,data_inicio,status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
        [c.nome, c.nome_fantasia || '', c.razao_social || '', c.cnpj || '', c.situacao || '', c.porte || '', c.cnae || '', c.cnae_secundarios || '', c.endereco || '', c.cep || '', c.cidade || '', c.uf || '', c.telefone || '', c.email || '', c.data_inicio || '', c.status || 'Cliente']);
      return r.rows[0];
    }
    const row = { id: memNext('clientes'), criado_em: nowISO(), ...c };
    mem.clientes.push(row); return row;
  },
  async listOportunidades() {
    if (usePg) { const r = await pool.query('SELECT * FROM oportunidades ORDER BY criado_em DESC'); return r.rows; }
    return [...mem.oportunidades].sort((a, b) => b.id - a.id);
  },
  async addOportunidade(o) {
    if (usePg) {
      const r = await pool.query(`INSERT INTO oportunidades (titulo,cliente_id,cliente_nome,sistema,valor_aquisicao,mensalidade,meses,parcelas,comissao_pct,etapa,migracao,migracao_status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [o.titulo, o.cliente_id || null, o.cliente_nome || '', o.sistema || 'Softcom', o.valor_aquisicao || 0, o.mensalidade || 0, o.meses || 12, o.parcelas || 1, o.comissao_pct ?? 1.5, o.etapa || 'Novo Lead', !!o.migracao, o.migracao_status || null]);
      return r.rows[0];
    }
    const row = { id: memNext('oportunidades'), criado_em: nowISO(), motivo_perda: '', ...o };
    mem.oportunidades.push(row); return row;
  },
  async updateOportunidade(id, fields) {
    if (usePg) {
      const keys = Object.keys(fields);
      const sets = keys.map((k, i) => `${k}=$${i + 1}`).join(', ');
      const r = await pool.query(`UPDATE oportunidades SET ${sets} WHERE id=$${keys.length + 1} RETURNING *`, [...keys.map(k => fields[k]), id]);
      return r.rows[0];
    }
    const row = mem.oportunidades.find(o => o.id === Number(id));
    if (row) Object.assign(row, fields);
    return row;
  },
  async listContadores() {
    if (usePg) { const r = await pool.query('SELECT * FROM contadores ORDER BY escritorio'); return r.rows; }
    return [...mem.contadores].sort((a, b) => (a.escritorio || '').localeCompare(b.escritorio || ''));
  },
  async addContador(k) {
    if (usePg) {
      const r = await pool.query(`INSERT INTO contadores (nome,escritorio,cnpj,telefone,whatsapp,email,cidade,uf,endereco) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [k.nome, k.escritorio || '', k.cnpj || '', k.telefone || '', k.whatsapp || '', k.email || '', k.cidade || '', k.uf || '', k.endereco || '']);
      return r.rows[0];
    }
    const row = { id: memNext('contadores'), criado_em: nowISO(), ...k };
    mem.contadores.push(row); return row;
  },
  async linkClienteContador(clienteId, contadorId) {
    if (usePg) { await pool.query('INSERT INTO cliente_contador (cliente_id, contador_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [clienteId, contadorId]); return; }
    if (!mem.links.find(l => l.cliente_id === Number(clienteId) && l.contador_id === Number(contadorId))) mem.links.push({ cliente_id: Number(clienteId), contador_id: Number(contadorId) });
  },
  async linksContador(contadorId) {
    if (usePg) { const r = await pool.query('SELECT c.* FROM clientes c JOIN cliente_contador l ON l.cliente_id=c.id WHERE l.contador_id=$1', [contadorId]); return r.rows; }
    return mem.links.filter(l => l.contador_id === Number(contadorId)).map(l => mem.clientes.find(c => c.id === l.cliente_id)).filter(Boolean);
  },
  async linksCliente(clienteId) {
    if (usePg) { const r = await pool.query('SELECT k.* FROM contadores k JOIN cliente_contador l ON l.contador_id=k.id WHERE l.cliente_id=$1', [clienteId]); return r.rows; }
    return mem.links.filter(l => l.cliente_id === Number(clienteId)).map(l => mem.contadores.find(k => k.id === l.contador_id)).filter(Boolean);
  },
  async listProdutos() {
    if (usePg) { const r = await pool.query('SELECT * FROM produtos ORDER BY nome'); return r.rows; }
    return [...mem.produtos];
  },
  async addProduto(p) {
    if (usePg) { const r = await pool.query('INSERT INTO produtos (nome,sistema,valor,descricao) VALUES ($1,$2,$3,$4) RETURNING *', [p.nome, p.sistema || '', p.valor || 0, p.descricao || '']); return r.rows[0]; }
    const row = { id: memNext('produtos'), criado_em: nowISO(), ...p }; mem.produtos.push(row); return row;
  },
  async listTarefas() {
    if (usePg) { const r = await pool.query('SELECT * FROM tarefas ORDER BY feito, data NULLS LAST'); return r.rows; }
    return [...mem.tarefas].sort((a, b) => (a.feito - b.feito) || String(a.data || '').localeCompare(String(b.data || '')));
  },
  async addTarefa(t) {
    if (usePg) { const r = await pool.query('INSERT INTO tarefas (titulo,cliente,data) VALUES ($1,$2,$3) RETURNING *', [t.titulo, t.cliente || '', t.data || null]); return r.rows[0]; }
    const row = { id: memNext('tarefas'), feito: false, criado_em: nowISO(), ...t }; mem.tarefas.push(row); return row;
  },
  async toggleTarefa(id) {
    if (usePg) { const r = await pool.query('UPDATE tarefas SET feito = NOT feito WHERE id=$1 RETURNING *', [id]); return r.rows[0]; }
    const row = mem.tarefas.find(t => t.id === Number(id)); if (row) row.feito = !row.feito; return row;
  },
  async listVisitas() {
    if (usePg) { const r = await pool.query('SELECT * FROM visitas ORDER BY data NULLS LAST, hora'); return r.rows; }
    return [...mem.visitas].sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
  },
  async addVisita(v) {
    if (usePg) { const r = await pool.query('INSERT INTO visitas (cliente,data,hora,duracao,endereco) VALUES ($1,$2,$3,$4,$5) RETURNING *', [v.cliente, v.data || null, v.hora || '', v.duracao || 60, v.endereco || '']); return r.rows[0]; }
    const row = { id: memNext('visitas'), status: 'Agendada', motivo: '', criado_em: nowISO(), ...v }; mem.visitas.push(row); return row;
  },
  async updateVisita(id, fields) {
    if (usePg) {
      const keys = Object.keys(fields);
      const sets = keys.map((k, i) => `${k}=$${i + 1}`).join(', ');
      const r = await pool.query(`UPDATE visitas SET ${sets} WHERE id=$${keys.length + 1} RETURNING *`, [...keys.map(k => fields[k]), id]);
      return r.rows[0];
    }
    const row = mem.visitas.find(v => v.id === Number(id)); if (row) Object.assign(row, fields); return row;
  },
  async listMetas() {
    if (usePg) { const r = await pool.query('SELECT * FROM metas ORDER BY criado_em DESC'); return r.rows; }
    return [...mem.metas].sort((a, b) => b.id - a.id);
  },
  async addMeta(m) {
    if (usePg) { const r = await pool.query('INSERT INTO metas (nome,tipo,alvo,data_inicio,data_fim) VALUES ($1,$2,$3,$4,$5) RETURNING *', [m.nome, m.tipo, m.alvo, m.data_inicio || null, m.data_fim || null]); return r.rows[0]; }
    const row = { id: memNext('metas'), criado_em: nowISO(), ...m }; mem.metas.push(row); return row;
  }
};

// ---------- Helpers ----------
const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
const num = v => { const n = parseFloat(String(v || '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const soDigitos = s => String(s || '').replace(/\D/g, '');
const totalContrato = o => num(o.valor_aquisicao) + num(o.mensalidade) * (Number(o.meses) || 12);
const comissao = o => totalContrato(o) * (num(o.comissao_pct) || 0) / 100;
const ETAPAS = ['Novo Lead', 'Contato', 'Proposta', 'Negociação', 'Ganho', 'Perdido'];
const SISTEMAS = ['Softcom', 'Softrio', 'Digisat'];

// ---------- Layout ----------
const css = `*{box-sizing:border-box}
:root{--bg:#0b1220;--card:#111c33;--card2:#0f172a;--line:#334155;--line2:#1e293b;--teal:#2dd4bf;--teal-dark:#042f2e;--text:#f8fafc;--muted:#94a3b8;--muted2:#cbd5e1;--red:#f87171;--shadow:0 10px 30px rgba(2,6,23,.45)}
html{-webkit-text-size-adjust:100%}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,Arial,sans-serif;background:radial-gradient(1200px 500px at 50% -10%,#13233f 0%,var(--bg) 55%);color:var(--text);margin:0;padding:24px 18px 120px;line-height:1.5}
body>div:not(.nav),body>h1,body>p,body>.grid,body>.box,body>.funil{max-width:1120px;margin-left:auto;margin-right:auto}
.top{color:var(--teal);font-weight:800;letter-spacing:.14em;font-size:13px;text-transform:uppercase}
.novo{float:right;background:linear-gradient(180deg,#5eead4,#2dd4bf);color:var(--teal-dark);border:0;border-radius:999px;padding:12px 22px;font-weight:800;font-size:15px;cursor:pointer;text-decoration:none;box-shadow:0 6px 18px rgba(45,212,191,.35);transition:transform .15s ease,box-shadow .15s ease}
.novo:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(45,212,191,.45)}
.novo:active{transform:translateY(0)}
h1{font-size:34px;line-height:1.08;margin:10px 0 6px;letter-spacing:-.02em;font-weight:800}
.sub{color:var(--muted);font-size:16px;margin:0 0 6px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:18px}
.kpi{background:linear-gradient(180deg,#131f3a,#111c33);border:1px solid var(--line);border-radius:22px;padding:20px;box-shadow:var(--shadow)}
.kpi.teal{background:linear-gradient(180deg,#5eead4,#2dd4bf);color:var(--teal-dark);border:0}
.kpi .label{font-weight:800;font-size:12px;text-transform:uppercase;letter-spacing:.08em}
.kpi .num{font-size:32px;font-weight:800;margin:14px 0 6px;letter-spacing:-.02em;line-height:1}
.kpi .desc{font-size:14px;color:var(--muted)}
.kpi.teal .desc{color:#065f46}
.box{background:linear-gradient(180deg,#131f3a,#111c33);border:1px solid var(--line);border-radius:22px;padding:20px;margin-top:16px;box-shadow:var(--shadow);overflow-x:auto}
.box h2{margin:0 0 10px;font-size:20px;font-weight:800;letter-spacing:-.01em}
.box h2 a{font-size:14px;font-weight:700}
.box p{color:var(--muted2);line-height:1.55;margin:8px 0}
.box small{color:var(--muted)}
/* --- Clientes: cartões com respiro --- */
.clientes-lista{display:flex;flex-direction:column;gap:16px;margin-top:18px}
.cliente-card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:20px 22px}
.cliente-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.cliente-top b{font-size:19px;line-height:1.3}
.cliente-cidade{margin-top:10px;font-size:16px;font-weight:600}
.cliente-dados{margin-top:10px;color:var(--muted);line-height:1.8;word-break:break-word}
.cliente-dados .nowrap{white-space:nowrap}
.cliente-acoes{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.cliente-acoes a{display:inline-block;background:#0f172a;border:1px solid var(--line);border-radius:999px;padding:10px 16px;color:var(--teal);text-decoration:none;white-space:nowrap}
.cliente-contador{margin-top:12px;color:var(--muted);font-size:14px}
.clientes-cadastro{margin-top:30px;padding:24px}
.clientes-cadastro summary{cursor:pointer;font-size:20px;list-style:none}.clientes-cadastro summary::-webkit-details-marker{display:none}.clientes-cadastro[open ] summary{margin-bottom:14px}.clientes-cadastro h2{margin-bottom:14px}
.clientes-cadastro input,.clientes-cadastro select,.clientes-cadastro button{margin-top:14px}
.clientes-cadastro #resultado p{margin:14px 0;line-height:1.8}
@media(max-width:560px){.clientes-lista th,.clientes-lista td{padding:16px 10px}}
table{width:100%;border-collapse:collapse;min-width:560px}
th,td{padding:12px 10px;text-align:left;border-bottom:1px solid var(--line2);vertical-align:top;font-size:15px}
th{color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.07em}
tr:last-child td{border-bottom:0}
tbody tr:hover td{background:rgba(45,212,191,.04)}
input,select,textarea,button{width:100%;padding:13px 14px;margin-top:10px;border-radius:12px;border:1px solid var(--line);background:#0f172a;color:var(--text);font-size:15px;font-family:inherit}
input::placeholder,textarea::placeholder{color:#64748b}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--teal);box-shadow:0 0 0 3px rgba(45,212,191,.25)}
button{background:linear-gradient(180deg,#5eead4,#2dd4bf);border:0;font-weight:800;color:var(--teal-dark);cursor:pointer;transition:transform .15s ease,box-shadow .15s ease;box-shadow:0 6px 18px rgba(45,212,191,.25)}
button:hover{transform:translateY(-1px)}
button.sec{background:#1e293b;color:#fff;box-shadow:none;border:1px solid var(--line)}
button.sec:hover{background:#273449}
.inline{display:inline-block;width:auto;padding:9px 15px;margin:6px 6px 0 0;font-size:14px}
a{color:var(--teal);text-decoration:none}
a:hover{text-decoration:underline}
.badge{display:inline-block;background:var(--teal);color:var(--teal-dark);border-radius:999px;padding:4px 12px;font-weight:800;font-size:12px;white-space:nowrap}
.badge.red{background:var(--red);color:#450a0a}
.badge.gray{background:#334155;color:#fff}
.bar{height:12px;background:#1e293b;border-radius:999px;overflow:hidden;margin:10px 0}
.bar i{display:block;height:100%;background:linear-gradient(90deg,#5eead4,#2dd4bf);border-radius:999px}
.cal-semana,.calendario{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.cal-semana span{text-align:center;font-size:12px;color:var(--muted);font-weight:700;padding:6px 0}
.cal-dia{display:block;background:#0f172a;border:1px solid var(--line);border-radius:12px;padding:8px;min-height:64px;color:var(--text);text-decoration:none;font-size:13px;overflow:hidden}
.cal-dia:hover{border-color:var(--teal);text-decoration:none}
.cal-dia b{display:block;font-size:15px;margin-bottom:4px}
.cal-dia span{display:block;font-size:11px;color:var(--teal);line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cal-dia.vazio{background:transparent;border-color:transparent}
.cal-dia.hoje{border-color:var(--teal);box-shadow:0 0 0 2px rgba(45,212,191,.3)}
.cal-dia.tem-visita{background:#12312e}
@media(max-width:560px){.cal-dia{min-height:52px;padding:6px}.cal-dia span{font-size:10px}}
.funil{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-top:16px}
.col{background:linear-gradient(180deg,#131f3a,#111c33);border:1px solid var(--line);border-radius:18px;padding:12px;min-height:140px;box-shadow:var(--shadow)}
.col h3{font-size:13px;margin:2px 0 12px;color:var(--teal);text-transform:uppercase;letter-spacing:.06em}
.card{background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:10px;font-size:14px;line-height:1.5}
.card select,.card button{margin-top:8px}
.nav{position:fixed;left:0;right:0;bottom:0;background:rgba(11,18,32,.97);backdrop-filter:blur(10px);border-top:1px solid var(--line);display:flex;justify-content:space-around;padding:12px 4px calc(12px + env(safe-area-inset-bottom));font-size:12px;font-weight:600;color:var(--muted);overflow-x:auto;box-shadow:0 -8px 24px rgba(2,6,23,.45);z-index:10}
.nav a{color:#cbd5e1;text-decoration:none;text-align:center;padding:6px 10px;flex:0 0 auto;border-radius:14px;min-width:56px}
.nav a:hover{color:#fff;text-decoration:none;background:#1e293b}
.nav a.ativo{color:var(--teal);font-weight:800;background:rgba(45,212,191,.12)}
.nav b{display:block;text-align:center;font-size:26px;line-height:1.25;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))}
.sair{color:var(--muted);font-size:13px}
.sair a{font-weight:700}
@media(max-width:900px){.funil{grid-template-columns:1fr 1fr}.grid{grid-template-columns:1fr}h1{font-size:29px}body{padding:20px 14px 120px}}
@media(max-width:560px){.funil{grid-template-columns:1fr}.kpi .num{font-size:28px}.nav{font-size:11px}.nav b{font-size:24px}}`;
const nav = (ativo, usuario) => `<div class="nav">
<a href="/dashboard" class="${ativo === 'dash' ? 'ativo' : ''}"><b>📊</b>Dashboard</a>
<a href="/funil" class="${ativo === 'funil' ? 'ativo' : ''}"><b>🎯</b>Funil</a>
<a href="/clientes" class="${ativo === 'clientes' ? 'ativo' : ''}"><b>👥</b>Clientes</a>
<a href="/contadores" class="${ativo === 'contadores' ? 'ativo' : ''}"><b>🧾</b>Contadores</a>
<a href="/produtos" class="${ativo === 'produtos' ? 'ativo' : ''}"><b>📦</b>Produtos</a>
<a href="/tarefas" class="${ativo === 'tarefas' ? 'ativo' : ''}"><b>✅</b>Tarefas</a>
<a href="/agenda" class="${ativo === 'agenda' ? 'ativo' : ''}"><b>📅</b>Agenda</a>
<a href="/mensagens" class="${ativo === 'mensagens' ? 'ativo' : ''}"><b>💬</b>Mensagens</a>
<a href="/usuarios" class="${ativo === 'usuarios' ? 'ativo' : '' }"><b>🔐</b>Usuários</a>
<a href="/metas" class="${ativo === 'metas' ? 'ativo' : ''}"><b>🏆</b>Metas</a>
</div>`;
const page = (ativo, body, usuario, showNav=true) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRM de Vendas</title><style>${css}</style></head><body>${body}${showNav ? nav(ativo, usuario) : ''}</body></html>`;
const loginPage = (erro) => page('', `<div style="max-width:340px;margin:60px auto"><div class="top">CRM DE VENDAS</div><h1>Entrar</h1>${erro ? `<p style="color:#f87171">${esc(erro)}</p>` : ''}<form method="POST" action="/login"><input name="usuario" placeholder="Usuário" required><input name="senha" type="password" placeholder="Senha" required><button>Entrar</button></form></div>`, null, false);
function mapaLinks(c) {
  const q = encodeURIComponent([c.endereco, c.cidade, c.uf].filter(Boolean).join(', '));
  if (!q) return '-';
  return `<a target="_blank" href="https://www.google.com/maps/search/?api=1&query=${q}">Ver no mapa</a> • <a target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${q}">Traçar rota</a>`;
}
function whatsLink(c) {
  const d = soDigitos(c.telefone || c.whatsapp || '');
  if (!d) return '';
  const num9 = d.length <= 11 ? '55' + d : d;
  return `<a target="_blank" href="https://wa.me/${num9}">Chamar no WhatsApp</a>`;
}
function auth(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.redirect('/');
}

// ---------- CNPJ (BrasilAPI, gratuita, sem chave; fallback CNPJ.ws) ----------
app.get('/api/cnpj/:cnpj', async (req, res) => {
  const cnpj = soDigitos(req.params.cnpj);
  if (cnpj.length !== 14) return res.json({ erro: 'Digite um CNPJ com 14 dígitos.' });
  try {
    const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + cnpj, { headers: { 'User-Agent': 'Mozilla/5.0 (CRM de Vendas)', 'Accept': 'application/json' } });
    if (r.ok) {
      const d = await r.json();
      const end = [d.logradouro, d.numero, d.complemento, d.bairro, d.municipio, d.uf, d.cep].filter(Boolean).join(', ');
      return res.json({
        cnpj: d.cnpj, nome: d.razao_social || d.nome_fantasia, razao_social: d.razao_social, nome_fantasia: d.nome_fantasia,
        cidade: d.municipio, uf: d.uf, situacao: d.descricao_situacao_cadastral, porte: d.porte,
        cnae: [d.cnae_fiscal, d.cnae_fiscal_descricao].filter(Boolean).join(' — '),
        cnae_codigo: d.cnae_fiscal, cnae_descricao: d.cnae_fiscal_descricao,
        cnae_secundarios: (d.cnaes_secundarios || []).map(x => x.codigo + ' — ' + x.descricao).join('; '),
        cep: d.cep, logradouro: d.logradouro, numero: d.numero, complemento: d.complemento, bairro: d.bairro,
        telefone: d.ddd_telefone_1, email: d.email, data_inicio: d.data_inicio_atividade, endereco: end
      });
    }
  } catch (e) { /* tenta o fallback */ }
  try {
    const r2 = await fetch('https://publica.cnpj.ws/cnpj/' + cnpj, { headers: { 'User-Agent': 'Mozilla/5.0 (CRM de Vendas)', 'Accept': 'application/json' } });
    if (r2.ok) {
      const d2 = await r2.json();
      const e2 = d2.estabelecimento || {};
      const end2 = [e2.tipo_logradouro, e2.logradouro, e2.numero, e2.complemento, e2.bairro, e2.cidade && e2.cidade.nome, e2.estado && e2.estado.sigla, e2.cep].filter(Boolean).join(', ');
      return res.json({
        cnpj, nome: d2.razao_social || d2.nome_fantasia, razao_social: d2.razao_social, nome_fantasia: d2.nome_fantasia,
        cidade: e2.cidade && e2.cidade.nome, uf: e2.estado && e2.estado.sigla, situacao: e2.situacao_cadastral, porte: d2.porte && d2.porte.descricao,
        cnae: [e2.atividade_principal && (e2.atividade_principal.subclasse || e2.atividade_principal.id), e2.atividade_principal && e2.atividade_principal.descricao].filter(Boolean).join(' — '),
        cnae_codigo: e2.atividade_principal && (e2.atividade_principal.subclasse || e2.atividade_principal.id), cnae_descricao: e2.atividade_principal && e2.atividade_principal.descricao,
        cnae_secundarios: (e2.atividades_secundarias || []).map(x => (x.subclasse || x.id) + ' — ' + x.descricao).join('; '), cep: e2.cep, telefone: e2.telefone1, email: e2.email, data_inicio: e2.data_inicio_atividade, endereco: end2
      });
    }
  } catch (e) { /* sem conexão com as bases */ }
  res.json({ erro: 'CNPJ não encontrado nas bases consultadas. Confira os 14 dígitos e tente de novo.' });
});

// ---------- Login ----------
app.get('/', (req, res) => { if (req.session.userId) return res.redirect('/dashboard'); res.send(loginPage('')); });
app.post('/login', async (req, res) => {
  const user = await store.getUser((req.body.usuario || '').trim());
  if (user && bcrypt.compareSync(req.body.senha || '', user.senha_hash)) {
    req.session.userId = user.id; req.session.username = user.username;
    return res.redirect('/dashboard');
  }
  res.send(loginPage('Usuário ou senha errados.'));
});
app.get('/sair', (req, res) => { req.session.destroy(() => res.redirect('/')); });

// ---------- Usuários: alterar senha e cadastrar usuário ----------
app.get('/usuarios', auth, async (req, res) => {
  const users = await store.listUsers();
  const msg = req.query.msg ? `<p style="color:#2dd4bf">${esc(req.query.msg)}</p>` : '';
  const err = req.query.err ? `<p style="color:#f87171">${esc(req.query.err)}</p>` : '';
  res.send(page('usuarios', `<h1>Usuários</h1><p class="sub">Login do CRM — alterar senha e cadastrar usuário</p>${msg}${err}
<div class="box"><h2>Usuários cadastrados</h2><p>${users.map(u => esc(u.username)).join('<br>') || 'Nenhum usuário.'}</p></div>
<div class="box"><h2>Alterar minha senha</h2><form method="POST" action="/usuarios/senha"><input name="senha_atual" type="password" placeholder="Senha atual" required><input name="senha_nova" type="password" placeholder="Nova senha" required><input name="senha_nova2" type="password" placeholder="Repita a nova senha" required><button>Alterar senha</button></form></div>
<div class="box"><h2>Cadastrar novo usuário</h2><form method="POST" action="/usuarios/novo"><input name="usuario" placeholder="Usuário (ex.: alessandro)" required><input name="senha" type="password" placeholder="Senha" required><button>Cadastrar usuário</button></form></div>`, req.session.username));
});
app.post('/usuarios/novo', auth, async (req, res) => {
  const usuario = (req.body.usuario || '').trim();
  if (!usuario || !req.body.senha) return res.redirect('/usuarios?err=' + encodeURIComponent('Informe usuário e senha.'));
  const row = await store.addUser(usuario, req.body.senha);
  if (!row) return res.redirect('/usuarios?err=' + encodeURIComponent('Esse usuário já existe.'));
  res.redirect('/usuarios?msg=' + encodeURIComponent('Usuário ' + usuario + ' cadastrado.'));
});
app.post('/usuarios/senha', auth, async (req, res) => {
  const user = await store.getUser(req.session.username);
  if (!user || !bcrypt.compareSync(req.body.senha_atual || '', user.senha_hash)) return res.redirect('/usuarios?err=' + encodeURIComponent('Senha atual incorreta.'));
  if (!req.body.senha_nova || req.body.senha_nova !== req.body.senha_nova2) return res.redirect('/usuarios?err=' + encodeURIComponent('A nova senha e a repetição não conferem.'));
  await store.changePassword(user.id, req.body.senha_nova);
  res.redirect('/usuarios?msg=' + encodeURIComponent('Senha alterada.'));
});

// ---------- Dashboard ----------
app.get('/dashboard', auth, async (req, res) => {
  const clientes = await store.listClientes();
  const ops = await store.listOportunidades();
  const metas = await store.listMetas();
  const abertas = ops.filter(o => !['Ganho', 'Perdido'].includes(o.etapa));
  const ganhas = ops.filter(o => o.etapa === 'Ganho');
  const pipeline = abertas.reduce((s, o) => s + totalContrato(o), 0);
  const ganhoValor = ganhas.reduce((s, o) => s + totalContrato(o), 0);
  const comissaoTotal = ganhas.reduce((s, o) => s + comissao(o), 0);
  const porEtapa = ETAPAS.map(e => `${e}: ${ops.filter(o => o.etapa === e).length}`).join(' • ');
  const metasHtml = metas.length ? metas.map(m => {
    const atual = metaAtual(m, ops, clientes);
    const pct = m.alvo > 0 ? Math.min(100, Math.round(atual / m.alvo * 100)) : 0;
    return `<p><b>${esc(m.nome)}</b> ${pct >= 100 ? '<span class="badge">✓ Meta batida</span>' : ''}<br>${esc(m.tipo)}: ${atual} / ${m.alvo} (${pct}%)</p><div class="bar"><i style="width:${pct}%"></i></div>`;
  }).join('') : 'Nenhuma meta definida ainda. Defina uma meta de vendas, valor ou clientes na aba Metas.';
  res.send(page('dash', `<div class="top">CRM DE VENDAS</div><a class="novo" href="/clientes">+ Novo</a><span class="sair">Olá, ${esc(req.session.username)} • <a href="/sair">Sair</a></span>
<h1>Visão geral das<br>vendas</h1><p class="sub">${abertas.length} oportunidades abertas • ${brl(pipeline)} em aberto ${usePg ? '' : '• <span class="badge gray">sem banco de dados (memória)</span>'}</p>
<div class="grid">
<div class="kpi"><div class="label">$ Pipeline aberto</div><div class="num">${brl(pipeline)}</div><div class="desc">${abertas.length} oportunidades</div></div>
<div class="kpi"><div class="label">◎ Clientes em prospecção</div><div class="num">${abertas.length}</div><div class="desc">Contato: ${ops.filter(o => o.etapa === 'Contato').length}</div></div>
<div class="kpi teal"><div class="label">↗ Vendas ganhas</div><div class="num">${brl(ganhoValor)}</div><div class="desc">${ganhas.length} fechadas • Comissão do vendedor: ${brl(comissaoTotal)}</div></div>
<div class="kpi"><div class="label">Clientes / oportunidades</div><div class="num">${clientes.length}</div><div class="desc">${ops.length} oportunidades • ${clientes.length ? Math.round(ganhas.length / clientes.length * 100) : 0}% conversão</div></div>
</div>
<div class="box"><h2>🗄️ Banco de dados</h2><p>${usePg ? '<b>PostgreSQL conectado ✓</b><br>Seus dados estão salvos no banco e não somem quando o Render dorme.' : '<b>Sem banco de dados — modo memória</b><br>Os dados somem quando o servidor reinicia.<br>Para ter o banco no Render: crie um PostgreSQL no Render (New → PostgreSQL, plano free) e coloque a Internal Database URL dele na variável <b>DATABASE_URL</b> do serviço web, depois faça o deploy de novo. Ou apague o serviço e suba pelo Blueprint com o render.yaml, que já cria o banco sozinho.'}</p><a href="https://dashboard.render.com" target="_blank" style="color:#2dd4bf">Abrir o Render →</a></div>
<div class="box"><h2>◎ Metas para bater <a href="/metas" style="float:right;font-size:14px">Ver metas →</a></h2><p>${metasHtml}</p></div>
<div class="box"><h2>Prospecção — clientes por etapa <a href="/funil" style="float:right;font-size:14px">Ver funil →</a></h2><p>${esc(porEtapa)}</p><p>${abertas.map(o => `${esc(o.etapa)}: ${esc(o.titulo)} — ${brl(totalContrato(o))}`).join('<br>') || 'Nenhuma oportunidade aberta.'}</p></div>`, req.session.username));
});

function metaAtual(m, ops, clientes) {
  const inicio = m.data_inicio ? new Date(m.data_inicio) : null;
  const fim = m.data_fim ? new Date(m.data_fim) : null;
  const dentro = d => { const t = new Date(d); return (!inicio || t >= inicio) && (!fim || t <= fim); };
  if (m.tipo === 'vendas fechadas') return ops.filter(o => o.etapa === 'Ganho' && dentro(o.criado_em)).length;
  if (m.tipo === 'R$') return Math.round(ops.filter(o => o.etapa === 'Ganho' && dentro(o.criado_em)).reduce((s, o) => s + totalContrato(o), 0));
  return clientes.filter(c => dentro(c.criado_em)).length; // novos clientes
}

// ---------- Funil ----------
app.get('/funil', auth, async (req, res) => {
  const ops = await store.listOportunidades();
  const clientes = await store.listClientes();
  const cols = ETAPAS.map(e => {
    const list = ops.filter(o => o.etapa === e);
    return `<div class="col"><h3>${e} (${list.length})</h3>${list.map(o => `<div class="card"><b>${esc(o.titulo)}</b><br>${esc(o.cliente_nome || '')} • ${esc(o.sistema || '')}<br>${brl(totalContrato(o))} (aquisição ${brl(o.valor_aquisicao)} + ${brl(o.mensalidade)}/mês × ${o.meses}m)<br>Comissão ${num(o.comissao_pct)}%: ${brl(comissao(o))}${o.migracao ? `<br><span class="badge gray">Migração Softcom → Softcomshop — ${esc(o.migracao_status || 'Pendente')}</span>` : ''}
<form method="POST" action="/oportunidades/${o.id}/etapa"><select name="etapa">${ETAPAS.map(x => `<option ${x === o.etapa ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="sec">Mudar etapa</button></form>
<form method="POST" action="/oportunidades/${o.id}/perdeu"><select name="motivo_perda"><option value="">Não deu certo — motivo</option><option>Preço</option><option>Concorrência</option><option>Cliente não respondeu</option><option>Desistiu</option><option>Sem orçamento</option><option>Não precisa mais</option><option>Outro</option></select><button class="sec">Não deu certo</button></form>
</div>`).join('') || '<small>Nenhuma</small>'}</div>`;
  }).join('');
  res.send(page('funil', `<h1>Funil de vendas</h1><p class="sub">${ops.length} oportunidades • Arraste a ideia: mude a etapa no cartão</p>
<div class="funil">${cols}</div>
<div class="box"><h2>Nova oportunidade</h2><form method="POST" action="/oportunidades/nova">
<input name="titulo" placeholder="Título da oportunidade (ex: Migração Softcom → Softcomshop — Cliente)" required>
<select name="cliente_nome">${clientes.map(c => `<option>${esc(c.nome)}</option>`).join('')}</select>
<select name="sistema">${SISTEMAS.map(s => `<option>${s}</option>`).join('')}</select>
<input name="valor_aquisicao" type="number" step="0.01" placeholder="Valor de aquisição (R$)">
<input name="mensalidade" type="number" step="0.01" placeholder="Mensalidade do sistema (R$/mês)">
<select name="meses"><option value="6">6 meses de contrato</option><option value="12" selected>12 meses de contrato</option><option value="24">24 meses de contrato</option><option value="36">36 meses de contrato</option></select>
<input name="parcelas" type="number" placeholder="Parcelamento (nº de parcelas, ex: 10)" value="1">
<input name="comissao_pct" type="number" step="0.1" placeholder="Comissão do vendedor (%)" value="1.5">
<select name="etapa">${ETAPAS.map(e => `<option>${e}</option>`).join('')}</select>
<label><input type="checkbox" name="migracao" value="1" style="width:auto"> Migração Softcom → Softcomshop (reforma tributária)</label>
<select name="migracao_status"><option>Pendente</option><option>Agendada</option><option>Em andamento</option><option>Concluída</option></select>
<button>Criar oportunidade</button></form></div>`, req.session.username));
});
app.post('/oportunidades/nova', auth, async (req, res) => {
  const clientes = await store.listClientes();
  const cli = clientes.find(c => c.nome === req.body.cliente_nome);
  await store.addOportunidade({
    titulo: req.body.titulo, cliente_id: cli ? cli.id : null, cliente_nome: req.body.cliente_nome,
    sistema: req.body.sistema, valor_aquisicao: num(req.body.valor_aquisicao), mensalidade: num(req.body.mensalidade),
    meses: Number(req.body.meses) || 12, parcelas: Number(req.body.parcelas) || 1, comissao_pct: num(req.body.comissao_pct) || 1.5,
    etapa: req.body.etapa || 'Novo Lead', migracao: req.body.migracao === '1', migracao_status: req.body.migracao === '1' ? (req.body.migracao_status || 'Pendente') : null
  });
  res.redirect('/funil');
});
app.post('/oportunidades/:id/etapa', auth, async (req, res) => {
  await store.updateOportunidade(req.params.id, { etapa: req.body.etapa });
  res.redirect('/funil');
});
app.post('/oportunidades/:id/perdeu', auth, async (req, res) => {
  await store.updateOportunidade(req.params.id, { etapa: 'Perdido', motivo_perda: req.body.motivo_perda || 'Outro' });
  res.redirect('/funil');
});

// ---------- Clientes ----------
app.get('/clientes', auth, async (req, res) => {
  const clientes = await store.listClientes();
  const contadores = await store.listContadores();
  const rows = [];
  for (const c of clientes) {
    const links = await store.linksCliente(c.id);
    rows.push(`<div class="cliente-card"><div class="cliente-top"><b>${esc(c.nome)}</b><span class="badge">${esc(c.status || '')}</span></div><div class="cliente-cidade">${esc(c.cidade || '')}${c.uf ? '/' + esc(c.uf) : ''}</div><div class="cliente-dados">${esc(c.razao_social || '')}<br><span class="nowrap">${esc(c.cnpj || '')}</span>${c.cnae ? `<br>${esc(c.cnae)}` : ''}${c.endereco ? `<br>${esc(c.endereco)}` : ''}</div><div class="cliente-acoes">${mapaLinks(c)}${whatsLink(c)}</div>${links.length ? `<div class="cliente-contador">Contador: ${links.map(k => esc(k.escritorio || k.nome)).join(', ')}</div>` : ''}</div>`);
  }
  res.send(page('clientes', `<h1>Clientes</h1><p class="sub">${clientes.length} clientes</p>
<div class="clientes-lista">${rows.join('')}</div>
<details class="box clientes-cadastro"><summary><b>Cadastrar novo cliente</b> <span style="color:var(--muted)">— tocar para abrir</span></summary><p>Digite o CNPJ (com ou sem traços e pontos) e toque em “Consultar CNPJ” — o cadastro vem completo sozinho (razão social, nome fantasia, situação, porte, CNAE, endereço, CEP, telefone, e-mail). Depois é só tocar em “Cadastrar cliente”.</p>
<input id="cnpj" placeholder="CNPJ — ex.: 34.142.195/0001-26" inputmode="numeric"><button type="button" class="sec" onclick="buscarCnpj()">Consultar CNPJ</button><div id="resultado"></div>
<form method="POST" action="/clientes/novo" id="formCliente">
<input id="nome" name="nome" placeholder="Nome / razão social" required>
<input id="nome_fantasia" name="nome_fantasia" placeholder="Nome fantasia">
<input id="razao_social" name="razao_social" placeholder="Razão social">
<input id="cnpjField" name="cnpj" placeholder="CNPJ">
<input id="situacao" name="situacao" placeholder="Situação cadastral">
<input id="porte" name="porte" placeholder="Porte">
<input id="cnae" name="cnae" placeholder="CNAE principal">
<input id="cnae_secundarios" name="cnae_secundarios" placeholder="CNAEs secundários">
<input id="endereco" name="endereco" placeholder="Endereço">
<input id="cep" name="cep" placeholder="CEP">
<input id="cidade" name="cidade" placeholder="Cidade">
<input id="uf" name="uf" placeholder="UF">
<input id="telefone" name="telefone" placeholder="Telefone / WhatsApp">
<input id="email" name="email" placeholder="E-mail">
<input id="data_inicio" name="data_inicio" placeholder="Data de início das atividades">
<select name="status"><option>Cliente</option><option>Lead</option></select>
<select name="contador_id"><option value="">Contador parceiro (opcional)</option>${contadores.map(k => `<option value="${k.id}">${esc(k.escritorio || k.nome)}</option>`).join('')}</select>
<button>Cadastrar cliente</button></form>
<script>
function formatarCnpj(v){v=v.replace(/\D/g,'').slice(0,14);return v.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3}\.\d{3})(\d)/,'$1/$2').replace(/^(\d{2}\.\d{3}\.\d{3}\/\d{4})(\d)/,'$1-$2');}
['cnpj','cnpjField'].forEach(id=>{const e=document.getElementById(id);if(e)e.addEventListener('input',()=>{e.value=formatarCnpj(e.value);});});
async function buscarCnpj(){
  const v=document.getElementById('cnpj').value.replace(/\\D/g,'');
  const el=document.getElementById('resultado');
  if(v.length!==14){el.innerHTML='<p>Digite um CNPJ com 14 dígitos.</p>';return}
  el.innerHTML='<p>Consultando...</p>';
  try{
    const r=await fetch('/api/cnpj/'+v); const d=await r.json();
    if(d.erro){el.innerHTML='<p>'+d.erro+'</p>';return}
    const set=(id,val)=>{const e=document.getElementById(id); if(e&&val!==undefined&&val!==null) e.value=val;};
    set('nome',d.razao_social||d.nome); set('nome_fantasia',d.nome_fantasia); set('razao_social',d.razao_social);
    set('cnpjField',d.cnpj); set('situacao',d.situacao); set('porte',d.porte); set('cnae',d.cnae);
    set('cnae_secundarios',d.cnae_secundarios); set('endereco',d.endereco); set('cep',d.cep);
    set('cidade',d.cidade); set('uf',d.uf); set('telefone',d.telefone); set('email',d.email); set('data_inicio',d.data_inicio);
    el.innerHTML='<p><b>'+(d.razao_social||d.nome||'')+'</b><br>Nome fantasia: '+(d.nome_fantasia||'-')+'<br>CNPJ: '+(d.cnpj||'')+'<br>Situação: '+(d.situacao||'-')+'<br>Porte: '+(d.porte||'-')+'<br>CNAE: '+(d.cnae||'-')+'<br>CNAEs secundários: '+(d.cnae_secundarios||'-')+'<br>Endereço: '+(d.endereco||'-')+'<br>CEP: '+(d.cep||'-')+'<br>Telefone: '+(d.telefone||'-')+'<br>E-mail: '+(d.email||'-')+'<br>Início das atividades: '+(d.data_inicio||'-')+'</p>';
  }catch(e){el.innerHTML='<p>Não consegui consultar o CNPJ agora.</p>'}
}
</script></details>`, req.session.username));
});
app.post('/clientes/novo', auth, async (req, res) => {
  const row = await store.addCliente({
    nome: req.body.nome, nome_fantasia: req.body.nome_fantasia, razao_social: req.body.razao_social,
    cnpj: req.body.cnpj, situacao: req.body.situacao, porte: req.body.porte, cnae: req.body.cnae,
    cnae_secundarios: req.body.cnae_secundarios, endereco: req.body.endereco, cep: req.body.cep,
    cidade: req.body.cidade, uf: req.body.uf, telefone: req.body.telefone, email: req.body.email,
    data_inicio: req.body.data_inicio, status: req.body.status || 'Cliente'
  });
  if (req.body.contador_id) await store.linkClienteContador(row.id, req.body.contador_id);
  res.redirect('/clientes');
});

// ---------- Contadores parceiros ----------
app.get('/contadores', auth, async (req, res) => {
  const contadores = await store.listContadores();
  const clientes = await store.listClientes();
  const rows = [];
  for (const k of contadores) {
    const links = await store.linksContador(k.id);
    rows.push(`<tr><td><b>${esc(k.escritorio || k.nome)}</b><br><small>${esc(k.nome)} • ${esc(k.cnpj || '')}<br>${esc(k.endereco || '')}</small></td><td>${esc(k.cidade || '')}${k.uf ? '/' + esc(k.uf) : ''}<br>${mapaLinks(k)}</td><td>${whatsLink(k)}<br><small>${esc(k.email || '')}</small></td><td>${links.map(c => esc(c.nome)).join('<br>') || '—'}</td></tr>`);
  }
  res.send(page('contadores', `<h1>Contadores parceiros</h1><p class="sub">${contadores.length} contadores</p>
<div class="box"><table><tr><th>Escritório</th><th>Cidade / Mapa</th><th>Contato</th><th>Clientes vinculados</th></tr>${rows.join('')}</table></div>
<div class="box"><h2>Cadastrar contador</h2>
<input id="cnpj2" placeholder="CNPJ (só números)" inputmode="numeric"><button type="button" class="sec" onclick="buscarCnpj2()">Consultar CNPJ</button><div id="resultado2"></div>
<form method="POST" action="/contadores/novo">
<input id="escritorio" name="escritorio" placeholder="Escritório" required>
<input id="nomeCont" name="nome" placeholder="Nome do contador">
<input id="cnpjField2" name="cnpj" placeholder="CNPJ">
<input id="endereco2" name="endereco" placeholder="Endereço">
<input id="cidade2" name="cidade" placeholder="Cidade">
<input id="uf2" name="uf" placeholder="UF">
<input id="telefone2" name="telefone" placeholder="Telefone / WhatsApp">
<input id="email2" name="email" placeholder="E-mail">
<select name="cliente_id"><option value="">Vincular cliente (opcional)</option>${clientes.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select>
<button>Cadastrar contador</button></form>
<script>
async function buscarCnpj2(){
  const v=document.getElementById('cnpj2').value.replace(/\\D/g,'');
  const el=document.getElementById('resultado2');
  if(v.length!==14){el.innerHTML='<p>Digite um CNPJ com 14 dígitos.</p>';return}
  el.innerHTML='<p>Consultando...</p>';
  try{
    const r=await fetch('/api/cnpj/'+v); const d=await r.json();
    if(d.erro){el.innerHTML='<p>'+d.erro+'</p>';return}
    const set=(id,val)=>{const e=document.getElementById(id); if(e&&val) e.value=val;};
    set('escritorio',d.nome_fantasia||d.razao_social); set('nomeCont',d.razao_social); set('cnpjField2',d.cnpj);
    set('endereco2',d.endereco); set('cidade2',d.cidade); set('uf2',d.uf); set('telefone2',d.telefone); set('email2',d.email);
    el.innerHTML='<p><b>'+(d.razao_social||'')+'</b><br>'+(d.endereco||'')+'<br>'+(d.cidade||'')+(d.uf?' / '+d.uf:'')+'</p>';
  }catch(e){el.innerHTML='<p>Não consegui consultar o CNPJ agora.</p>'}
}
</script></details>`, req.session.username));
});
app.post('/contadores/novo', auth, async (req, res) => {
  const row = await store.addContador({ nome: req.body.nome, escritorio: req.body.escritorio, cnpj: req.body.cnpj, telefone: req.body.telefone, whatsapp: soDigitos(req.body.telefone), email: req.body.email, cidade: req.body.cidade, uf: req.body.uf, endereco: req.body.endereco });
  if (req.body.cliente_id) await store.linkClienteContador(req.body.cliente_id, row.id);
  res.redirect('/contadores');
});

// ---------- Produtos ----------
app.get('/produtos', auth, async (req, res) => {
  const produtos = await store.listProdutos();
  res.send(page('produtos', `<h1>Produtos</h1><p class="sub">${produtos.length} produtos</p>
<div class="box"><table><tr><th>Produto</th><th>Sistema</th><th>Valor</th><th>Descrição</th></tr>${produtos.map(p => `<tr><td>${esc(p.nome)}</td><td>${esc(p.sistema || '')}</td><td>${brl(p.valor)}</td><td>${esc(p.descricao || '')}</td></tr>`).join('')}</table></div>
<div class="box"><h2>Novo produto</h2><form method="POST" action="/produtos/novo"><input name="nome" placeholder="Nome do produto" required><select name="sistema">${SISTEMAS.map(s => `<option>${s}</option>`).join('')}</select><input name="valor" type="number" step="0.01" placeholder="Valor (R$)"><input name="descricao" placeholder="Descrição"><button>Cadastrar produto</button></form></div>`, req.session.username));
});
app.post('/produtos/novo', auth, async (req, res) => {
  await store.addProduto({ nome: req.body.nome, sistema: req.body.sistema, valor: num(req.body.valor), descricao: req.body.descricao });
  res.redirect('/produtos');
});

// ---------- Tarefas (antes "Atividades") ----------
app.get('/tarefas', auth, async (req, res) => {
  const tarefas = await store.listTarefas();
  const hoje = new Date().toISOString().slice(0, 10);
  res.send(page('tarefas', `<h1>Tarefas e follow-ups</h1><p class="sub">${tarefas.filter(t => !t.feito).length} pendentes • ${tarefas.filter(t => t.feito).length} concluídas</p>
<div class="box">${tarefas.map(t => `<p>${t.feito ? '✓' : '○'} <b>${esc(t.titulo)}</b> — ${esc(t.cliente || '')} • ${esc(t.data || '')} ${!t.feito && t.data && t.data < hoje ? '<span class="badge red">Atrasada</span>' : ''}
<form method="POST" action="/tarefas/${t.id}/concluir" style="display:inline"><button class="inline sec">${t.feito ? 'Reabrir' : 'Concluir'}</button></form></p>`).join('') || '<p>Nenhuma tarefa.</p>'}</div>
<div class="box"><h2>Nova tarefa</h2><form method="POST" action="/tarefas/nova"><input name="titulo" placeholder="O que precisa ser feito?" required><input name="cliente" placeholder="Cliente"><input name="data" type="date"><button>Criar tarefa</button></form></div>`, req.session.username));
});
app.post('/tarefas/nova', auth, async (req, res) => { await store.addTarefa({ titulo: req.body.titulo, cliente: req.body.cliente, data: req.body.data }); res.redirect('/tarefas'); });
app.post('/tarefas/:id/concluir', auth, async (req, res) => { await store.toggleTarefa(req.params.id); res.redirect('/tarefas'); });

// ---------- Agenda / visitas ----------
app.get('/agenda', auth, async (req, res) => {
  const visitas = await store.listVisitas();
  const clientes = await store.listClientes();
  const rota = visitas.filter(v => v.status === 'Agendada' && v.endereco).map(v => encodeURIComponent(v.endereco)).join('/');
  // Calendário do mês (igual ao CRM do Muse)
  const hoje = new Date();
  const [ano, mes] = (req.query.mes || `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`).split('-').map(Number);
  const mesNome = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const prev = new Date(ano, mes - 2, 1), next = new Date(ano, mes, 1);
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const primeiroDia = new Date(ano, mes - 1, 1).getDay();
  const porDia = {};
  visitas.forEach(v => { if (v.data) { (porDia[v.data] = porDia[v.data] || []).push(v); } });
  let celulas = '';
  for (let i = 0; i < primeiroDia; i++) celulas += '<div class="cal-dia vazio"></div>';
  for (let d = 1; d <= diasNoMes; d++) {
    const dataStr = `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const vs = porDia[dataStr] || [];
    const ehHoje = dataStr === fmt(hoje);
    celulas += `<a href="/agenda?mes=${ano}-${String(mes).padStart(2, '0')}&dia=${dataStr}" class="cal-dia${ehHoje ? ' hoje' : ''}${vs.length ? ' tem-visita' : ''}"><b>${d}</b>${vs.map(v => `<span>${esc(v.hora || '')} ${esc(v.cliente)}</span>`).join('')}</a>`;
  }
  const diaSel = req.query.dia || null;
  const visitasDia = diaSel ? visitas.filter(v => v.data === diaSel) : visitas;
  const tituloDia = diaSel ? `Visitas de ${diaSel.split('-').reverse().join('/')}` : 'Todas as visitas';
  res.send(page('agenda', `<h1>Agenda — visitas e rotas</h1><p class="sub">${visitas.filter(v => v.status === 'Agendada').length} visitas agendadas</p>
${rota ? `<p><a target="_blank" href="https://www.google.com/maps/dir/${rota}">Rota do dia no Maps →</a></p>` : ''}
<div class="box"><h2 style="text-transform:capitalize">${mesNome}</h2><p><a href="/agenda?mes=${fmt(prev)}">← Mês anterior</a> • <a href="/agenda">Hoje</a> • <a href="/agenda?mes=${fmt(next)}">Próximo mês →</a></p>
<div class="cal-semana"><span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span></div>
<div class="calendario">${celulas}</div><p style="color:var(--muted);font-size:14px">Toque num dia para ver só as visitas dele.</p></div>
<div class="box"><h2>${tituloDia}</h2>${visitasDia.map(v => { const cli = clientes.find(c => c.nome === v.cliente); return `<p><b>${esc(v.cliente)}</b> — ${esc(v.data || '')} ${esc(v.hora || '')} (${v.duracao || 60} min) • ${esc(v.status)}${v.motivo ? ' — ' + esc(v.motivo) : ''}<br><small>${esc(v.endereco || '')}</small><br>
<div class="cliente-acoes">${v.endereco ? `<a target="_blank" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.endereco)}">Ver no mapa</a><a target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.endereco)}">Traçar rota</a>` : ''}${cli ? whatsLink(cli) : ''}</div>
<form method="POST" action="/agenda/${v.id}/realizada" style="display:inline"><button class="inline">Realizada</button></form>
<form method="POST" action="/agenda/${v.id}/falhou" style="display:inline"><select name="motivo" style="width:auto;display:inline-block"><option>Cliente não estava</option><option>Local fechado</option><option>Precisou reagendar</option><option>Cliente cancelou</option><option>Endereço não localizado</option><option>Outro</option></select><button class="inline sec">Não deu certo</button></form></p>`; }).join('') || '<p>Nenhuma visita agendada.</p>'}</div>
<div class="box"><h2>Agendar visita / rota</h2><form method="POST" action="/agenda/nova">
<select name="cliente">${clientes.map(c => `<option>${esc(c.nome)}</option>`).join('')}</select>
<input name="data" type="date" required><input name="hora" type="time" value="09:00">
<input name="duracao" type="number" placeholder="Duração (minutos)" value="60">
<input name="endereco" placeholder="Endereço da visita"><button>Agendar visita</button></form></div>`, req.session.username));
});
app.post('/agenda/nova', auth, async (req, res) => {
  const clientes = await store.listClientes();
  const cli = clientes.find(c => c.nome === req.body.cliente);
  await store.addVisita({ cliente: req.body.cliente, data: req.body.data, hora: req.body.hora, duracao: Number(req.body.duracao) || 60, endereco: req.body.endereco || (cli ? cli.endereco : '') });
  res.redirect('/agenda');
});
app.post('/agenda/:id/realizada', auth, async (req, res) => { await store.updateVisita(req.params.id, { status: 'Realizada' }); res.redirect('/agenda'); });
app.post('/agenda/:id/falhou', auth, async (req, res) => { await store.updateVisita(req.params.id, { status: 'Não deu certo', motivo: req.body.motivo || 'Outro' }); res.redirect('/agenda'); });

// ---------- Mensagens ----------
app.get('/mensagens', auth, async (req, res) => {
  const ops = await store.listOportunidades();
  const tarefas = await store.listTarefas();
  const hoje = new Date().toISOString().slice(0, 10);
  const msgs = [];
  ops.filter(o => o.migracao && o.migracao_status !== 'Concluída').forEach(o => msgs.push({ titulo: 'Migração pendente', texto: `Olá ${o.cliente_nome}! Aqui é o Luciano, da CDC Tecnologia. Sua migração de Softcom para Softcomshop (reforma tributária) está ${o.migracao_status || 'Pendente'}. Posso agendar com você?` }));
  ops.filter(o => o.etapa === 'Proposta').forEach(o => msgs.push({ titulo: 'Proposta em aberto', texto: `Olá ${o.cliente_nome}! A proposta ${o.titulo} (${brl(totalContrato(o))}) continua em aberto. Posso tirar alguma dúvida? — Luciano, CDC Tecnologia` }));
  tarefas.filter(t => !t.feito && t.data && t.data < hoje).forEach(t => msgs.push({ titulo: 'Follow-up atrasado', texto: `Olá ${t.cliente || ''}! Passando para retomar: ${t.titulo}. Quando podemos conversar? — Luciano, CDC Tecnologia` }));
  ops.filter(o => o.etapa === 'Ganho').forEach(o => msgs.push({ titulo: 'Venda ganha', texto: `Obrigado, ${o.cliente_nome}! Sua venda foi concluída. Conte com a CDC Tecnologia. — Luciano` }));
  res.send(page('mensagens', `<h1>Mensagens</h1><p class="sub">Mensagens prontas para o WhatsApp — geradas dos seus dados reais. O CRM não envia sozinho: você confere e toca para enviar.</p>
<div class="box">${msgs.map(m => `<p><b>${esc(m.titulo)}</b><br>${esc(m.texto)}<br><a target="_blank" href="https://wa.me/?text=${encodeURIComponent(m.texto)}">Enviar no WhatsApp →</a></p>`).join('') || '<p>Nenhuma mensagem automática no momento.</p>'}</div>`, req.session.username));
});

// ---------- Metas ----------
app.get('/metas', auth, async (req, res) => {
  const metas = await store.listMetas();
  const ops = await store.listOportunidades();
  const clientes = await store.listClientes();
  res.send(page('metas', `<h1>Metas para bater</h1><p class="sub">${metas.length} metas definidas</p>
<div class="box">${metas.map(m => {
    const atual = metaAtual(m, ops, clientes);
    const pct = m.alvo > 0 ? Math.min(100, Math.round(atual / m.alvo * 100)) : 0;
    return `<p><b>${esc(m.nome)}</b> ${pct >= 100 ? '<span class="badge">✓ Meta batida</span>' : ''}<br>${esc(m.tipo)}: ${atual} / ${m.alvo} — falta ${Math.max(0, m.alvo - atual)} (${pct}%)<br><small>${esc(m.data_inicio || '')} a ${esc(m.data_fim || '')}</small></p><div class="bar"><i style="width:${pct}%"></i></div>`;
  }).join('') || '<p>Nenhuma meta definida ainda.</p>'}</div>
<div class="box"><h2>Nova meta</h2><form method="POST" action="/metas/nova"><input name="nome" placeholder="Nome da meta" required>
<select name="tipo"><option value="vendas fechadas">Vendas fechadas</option><option value="R$">Valor vendido (R$)</option><option value="novos clientes">Novos clientes</option></select>
<input name="alvo" type="number" step="0.01" placeholder="Alvo (ex: 10)" required>
<input name="data_inicio" type="date"><input name="data_fim" type="date"><button>Criar meta</button></form></div>`, req.session.username));
});
app.post('/metas/nova', auth, async (req, res) => {
  await store.addMeta({ nome: req.body.nome, tipo: req.body.tipo, alvo: num(req.body.alvo), data_inicio: req.body.data_inicio || null, data_fim: req.body.data_fim || null });
  res.redirect('/metas');
});

// ---------- Status / início ----------
app.get('/health', (req, res) => res.json({ ok: true, banco: usePg ? 'postgres' : 'memoria' }));

initDb().then(() => {
  app.listen(PORT, () => console.log('CRM rodando na porta ' + PORT + ' | banco: ' + (usePg ? 'PostgreSQL' : 'memória (sem DATABASE_URL)')));
});
