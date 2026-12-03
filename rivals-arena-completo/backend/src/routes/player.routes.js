// Ações do jogador logado: editar perfil, gerenciar equipe, cancelar inscrição,
// editar/apagar posts. Tudo exige login; o que é "só do dono" é conferido aqui.
const express = require('express');
const router = express.Router();
const { supabase, supabaseAdmin } = require('../config/supabase');
const requireAuth = require('../middlewares/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');
const { NICK_REGEX, idParam, validar } = require('../utils/validate');
const { responderErro } = require('../utils/erros');
const { getPerfil } = require('../utils/perfil');
const { criarTime } = require('../utils/times');
const f = require('../utils/format');

// --- PERFIL -------------------------------------------------------------------
router.put('/profile', requireAuth, asyncHandler(async (req, res) => {
  const update = {};

  if (req.body.nick !== undefined) {
    const nick = String(req.body.nick).trim();
    if (!NICK_REGEX.test(nick)) {
      return res.status(400).json({ error: 'O nickname deve ter de 3 a 30 caracteres (letras, números, _ . -).' });
    }
    update.nick = nick;
  }

  if (req.body.jogo !== undefined) {
    const { data: jogo } = await supabase.from('jogos').select('nome').eq('nome', String(req.body.jogo)).maybeSingle();
    if (!jogo) return res.status(400).json({ error: 'Jogo inválido.' });
    update.jogo = jogo.nome;
  }

  if (!Object.keys(update).length) return res.status(400).json({ error: 'Nada para atualizar.' });

  const { error } = await supabaseAdmin.from('usuarios').update(update).eq('id', req.user.id);
  if (error) return responderErro(res, error, 'Não foi possível atualizar o perfil.');

  res.json({ message: 'Perfil atualizado.', profile: await getPerfil(req.user.id) });
}));

// Apagar a própria conta (apaga também o perfil e as publicações, por causa do ON DELETE CASCADE)
router.delete('/profile', requireAuth, asyncHandler(async (req, res) => {
  const { error } = await supabaseAdmin.auth.admin.deleteUser(req.user.id);
  if (error) return res.status(400).json({ error: 'Não foi possível excluir a conta.' });
  res.json({ message: 'Conta excluída.' });
}));

// Inscrições da equipe do jogador
router.get('/me/inscricoes', requireAuth, asyncHandler(async (req, res) => {
  const perfil = await getPerfil(req.user.id);
  if (!perfil?.time_id) return res.json([]);

  const { data, error } = await supabase
    .from('inscricoes')
    .select('id, campeonato_id, campeonatos(nome, jogo, status)')
    .eq('time_id', perfil.time_id)
    .order('id', { ascending: false });
  if (error) return res.status(500).json({ error: 'Não foi possível carregar as inscrições.' });

  res.json(data.map(i => ({
    championshipId: i.campeonato_id,
    name: i.campeonatos?.nome,
    game: i.campeonatos?.jogo,
    status: f.STATUS_CAMPEONATO[i.campeonatos?.status],
    canCancel: i.campeonatos?.status === 'aberto'
  })));
}));

// --- EQUIPE ---------------------------------------------------------------------
const REGRAS_TIME = [
  { chave: 'nome', rotulo: 'O nome da equipe', tipo: 'texto', min: 3, max: 40 },
  { chave: 'descricao', rotulo: 'A descrição', tipo: 'texto', max: 300, opcional: true }
];

// Criar equipe (só quem ainda não tem uma). O jogo da equipe é o jogo principal do jogador.
router.post('/teams', requireAuth, asyncHandler(async (req, res) => {
  const perfil = await getPerfil(req.user.id);
  if (!perfil) return res.status(403).json({ error: 'Perfil não encontrado.' });
  if (perfil.time_id) return res.status(400).json({ error: 'Você já faz parte de uma equipe. Saia dela para criar outra.' });

  const v = validar(req.body, REGRAS_TIME);
  if (v.erro) return res.status(400).json({ error: v.erro });

  const r = await criarTime({ nome: v.dados.nome, jogo: perfil.jogo, descricao: v.dados.descricao });
  if (r.erro) return res.status(r.status).json({ error: r.erro });

  await supabaseAdmin.from('usuarios').update({ time_id: r.time.id }).eq('id', perfil.id);
  res.status(201).json({ message: `Equipe "${r.time.nome}" criada!`, team: r.time });
}));

// Sair da equipe (declarada antes de /teams/:id/... para não confundir "leave" com um id)
router.post('/teams/leave', requireAuth, asyncHandler(async (req, res) => {
  const perfil = await getPerfil(req.user.id);
  if (!perfil?.time_id) return res.status(400).json({ error: 'Você não está em nenhuma equipe.' });

  const { error } = await supabaseAdmin.from('usuarios').update({ time_id: null }).eq('id', perfil.id);
  if (error) return responderErro(res, error);
  res.json({ message: 'Você saiu da equipe.' });
}));

