const { getPerfil } = require('../utils/perfil');

// Use SEMPRE depois do requireAuth. A checagem é feita no servidor, no banco:
// esconder o botão no site é só aparência, quem protege é este middleware.
module.exports = async function requireAdmin(req, res, next) {
  try {
    const perfil = await getPerfil(req.user.id);
    if (!perfil || !perfil.admin) {
      return res.status(403).json({ error: 'Acesso restrito a administradores.' });
    }
    req.perfil = perfil;
    next();
  } catch (err) {
    if (err?.code === '42703') {
      return res.status(500).json({ error: 'A coluna "admin" não existe. Rode o 03_admin.sql no SQL Editor do Supabase.' });
    }
    next(err);
  }
};
