// Painel de administração. Usa as funções globais de app.js (api, esc, icon, head...).
// ATENÇÃO: esconder esta página de quem não é admin é só aparência. Quem protege os
// dados de verdade é o backend (rotas /api/admin exigem permissão de admin no banco).

const ROTULO_CAMP = { aberto: 'Inscrições abertas', andamento: 'Em andamento', encerrado: 'Encerrado' };
const ROTULO_PARTIDA = { agendada: 'Agendada', ao_vivo: 'Ao vivo', finalizada: 'Finalizada' };
const CLASSE_STATUS = { aberto: '', andamento: 'purple', encerrado: 'gray', agendada: '', ao_vivo: 'purple', finalizada: 'gray' };

const chipStatus = (valor, rotulos) =>
  `<span class="status ${CLASSE_STATUS[valor] || ''}">${esc(rotulos[valor] || valor)}</span>`;

const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');

const dataHoraBR = (iso) => (iso
  ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

// ISO (UTC) -> valor do <input type="datetime-local"> no fuso do navegador
const paraCampoDataHora = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const opcoes = (lista) => lista.map(([value, label]) => ({ value, label }));
const jogosOpcoes = () => games.map(g => ({ value: g.name, label: g.name }));

// ---------------------------------------------------------------------------
// Componente genérico: tabela + formulário de criar/editar + excluir
// ---------------------------------------------------------------------------
function crudView(host, cfg) {
  const st = { rows: [], extra: {}, editing: null, msg: '', erro: false, carregando: true };

  const campoHTML = (f, valor) => {
    const v = valor ?? '';
    const req = f.required ? ' required' : '';
    const attrs = `name="${f.name}"${req}${f.maxlength ? ` maxlength="${f.maxlength}"` : ''}`;
    let controle;
    switch (f.type) {
      case 'select':
        controle = `<select ${attrs}>${f.options.map(o => `<option value="${esc(o.value)}"${String(o.value) === String(v) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
        break;
      case 'textarea':
        controle = `<textarea ${attrs}>${esc(v)}</textarea>`;
        break;
      case 'checkbox':
        return `<div class="field check${f.wide ? ' wide' : ''}"><label><input type="checkbox" name="${f.name}"${v ? ' checked' : ''}> ${esc(f.label)}</label>${f.help ? `<div class="tiny muted">${esc(f.help)}</div>` : ''}</div>`;
      case 'number':
        controle = `<input type="number" ${attrs} value="${esc(v)}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}>`;
        break;
      case 'date':
        controle = `<input type="date" ${attrs} value="${esc(v)}">`;
        break;
      case 'datetime':
        controle = `<input type="datetime-local" ${attrs} value="${esc(v)}">`;
        break;
      default:
        controle = `<input type="text" ${attrs} value="${esc(v)}">`;
    }
    return `<div class="field${f.wide ? ' wide' : ''}"><label>${esc(f.label)}</label>${controle}${f.help ? `<div class="tiny muted">${esc(f.help)}</div>` : ''}</div>`;
  };

  const formHTML = () => {
    if (!st.editing) return '';
    const novo = st.editing === 'novo';
    const valores = novo ? (cfg.defaults || {}) : cfg.values(st.editing);
    const campos = cfg.fields(st.extra);
    return `<form class="panel admin-form" id="crudForm">
      <div class="panel-head"><h2>${novo ? `Novo ${cfg.singular}` : `Editar ${cfg.singular}`}</h2></div>
      <div class="form-grid">${campos.map(f => campoHTML(f, valores[f.name])).join('')}</div>
      <div class="btn-row"><button class="btn btn-primary">${novo ? 'Criar' : 'Salvar alterações'}</button><button type="button" class="btn btn-dark" id="crudCancel">Cancelar</button></div>
    </form>`;
  };

  const tabelaHTML = () => {
    if (st.carregando) return '<p class="muted">Carregando...</p>';
    const cols = cfg.columns(st.extra);
    if (!st.rows.length) return `<div class="empty">Nada por aqui ainda.${cfg.canCreate ? ` Use "Novo ${esc(cfg.singular)}" para começar.` : ''}</div>`;
    return `<div class="table-wrap"><table class="admin-table"><thead><tr>${cols.map(c => `<th>${c.label}</th>`).join('')}<th class="col-actions">Ações</th></tr></thead><tbody>${st.rows.map(r => `<tr>${cols.map(c => `<td>${c.cell(r)}</td>`).join('')}<td class="col-actions"><button class="btn btn-dark btn-sm" data-edit="${esc(r.id)}">Editar</button>${cfg.canDelete ? `<button class="btn btn-danger btn-sm" data-del="${esc(r.id)}">Excluir</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  };

  const render = () => {
    host.innerHTML = `<div class="admin-bar"><div><h2 class="section-title">${cfg.titulo}</h2>${cfg.dica ? `<p class="muted tiny">${cfg.dica}</p>` : ''}</div>${cfg.canCreate ? `<button class="btn btn-primary" id="crudNew">Novo ${esc(cfg.singular)}</button>` : ''}</div>`
      + (st.msg ? `<div class="notice${st.erro ? ' error' : ''}">${esc(st.msg)}</div>` : '')
      + formHTML()
      + tabelaHTML();
    const form = host.querySelector('#crudForm');
    if (form) form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const carregar = async () => {
    try {
      const r = await cfg.load();
      st.rows = r.rows;
      st.extra = r.extra || {};
    } catch (err) {
      st.msg = err.message;
      st.erro = true;
    }
    st.carregando = false;
    render();
  };

  const avisar = (msg, erro = false) => { st.msg = msg; st.erro = erro; };

  host.onclick = async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.id === 'crudNew') { st.editing = 'novo'; avisar(''); render(); return; }
    if (btn.id === 'crudCancel') { st.editing = null; render(); return; }

    if (btn.dataset.edit) {
      st.editing = st.rows.find(r => String(r.id) === btn.dataset.edit) || null;
      avisar('');
      render();
      return;
    }

    if (btn.dataset.del) {
      const linha = st.rows.find(r => String(r.id) === btn.dataset.del);
      if (!linha || !confirm(cfg.confirmDelete(linha))) return;
      try {
        const r = await api('DELETE', `${cfg.base}/${linha.id}`);
        avisar(r.message);
        await carregar();
      } catch (err) { avisar(err.message, true); render(); }
    }
  };

  host.onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const campos = cfg.fields(st.extra);
    const corpo = {};
    for (const f of campos) {
      const el = form.elements[f.name];
      if (f.type === 'checkbox') corpo[f.name] = el.checked;
      else if (f.type === 'number') corpo[f.name] = el.value === '' ? '' : Number(el.value);
      else if (f.type === 'datetime') corpo[f.name] = el.value ? new Date(el.value).toISOString() : '';
      else corpo[f.name] = el.value;
    }
    const novo = st.editing === 'novo';
    try {
      const r = novo ? await api('POST', cfg.base, corpo) : await api('PUT', `${cfg.base}/${st.editing.id}`, corpo);
      st.editing = null;
      avisar(r.message);
      await carregar();
    } catch (err) {
      avisar(err.message, true);
      const aviso = host.querySelector('.notice');
      // mantém o formulário aberto e mostra o erro sem perder o que foi digitado
      if (aviso) { aviso.textContent = err.message; aviso.classList.add('error'); }
      else form.insertAdjacentHTML('afterbegin', `<div class="notice error">${esc(err.message)}</div>`);
    }
  };

  render();
  carregar();
}

// ---------------------------------------------------------------------------
// Configuração de cada aba
// ---------------------------------------------------------------------------
const ABAS_ADMIN = {
  campeonatos: () => ({
    titulo: 'Campeonatos',
    singular: 'campeonato',
    dica: 'Crie torneios, mude o status (abrir, iniciar, encerrar) e acompanhe as inscrições.',
    base: '/admin/championships',
    canCreate: true,
    canDelete: true,
    load: async () => ({ rows: await api('GET', '/admin/championships') }),
    columns: () => [
      { label: 'Nome', cell: r => `<strong>${esc(r.nome)}</strong>` },
      { label: 'Jogo', cell: r => esc(r.jogo) },
      { label: 'Status', cell: r => chipStatus(r.status, ROTULO_CAMP) },
      { label: 'Inscritos', cell: r => `${r.inscritos} / ${r.vagas}` },
      { label: 'Início', cell: r => dataBR(r.data_inicio) },
      { label: 'Prêmio', cell: r => esc(r.premio || '—') }
    ],
    fields: () => [
      { name: 'nome', label: 'Nome', type: 'text', required: true, maxlength: 80 },
      { name: 'jogo', label: 'Jogo', type: 'select', options: jogosOpcoes() },
      { name: 'status', label: 'Status', type: 'select', options: opcoes(Object.entries(ROTULO_CAMP)) },
      { name: 'premio', label: 'Premiação', type: 'text', maxlength: 40 },
      { name: 'vagas', label: 'Vagas', type: 'number', required: true, min: 2, max: 256 },
      { name: 'data_inicio', label: 'Data de início', type: 'date' },
      { name: 'descricao', label: 'Descrição', type: 'textarea', maxlength: 400, wide: true }
    ],
    values: r => ({ nome: r.nome, jogo: r.jogo, status: r.status, premio: r.premio || '', vagas: r.vagas, data_inicio: r.data_inicio || '', descricao: r.descricao || '' }),
    defaults: { jogo: games[0].name, status: 'aberto', vagas: 16 },
    confirmDelete: r => `Excluir "${r.nome}"? As inscrições e as partidas deste campeonato também serão apagadas.`
  }),

  partidas: () => ({
    titulo: 'Partidas',
    singular: 'partida',
    dica: 'Agende confrontos e lance o placar. Os dois times precisam estar inscritos no campeonato.',
    base: '/admin/matches',
    canCreate: true,
    canDelete: true,
    load: async () => {
      const [rows, camps, times] = await Promise.all([
        api('GET', '/admin/matches'), api('GET', '/admin/championships'), api('GET', '/admin/teams')
      ]);
      return { rows, extra: { camps, times } };
    },
    columns: () => [
      { label: 'Confronto', cell: r => `${esc(r.time_a?.nome)} <b class="placar">${r.placar_a} × ${r.placar_b}</b> ${esc(r.time_b?.nome)}` },
      { label: 'Campeonato', cell: r => esc(r.campeonatos?.nome || '—') },
      { label: 'Status', cell: r => chipStatus(r.status, ROTULO_PARTIDA) },
      { label: 'Data', cell: r => dataHoraBR(r.data_hora) }
    ],
    fields: ({ camps, times }) => [
      { name: 'campeonato_id', label: 'Campeonato', type: 'select', options: camps.map(c => ({ value: c.id, label: `${c.nome} (${c.jogo})` })) },
      { name: 'status', label: 'Status', type: 'select', options: opcoes(Object.entries(ROTULO_PARTIDA)) },
      { name: 'time_a_id', label: 'Time A', type: 'select', options: times.map(t => ({ value: t.id, label: `${t.nome} (${t.jogo})` })) },
      { name: 'time_b_id', label: 'Time B', type: 'select', options: times.map(t => ({ value: t.id, label: `${t.nome} (${t.jogo})` })) },
      { name: 'placar_a', label: 'Placar do time A', type: 'number', required: true, min: 0, max: 999 },
      { name: 'placar_b', label: 'Placar do time B', type: 'number', required: true, min: 0, max: 999 },
      { name: 'data_hora', label: 'Data e hora', type: 'datetime', help: 'No seu fuso horário.' }
    ],
    values: r => ({ campeonato_id: r.campeonato_id, status: r.status, time_a_id: r.time_a_id, time_b_id: r.time_b_id, placar_a: r.placar_a, placar_b: r.placar_b, data_hora: paraCampoDataHora(r.data_hora) }),
    defaults: { status: 'agendada', placar_a: 0, placar_b: 0 },
    confirmDelete: r => `Excluir a partida ${r.time_a?.nome} × ${r.time_b?.nome}?`
  }),

  times: () => ({
    titulo: 'Times',
    singular: 'time',
    dica: 'Ajuste nome, tag e pontuação. Excluir um time remove também as inscrições e partidas dele.',
    base: '/admin/teams',
    canCreate: true,
    canDelete: true,
    load: async () => ({ rows: await api('GET', '/admin/teams') }),
    columns: () => [
      { label: 'Time', cell: r => `<strong>${esc(r.nome)}</strong>` },
      { label: 'Tag', cell: r => esc(r.tag) },
      { label: 'Jogo', cell: r => esc(r.jogo) },
      { label: 'Integrantes', cell: r => r.membros },
      { label: 'Pontos', cell: r => r.pontos }
    ],
    fields: () => [
      { name: 'nome', label: 'Nome', type: 'text', required: true, maxlength: 40 },
      { name: 'tag', label: 'Tag', type: 'text', required: true, maxlength: 5, help: 'De 2 a 5 letras ou números.' },
      { name: 'jogo', label: 'Jogo', type: 'select', options: jogosOpcoes() },
      { name: 'pontos', label: 'Pontos', type: 'number', required: true, min: 0, max: 1000000 },
      { name: 'descricao', label: 'Descrição', type: 'textarea', maxlength: 300, wide: true }
    ],
    values: r => ({ nome: r.nome, tag: r.tag, jogo: r.jogo, pontos: r.pontos, descricao: r.descricao || '' }),
    defaults: { jogo: games[0].name, pontos: 0 },
    confirmDelete: r => `Excluir o time "${r.nome}"? Inscrições e partidas dele serão apagadas, e os integrantes ficarão sem equipe.`
  }),

  jogadores: () => ({
    titulo: 'Jogadores',
    singular: 'jogador',
    dica: 'As contas são criadas pelos próprios jogadores no cadastro. Aqui você ajusta pontos, equipe e permissões.',
    base: '/admin/users',
    canCreate: false,
    canDelete: true,
    load: async () => {
      const [rows, times] = await Promise.all([api('GET', '/admin/users'), api('GET', '/admin/teams')]);
      return { rows, extra: { times } };
    },
    columns: () => [
      { label: 'Jogador', cell: r => `<strong>${esc(r.nick)}</strong>${r.admin ? ' <span class="status purple">admin</span>' : ''}<div class="tiny muted">${esc(r.email || '')}</div>` },
      { label: 'Jogo', cell: r => esc(r.jogo) },
      { label: 'Equipe', cell: r => esc(r.time_nome || 'Sem equipe') },
      { label: 'Pontos', cell: r => r.pontos },
      { label: 'V / D', cell: r => `${r.vitorias} / ${r.derrotas}` }
    ],
    fields: ({ times }) => [
      { name: 'nick', label: 'Nickname', type: 'text', required: true, maxlength: 30 },
      { name: 'jogo', label: 'Jogo principal', type: 'select', options: jogosOpcoes() },
      { name: 'time_id', label: 'Equipe', type: 'select', options: [{ value: '', label: 'Sem equipe' }, ...times.map(t => ({ value: t.id, label: `${t.nome} (${t.jogo})` }))] },
      { name: 'pontos', label: 'Pontos', type: 'number', required: true, min: 0, max: 1000000 },
      { name: 'vitorias', label: 'Vitórias', type: 'number', required: true, min: 0, max: 100000 },
      { name: 'derrotas', label: 'Derrotas', type: 'number', required: true, min: 0, max: 100000 },
      { name: 'admin', label: 'Administrador', type: 'checkbox', help: 'Dá acesso total a este painel. Conceda só a quem você confia.', wide: true }
    ],
    values: r => ({ nick: r.nick, jogo: r.jogo, time_id: r.time_id ?? '', pontos: r.pontos, vitorias: r.vitorias, derrotas: r.derrotas, admin: r.admin }),
    confirmDelete: r => `Excluir a conta de "${r.nick}"? O perfil e as publicações dele também serão apagados. Isso não pode ser desfeito.`
  })
};

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------
function adminPage() {
  const content = $("#content");
  const session = getSession();

  if (!session?.profile) {
    content.innerHTML = head("ÁREA RESTRITA", "PAINEL ADMIN", "")
      + '<div class="notice">Entre na sua conta para continuar. <a href="login.html" style="color:var(--lime)">Entrar</a></div>';
    return;
  }
  if (!session.profile.admin) {
    content.innerHTML = head("ÁREA RESTRITA", "PAINEL ADMIN", "")
      + '<div class="notice">Esta área é só para administradores.</div>';
    return;
  }

  const abas = [['campeonatos', 'Campeonatos'], ['partidas', 'Partidas'], ['times', 'Times'], ['jogadores', 'Jogadores']];
  const hash = location.hash.slice(1);
  const atual = abas.some(a => a[0] === hash) ? hash : 'campeonatos';

  content.innerHTML = head("ÁREA RESTRITA", "PAINEL ADMIN", "Gerencie campeonatos, partidas, times e jogadores.")
    + `<nav class="tabs" aria-label="Seções do painel">${abas.map(([k, nome]) => `<a class="tab${k === atual ? ' active' : ''}" href="#${k}">${nome}</a>`).join('')}</nav><div id="adminHost"></div>`;

  window.onhashchange = adminPage;
  crudView($("#adminHost"), ABAS_ADMIN[atual]());
}