// Entrar em uma equipe existente do mesmo jogo
router.post('/teams/:id/join', requireAuth, asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return res.status(400).json({ error: 'Equipe inválida.' });

  const perfil = await getPerfil(req.user.id);
  if (!perfil) return res.status(403).json({ error: 'Perfil não encontrado.' });
  if (perfil.time_id) return res.status(400).json({ error: 'Você já faz parte de uma equipe. Saia dela antes de entrar em outra.' });

  const { data: time } = await supabase.from('times').select('id, nome, jogo').eq('id', id).maybeSingle();
  if (!time) return res.status(404).json({ error: 'Equipe não encontrada.' });
  if (time.jogo !== perfil.jogo) {
    return res.status(400).json({ error: `Essa equipe joga ${time.jogo}, e o seu jogo principal é ${perfil.jogo}.` });
  }

  const { error } = await supabaseAdmin.from('usuarios').update({ time_id: id }).eq('id', perfil.id);
  if (error) return responderErro(res, error);
  res.json({ message: `Você entrou em ${time.nome}!` });
}));

// Editar nome/descrição da equipe (integrantes da própria equipe ou admin)
router.put('/teams/:id', requireAuth, asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return res.status(400).json({ error: 'Equipe inválida.' });

  const perfil = await getPerfil(req.user.id);
  if (!perfil) return res.status(403).json({ error: 'Perfil não encontrado.' });
  if (perfil.time_id !== id && !perfil.admin) {
    return res.status(403).json({ error: 'Só integrantes da equipe podem editá-la.' });
  }

  const v = validar(req.body, REGRAS_TIME);
  if (v.erro) return res.status(400).json({ error: v.erro });

  const { data, error } = await supabaseAdmin
    .from('times').update(v.dados).eq('id', id).select('id, nome, tag, jogo, descricao').maybeSingle();
  if (error) return responderErro(res, error);
  if (!data) return res.status(404).json({ error: 'Equipe não encontrada.' });
  res.json({ message: 'Equipe atualizada.', team: data });
}));

// Cancelar a inscrição da própria equipe (só enquanto as inscrições estão abertas)
router.delete('/championships/:id/register', requireAuth, asyncHandler(async (req, res) => {
  const campId = idParam(req.params.id);
  if (!campId) return res.status(400).json({ error: 'Campeonato inválido.' });

  const perfil = await getPerfil(req.user.id);
  if (!perfil?.time_id) return res.status(400).json({ error: 'Você não está em nenhuma equipe.' });

  const { data: camp } = await supabase.from('campeonatos').select('id, nome, status').eq('id', campId).maybeSingle();
  if (!camp) return res.status(404).json({ error: 'Campeonato não encontrado.' });
  if (camp.status !== 'aberto') {
    return res.status(400).json({ error: 'Só dá para cancelar enquanto as inscrições estão abertas.' });
  }

  const { data, error } = await supabaseAdmin
    .from('inscricoes').delete().eq('time_id', perfil.time_id).eq('campeonato_id', campId).select('id');
  if (error) return responderErro(res, error);
  if (!data?.length) return res.status(404).json({ error: 'Sua equipe não estava inscrita neste campeonato.' });

  res.json({ message: `Inscrição cancelada em ${camp.nome}.` });
}));

// --- PUBLICAÇÕES ----------------------------------------------------------------
const REGRAS_POST = [
  { chave: 'text', rotulo: 'A mensagem', tipo: 'texto', max: 280 }
];

async function carregarPostEPermissao(req, res) {
  const id = idParam(req.params.id);
  if (!id) { res.status(400).json({ error: 'Publicação inválida.' }); return null; }

  const [{ data: post }, perfil] = await Promise.all([
    supabase.from('publicacoes').select('id, usuario_id').eq('id', id).maybeSingle(),
    getPerfil(req.user.id)
  ]);
  if (!post) { res.status(404).json({ error: 'Publicação não encontrada.' }); return null; }
  if (post.usuario_id !== req.user.id && !perfil?.admin) {
    res.status(403).json({ error: 'Você só pode mexer nas suas próprias publicações.' });
    return null;
  }
  return post;
}

router.put('/posts/:id', requireAuth, asyncHandler(async (req, res) => {
  const post = await carregarPostEPermissao(req, res);
  if (!post) return;

  const v = validar(req.body, REGRAS_POST);
  if (v.erro) return res.status(400).json({ error: v.erro });

  const update = { texto: v.dados.text };
  if (req.body.tag !== undefined) update.categoria = f.ROTULO_PARA_CATEGORIA[req.body.tag] || 'discussao';

  const { error } = await supabaseAdmin.from('publicacoes').update(update).eq('id', post.id);
  if (error) return responderErro(res, error);
  res.json({ message: 'Publicação atualizada.' });
}));

router.delete('/posts/:id', requireAuth, asyncHandler(async (req, res) => {
  const post = await carregarPostEPermissao(req, res);
  if (!post) return;

  const { error } = await supabaseAdmin.from('publicacoes').delete().eq('id', post.id);
  if (error) return responderErro(res, error);
  res.json({ message: 'Publicação apagada.' });
}));

module.exports = router;
