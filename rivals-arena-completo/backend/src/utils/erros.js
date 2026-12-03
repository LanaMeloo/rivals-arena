// Traduz erros do PostgreSQL/Supabase para mensagens que o usuário entende.
const UNICOS = {
  times_nome_key: 'Já existe uma equipe com esse nome.',
  times_tag_key: 'Essa tag já está em uso por outra equipe.',
  usuarios_nick_key: 'Esse nickname já está em uso.',
  idx_usuarios_nick_lower: 'Esse nickname já está em uso.',
  inscricoes_time_id_campeonato_id_key: 'Essa equipe já está inscrita neste campeonato.'
};

function responderErro(res, error, padrao = 'Não foi possível salvar.') {
  const msg = error?.message || '';
  if (error?.code === '23505') {
    const chave = Object.keys(UNICOS).find(k => msg.includes(k));
    return res.status(409).json({ error: chave ? UNICOS[chave] : 'Já existe um registro igual a esse.' });
  }
  if (error?.code === '23503') {
    return res.status(400).json({ error: 'Algum item relacionado não existe (time, campeonato, jogo...).' });
  }
  if (error?.code === '23514') {
    return res.status(400).json({ error: 'Algum valor não é permitido.' });
  }
  if (error?.code === '42703') {
    return res.status(500).json({ error: 'Falta uma coluna no banco. Rode o 03_admin.sql no SQL Editor do Supabase.' });
  }
  console.error('Erro de banco:', error);
  return res.status(400).json({ error: padrao });
}

module.exports = { responderErro };
