// Painel de administração. TODAS as rotas daqui exigem login E permissão de admin
// (conferida no banco pelo requireAdmin), e só aceitam os campos listados nas regras.
const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const requireAuth = require('../middlewares/authMiddleware');
const requireAdmin = require('../middlewares/requireAdmin');
const asyncHandler = require('../utils/asyncHandler');
const { NICK_REGEX, idParam, validar } = require('../utils/validate');
const { responderErro } = require('../utils/erros');

router.use(requireAuth, requireAdmin);

const STATUS_CAMP = ['aberto', 'andamento', 'encerrado'];
const STATUS_PARTIDA = ['agendada', 'ao_vivo', 'finalizada'];

const TIME_A = 'time_a:times!partidas_time_a_id_fkey(nome, tag)';
const TIME_B = 'time_b:times!partidas_time_b_id_fkey(nome, tag)';

// Cria as 4 rotas (listar, criar, editar, apagar) de um recurso, para não repetir código.
function crud(router, { caminho, tabela, listar, regras, antesDeSalvar, apagar = true, criar = true }) {
  router.get(caminho, asyncHandler(async (req, res) => {
    const { data, error } = await listar();
    if (error) return res.status(500).json({ error: 'Não foi possível carregar os dados.' });
    res.json(data);
  }));

  if (criar) {
    router.post(caminho, asyncHandler(async (req, res) => {
      const v = validar(req.body, regras);
      if (v.erro) return res.status(400).json({ error: v.erro });
      if (antesDeSalvar) {
        const erro = await antesDeSalvar(v.dados, null);
        if (erro) return res.status(400).json({ error: erro });
      }
      const { data, error } = await supabaseAdmin.from(tabela).insert([v.dados]).select('id').single();
      if (error) return responderErro(res, error);
      res.status(201).json({ message: 'Criado com sucesso.', id: data.id });
    }));
  }

  router.put(`${caminho}/:id`, asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identificador inválido.' });
    const v = validar(req.body, regras);
    if (v.erro) return res.status(400).json({ error: v.erro });
    if (antesDeSalvar) {
      const erro = await antesDeSalvar(v.dados, id);
      if (erro) return res.status(400).json({ error: erro });
    }
    const { data, error } = await supabaseAdmin.from(tabela).update(v.dados).eq('id', id).select('id');
    if (error) return responderErro(res, error);
    if (!data?.length) return res.status(404).json({ error: 'Item não encontrado.' });
    res.json({ message: 'Alterações salvas.' });
  }));

  if (apagar) {
    router.delete(`${caminho}/:id`, asyncHandler(async (req, res) => {
      const id = idParam(req.params.id);
      if (!id) return res.status(400).json({ error: 'Identificador inválido.' });
      const { data, error } = await supabaseAdmin.from(tabela).delete().eq('id', id).select('id');
      if (error) return responderErro(res, error);
      if (!data?.length) return res.status(404).json({ error: 'Item não encontrado.' });
      res.json({ message: 'Excluído.' });
    }));
  }
}

// --- CAMPEONATOS ----------------------------------------------------------------
crud(router, {
  caminho: '/championships',
  tabela: 'campeonatos',
  listar: async () => {
    const { data, error } = await supabaseAdmin
      .from('campeonatos').select('*, inscricoes(id)').order('id', { ascending: false });
    return { data: (data || []).map(({ inscricoes, ...c }) => ({ ...c, inscritos: inscricoes.length })), error };
  },
  regras: [
    { chave: 'nome', rotulo: 'O nome', tipo: 'texto', min: 3, max: 80 },
    { chave: 'jogo', rotulo: 'O jogo', tipo: 'texto', max: 40 },
    { chave: 'status', rotulo: 'O status', tipo: 'opcao', opcoes: STATUS_CAMP },
    { chave: 'premio', rotulo: 'A premiação', tipo: 'texto', max: 40, opcional: true },
    { chave: 'vagas', rotulo: 'O número de vagas', tipo: 'inteiro', min: 2, max: 256 },
    { chave: 'data_inicio', rotulo: 'A data de início', tipo: 'data', opcional: true },
    { chave: 'descricao', rotulo: 'A descrição', tipo: 'texto', max: 400, opcional: true }
  ],
  // Não deixa reduzir as vagas abaixo do número de equipes já inscritas
  antesDeSalvar: async (dados, id) => {
    if (!id) return null;
    const { count } = await supabaseAdmin
      .from('inscricoes').select('id', { count: 'exact', head: true }).eq('campeonato_id', id);
    if ((count || 0) > dados.vagas) return `Já existem ${count} equipes inscritas: as vagas não podem ser menores que isso.`;
    return null;
  }
});

