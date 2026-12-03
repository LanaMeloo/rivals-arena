const { supabaseAdmin } = require('../config/supabase');

const CAMPOS = 'id, nick, jogo, pontos, vitorias, derrotas, time_id, times(id, nome, tag, jogo)';

// Perfil do usuário logado, já com os dados da equipe (se tiver).
// Se a coluna "admin" ainda não existe (03_admin.sql não foi rodado), o site continua
// funcionando normalmente e todo mundo é tratado como não-admin.
async function getPerfil(userId) {
  let { data, error } = await supabaseAdmin
    .from('usuarios').select(`${CAMPOS}, admin`).eq('id', userId).maybeSingle();

  if (error && error.code === '42703') {
    ({ data, error } = await supabaseAdmin.from('usuarios').select(CAMPOS).eq('id', userId).maybeSingle());
    if (data) data.admin = false;
  }
  if (error) throw error;
  return data;
}

module.exports = { getPerfil };
