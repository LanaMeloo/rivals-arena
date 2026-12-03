// Página "Meu perfil": dados do jogador, equipe e inscrições.
// Usa as funções globais de app.js (api, esc, icon, head, getSession...).

async function profilePage(flash = '') {
  const content = $("#content");
  const session = getSession();

  if (!session?.profile) {
    content.innerHTML = head("SEUS DADOS", "MEU PERFIL", "Entre na sua conta para ver e editar seus dados.")
      + '<div class="notice">Você precisa estar logado. <a href="login.html" style="color:var(--lime)">Entrar</a> ou <a href="cadastro.html" style="color:var(--lime)">criar uma conta</a>.</div>';
    return;
  }

  let perfil, time, inscricoes;
  try {
    const me = await api('GET', '/auth/me');
    perfil = me.profile;
    time = me.team;
    inscricoes = await api('GET', '/me/inscricoes');
    // guarda a versão mais nova (nick, equipe, admin)
    localStorage.setItem('ra_session', JSON.stringify({ ...getSession(), profile: perfil, team: time }));
  } catch (err) {
    content.innerHTML = head("SEUS DADOS", "MEU PERFIL", "") + `<div class="notice">${esc(err.message)}</div>`;
    return;
  }

  const jogos = games.map(g => `<option${g.name === perfil.jogo ? ' selected' : ''}>${esc(g.name)}</option>`).join('');
  const dadosTime = time ? stateTeams.find(t => t.id === time.id) : null;
  const descAtual = dadosTime ? unesc(dadosTime.desc) : '';

  // --- bloco da equipe ---
  let blocoTime;
  if (time) {
    blocoTime = `
      <div class="team-line"><div class="profile-mark small">${esc(time.tag)}</div><div><strong>${esc(time.nome)}</strong><div class="tiny muted">${esc(time.jogo)}</div></div></div>
      <form id="teamForm" class="stack">
        <div class="field"><label>Nome da equipe</label><input name="nome" value="${esc(time.nome)}" required minlength="3" maxlength="40"></div>
        <div class="field"><label>Descrição <span class="tiny muted">(opcional)</span></label><textarea name="descricao" maxlength="300" placeholder="Conte um pouco sobre a equipe">${esc(descAtual)}</textarea></div>
        <div class="btn-row"><button class="btn btn-primary">Salvar equipe</button><a class="btn btn-dark" href="time.html?id=${time.id}">Ver página da equipe</a><button type="button" class="btn btn-dark" id="leaveTeam">Sair da equipe</button></div>
        <div id="teamNotice"></div>
      </form>`;
  } else {
    const abertas = stateTeams.filter(t => t.game === esc(perfil.jogo));
    blocoTime = `
      <p class="muted">Você ainda não está em nenhuma equipe.</p>
      <h3 class="sub-title">Criar uma equipe de ${esc(perfil.jogo)}</h3>
      <form id="createTeamForm" class="stack">
        <div class="field"><label>Nome da equipe</label><input name="nome" required minlength="3" maxlength="40" placeholder="Ex: Rivals Squad"></div>
        <div class="field"><label>Descrição <span class="tiny muted">(opcional)</span></label><textarea name="descricao" maxlength="300"></textarea></div>
        <button class="btn btn-primary">Criar equipe</button>
        <div id="teamNotice"></div>
      </form>
      <h3 class="sub-title">Ou entrar em uma que já existe</h3>
      ${abertas.length
        ? abertas.map(t => `<div class="match-row"><div class="crest">${t.tag}</div><div class="match-title">${t.name}<div class="tiny muted">${t.members} integrantes</div></div><button class="btn btn-dark btn-sm" data-join="${t.id}">Entrar</button></div>`).join('')
        : `<p class="muted tiny">Ainda não há equipes de ${esc(perfil.jogo)}. Crie a primeira.</p>`}`;
  }

  // --- bloco das inscrições ---
  const blocoInsc = inscricoes.length
    ? inscricoes.map(i => `<div class="insc-row"><div class="match-title">${esc(i.name)}<div class="tiny muted">${esc(i.game)}</div></div><span class="status ${i.status === 'Em andamento' ? 'purple' : i.status === 'Encerrado' ? 'gray' : ''}">${esc(i.status)}</span>${i.canCancel ? `<button class="btn btn-dark btn-sm" data-cancel="${i.championshipId}">Cancelar</button>` : ''}</div>`).join('')
    : '<p class="muted">Sua equipe ainda não está inscrita em nenhum campeonato. <a href="campeonatos.html" style="color:var(--lime)">Ver campeonatos</a></p>';

  content.innerHTML = head("SEUS DADOS", "MEU PERFIL", "Seus dados, sua equipe e suas inscrições.")
    + `<div id="profileFlash">${flash ? `<div class="notice">${esc(flash)}</div>` : ''}</div>`
    + `<div class="detail-grid">
        <div class="stack-lg">
          <section class="panel">
            <div class="panel-head"><h2>Meus dados</h2>${perfil.admin ? '<span class="status purple">Administrador</span>' : ''}</div>
            <form id="profileForm" class="stack">
              <div class="field"><label>Nickname</label><input name="nick" value="${esc(perfil.nick)}" required minlength="3" maxlength="30"></div>
              <div class="field"><label>Jogo principal</label><select name="jogo">${jogos}</select></div>
              <div class="stats-line"><span>▥ ${perfil.pontos} pontos</span><span>✓ ${perfil.vitorias} vitórias</span><span>× ${perfil.derrotas} derrotas</span></div>
              <button class="btn btn-primary">Salvar alterações</button>
              <div id="profileNotice"></div>
            </form>
          </section>
          <section class="panel danger-zone">
            <h2 class="section-title">Excluir conta</h2>
            <p class="muted">Apaga seu perfil e suas publicações. Isso não pode ser desfeito.</p>
            <button class="btn btn-danger" id="deleteAccount">Excluir minha conta</button>
          </section>
        </div>
        <div class="stack-lg">
          <section class="panel"><div class="panel-head"><h2>Minha equipe</h2></div>${blocoTime}</section>
          <section class="panel"><div class="panel-head"><h2>Minhas inscrições</h2></div><div id="inscNotice"></div>${blocoInsc}</section>
        </div>
      </div>`;

  const avisar = (id, msg) => { $(id).innerHTML = `<div class="notice">${esc(msg)}</div>`; };
  const recarregar = async (msg) => { await syncBackendData(); await profilePage(msg); };

  // Salvar dados do perfil
  $("#profileForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const r = await api('PUT', '/profile', { nick: f.get('nick'), jogo: f.get('jogo') });
      await recarregar(r.message);
    } catch (err) { avisar('#profileNotice', err.message); }
  };

  // Excluir conta
  $("#deleteAccount").onclick = async () => {
    const confirmacao = prompt(`Para excluir sua conta, digite seu nickname (${perfil.nick}):`);
    if (confirmacao === null) return;
    if (confirmacao.trim() !== perfil.nick) { avisar('#profileNotice', 'O nickname digitado não confere. Nada foi excluído.'); return; }
    try {
      await api('DELETE', '/profile');
      localStorage.removeItem('ra_session');
      location.href = 'index.html';
    } catch (err) { avisar('#profileNotice', err.message); }
  };

  // Equipe: editar
  const teamForm = $("#teamForm");
  if (teamForm) {
    teamForm.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        const r = await api('PUT', `/teams/${time.id}`, { nome: f.get('nome'), descricao: f.get('descricao') });
        await recarregar(r.message);
      } catch (err) { avisar('#teamNotice', err.message); }
    };
    $("#leaveTeam").onclick = async () => {
      if (!confirm('Sair da equipe?')) return;
      try { const r = await api('POST', '/teams/leave'); await recarregar(r.message); }
      catch (err) { avisar('#teamNotice', err.message); }
    };
  }

  // Equipe: criar
  const createForm = $("#createTeamForm");
  if (createForm) createForm.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const r = await api('POST', '/teams', { nome: f.get('nome'), descricao: f.get('descricao') });
      await recarregar(r.message);
    } catch (err) { avisar('#teamNotice', err.message); }
  };

  // Equipe: entrar em uma existente
  $$('[data-join]').forEach(btn => btn.onclick = async () => {
    try { const r = await api('POST', `/teams/${btn.dataset.join}/join`); await recarregar(r.message); }
    catch (err) { avisar('#profileFlash', err.message); }
  });

  // Cancelar inscrição
  $$('[data-cancel]').forEach(btn => btn.onclick = async () => {
    if (!confirm('Cancelar a inscrição da sua equipe neste campeonato?')) return;
    try { const r = await api('DELETE', `/championships/${btn.dataset.cancel}/register`); await recarregar(r.message); }
    catch (err) { avisar('#inscNotice', err.message); }
  });
}
