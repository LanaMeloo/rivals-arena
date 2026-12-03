// Validação de dados que chegam do navegador. Nada que vem de fora é confiável:
// cada campo é conferido (tipo, tamanho, valores permitidos) antes de ir para o banco,
// e só os campos listados nas regras são aceitos (evita que alguém envie "admin: true").

const NICK_REGEX = /^[\p{L}\p{N}_.-]{3,30}$/u;

function idParam(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// regras: [{ chave, rotulo, tipo, min, max, opcoes, opcional, regex, regexMsg, maiusculas }]
// tipos: texto | inteiro | opcao | data | datahora | booleano
function validar(body, regras, { parcial = false } = {}) {
  const dados = {};
  for (const r of regras) {
    const v = body ? body[r.chave] : undefined;
    if (v === undefined && parcial) continue;

    const vazio = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (vazio) {
      if (r.opcional) { dados[r.chave] = null; continue; }
      return { erro: `${r.rotulo} é obrigatório.` };
    }

    switch (r.tipo) {
      case 'texto': {
        const s = String(v).trim();
        const min = r.min ?? 1;
        if (s.length < min || s.length > r.max) {
          return { erro: `${r.rotulo} deve ter entre ${min} e ${r.max} caracteres.` };
        }
        if (r.regex && !r.regex.test(s)) return { erro: r.regexMsg || `${r.rotulo} tem formato inválido.` };
        dados[r.chave] = r.maiusculas ? s.toUpperCase() : s;
        break;
      }
      case 'inteiro': {
        const n = typeof v === 'number' ? v : Number(String(v).trim());
        if (!Number.isInteger(n) || n < r.min || n > r.max) {
          return { erro: `${r.rotulo} deve ser um número inteiro entre ${r.min} e ${r.max}.` };
        }
        dados[r.chave] = n;
        break;
      }
      case 'opcao': {
        if (!r.opcoes.includes(v)) return { erro: `${r.rotulo} inválido.` };
        dados[r.chave] = v;
        break;
      }
      case 'data': {
        const s = String(v).trim();
        const d = new Date(`${s}T00:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
          return { erro: `${r.rotulo} deve ser uma data válida (AAAA-MM-DD).` };
        }
        dados[r.chave] = s;
        break;
      }
      case 'datahora': {
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return { erro: `${r.rotulo} deve ser uma data e hora válidas.` };
        dados[r.chave] = d.toISOString();
        break;
      }
      case 'booleano': {
        if (typeof v !== 'boolean') return { erro: `${r.rotulo} deve ser verdadeiro ou falso.` };
        dados[r.chave] = v;
        break;
      }
      default:
        return { erro: `Regra desconhecida para ${r.rotulo}.` };
    }
  }
  return { dados };
}

module.exports = { NICK_REGEX, idParam, validar };
