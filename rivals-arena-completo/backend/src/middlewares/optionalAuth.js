const { createAuthClient } = require('../config/supabase');

// Igual ao requireAuth, mas sem bloquear: se houver token válido, preenche req.user;
// se não houver (ou for inválido), segue como visitante.
module.exports = async function optionalAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const { data } = await createAuthClient().auth.getUser(header.split(' ')[1]);
      if (data?.user) req.user = data.user;
    }
  } catch (err) {
    // ignora: vira visitante
  }
  next();
};