// --- PARTIDAS -------------------------------------------------------------------
crud(router, {
  caminho: '/matches',
  tabela: 'partidas',
  listar: () => supabaseAdmin
    .from('partidas')
    .select(`id, campeonato_id, time_a_id, time_b_id, placar_a, placar_b, status, data_hora, campeonatos(nome), ${TIME_A}, ${TIME_B}`)
    .order('id', { ascending: false }),
  regras: [
    { chave: 'campeonato_id', rotulo: 'O campeonato', tipo: 'inteiro', min: 1, max: 2147483647 },
    { chave: 'time_a_id', rotulo: 'O time A', tipo: 'inteiro', min: 1, max: 2147483647 },
    { chave: 'time_b_id', rotulo: 'O time B', tipo: 'inteiro', min: 1, max: 2147483647 },
    { chave: 'placar_a', rotulo: 'O placar do time A', tipo: 'inteiro', min: 0, max: 999 },
    { chave: 'placar_b', rotulo: 'O placar do time B', tipo: 'inteiro', min: 0, max: 999 },
    { chave: 'status', rotulo: 'O status', tipo: 'opcao', opcoes: STATUS_PARTIDA },
    { chave: 'data_hora', rotulo: 'A data e hora', tipo: 'datahora', opcional: true }
  ],
  // Os dois times precisam ser diferentes e estar inscritos no campeonato
  antesDeSalvar: async (d) => {
    if (d.time_a_id === d.time_b_id) return 'Escolha dois times diferentes.';
    const { data } = await supabaseAdmin
      .from('inscricoes').select('time_id').eq('campeonato_id', d.campeonato_id).in('time_id', [d.time_a_id, d.time_b_id]);
    if ((data || []).length !== 2) return 'Os dois times precisam estar inscritos no campeonato escolhido.';
    return null;
  }
});

// --- TIMES ----------------------------------------------------------------------
crud(router, {
  caminho: '/teams',
  tabela: 'times',
  listar: async () => {
    const { data, error } = await supabaseAdmin
      .from('times').select('*, usuarios(id)').order('pontos', { ascending: false });
    return { data: (data || []).map(({ usuarios, ...t }) => ({ ...t, membros: usuarios.length })), error };
  },
  regras: [
    { chave: 'nome', rotulo: 'O nome', tipo: 'texto', min: 3, max: 40 },
    { chave: 'tag', rotulo: 'A tag', tipo: 'texto', min: 2, max: 5, maiusculas: true, regex: /^[A-Za-z0-9]+$/, regexMsg: 'A tag só pode ter letras e números.' },
    { chave: 'jogo', rotulo: 'O jogo', tipo: 'texto', max: 40 },
    { chave: 'descricao', rotulo: 'A descrição', tipo: 'texto', max: 300, opcional: true },
    { chave: 'pontos', rotulo: 'Os pontos', tipo: 'inteiro', min: 0, max: 1000000 }
  ]
});

// --- JOGADORES (listar, editar, excluir; quem cria a conta é o próprio jogador) --------
router.get('/users', asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('usuarios')
    .select('id, nick, jogo, pontos, vitorias, derrotas, time_id, admin, times(nome)')
    .order('pontos', { ascending: false });
  if (error) {
    if (error.code === '42703') return responderErro(res, error);
    return res.status(500).json({ error: 'Não foi possível carregar os jogadores.' });
  }

  // E-mails ficam no Supabase Auth; mostramos só para o admin.
  const emails = {};
  try {
    const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of lista?.users || []) emails[u.id] = u.email;
  } catch (err) { /* sem e-mail, sem problema */ }

  res.json(data.map(({ times, ...u }) => ({ ...u, time_nome: times?.nome || null, email: emails[u.id] || null })));
}));

router.put('/users/:id', asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Identificador inválido.' });

  const v = validar(req.body, [
    { chave: 'nick', rotulo: 'O nickname', tipo: 'texto', min: 3, max: 30, regex: NICK_REGEX, regexMsg: 'O nickname deve ter de 3 a 30 caracteres (letras, números, _ . -).' },
    { chave: 'jogo', rotulo: 'O jogo', tipo: 'texto', max: 40 },
    { chave: 'pontos', rotulo: 'Os pontos', tipo: 'inteiro', min: 0, max: 1000000 },
    { chave: 'vitorias', rotulo: 'As vitórias', tipo: 'inteiro', min: 0, max: 100000 },
    { chave: 'derrotas', rotulo: 'As derrotas', tipo: 'inteiro', min: 0, max: 100000 },
    { chave: 'time_id', rotulo: 'A equipe', tipo: 'inteiro', min: 1, max: 2147483647, opcional: true },
    { chave: 'admin', rotulo: 'A permissão de admin', tipo: 'booleano' }
  ]);
  if (v.erro) return res.status(400).json({ error: v.erro });

  // Trava de segurança: o admin não pode tirar a própria permissão por engano
  if (id === req.user.id && v.dados.admin === false) {
    return res.status(400).json({ error: 'Você não pode remover a sua própria permissão de administrador.' });
  }

  const { data, error } = await supabaseAdmin.from('usuarios').update(v.dados).eq('id', id).select('id');
  if (error) return responderErro(res, error);
  if (!data?.length) return res.status(404).json({ error: 'Jogador não encontrado.' });
  res.json({ message: 'Alterações salvas.' });
}));

router.delete('/users/:id', asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Identificador inválido.' });
  if (id === req.user.id) return res.status(400).json({ error: 'Para excluir a sua própria conta, use a página Meu perfil.' });

  const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (error) return res.status(400).json({ error: 'Não foi possível excluir o jogador.' });
  res.json({ message: 'Jogador excluído.' });
}));

module.exports = router;
