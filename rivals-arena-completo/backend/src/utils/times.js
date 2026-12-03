const { supabaseAdmin } = require('../config/supabase');

// Cria um time gerando a tag (3 letras do nome; se já existir, tenta com número no fim).
async function criarTime({ nome, jogo, descricao = null }) {
  const base = nome.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  for (let i = 0; i < 10; i++) {
    const tag = i === 0 ? base : base + i;
    const { data, error } = await supabaseAdmin
      .from('times')
      .insert([{ nome, tag, jogo, descricao: descricao || null }])
      .select('id, nome, tag, jogo')
      .single();
    if (!error) return { time: data };
    if (error.code === '23505' && error.message.includes('times_nome_key')) {
      return { erro: 'Já existe uma equipe com esse nome.', status: 409 };
    }
    if (error.code !== '23505') return { erro: 'Não foi possível criar a equipe.', status: 400 };
    // tag repetida: tenta a próxima variação
  }
  return { erro: 'Não foi possível gerar uma tag para a equipe.', status: 400 };
}

module.exports = { criarTime };
