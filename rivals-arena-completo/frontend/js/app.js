
// Se o site for aberto pelo Live Server (porta 5500...) ou direto do arquivo, fala com o backend na porta 3000.
// Quando o próprio backend serve o site (npm run dev), usa o caminho relativo /api.
const API_URL = (location.protocol === 'file:' || ['5500', '5501', '5173'].includes(location.port))
  ? 'http://localhost:3000/api'
  : '/api';

// Proteção contra XSS
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const unesc = (v) => String(v ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// Chamada à API
async function api(method, path, body) {
  const session = getSession();
  const headers = { 'Content-Type': 'application/json' };
  if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new Error('Não foi possível falar com o servidor. O backend está rodando?');
  }

  let data = null;
  try { data = await res.json(); } catch {}

  if (!res.ok) {
    if (res.status === 401) localStorage.removeItem('ra_session');
    const err = new Error(data?.error || 'Algo deu errado. Tente de novo.');
    err.status = res.status;
    throw err;
  }

  return data;
}

const escDeep = (v) => Array.isArray(v) ? v.map(escDeep)
  : (v && typeof v === 'object') ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, escDeep(x)]))
  : typeof v === 'string' ? esc(v) : v;

let stateChampionships = [...championships];
let stateTeams = [...teams];
let statePlayers = [...players];
let stateMatches = [...matches];
let statePosts = [...posts];

function getSession() {
  try {
    const s = JSON.parse(localStorage.getItem('ra_session') || 'null');

    if (s?.expires_at && Date.now() / 1000 > s.expires_at) {
      localStorage.removeItem('ra_session');
      return null;
    }

    return s;
  } catch {
    return null;
  }
}

async function syncBackendData() {
  const session = getSession();
  const authHeaders = session?.access_token
    ? { Authorization: `Bearer ${session.access_token}` }
    : {};

  try {
    const [cRes, tRes, pRes, mRes, postRes, meRes] = await Promise.all([
      fetch(`${API_URL}/championships`),
      fetch(`${API_URL}/teams`),
      fetch(`${API_URL}/players`),
      fetch(`${API_URL}/matches`),
      fetch(`${API_URL}/posts`, { headers: authHeaders }),
      session?.access_token
        ? fetch(`${API_URL}/auth/me`, { headers: authHeaders })
        : Promise.resolve(null)
    ]);

    if (cRes.ok) stateChampionships = escDeep(await cRes.json());
    if (tRes.ok) stateTeams = escDeep(await tRes.json());
    if (pRes.ok) statePlayers = escDeep(await pRes.json());
    if (mRes.ok) stateMatches = escDeep(await mRes.json());
    if (postRes.ok) statePosts = escDeep(await postRes.json());

    if (meRes) {
      if (meRes.ok) {
        const me = await meRes.json();
        localStorage.setItem('ra_session', JSON.stringify({
          ...session,
          profile: me.profile,
          team: me.team
        }));
      } else if (meRes.status === 401) {
        localStorage.removeItem('ra_session');
      }
    }
  } catch (err) {
    console.warn('Backend offline: usando os dados de demonstração do arquivo js/data.js. Rode "npm run dev" na pasta backend.');
  }
}

const page = document.body.dataset.page;
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const links = [
  ["index.html", "⌂", "Início", "home"],
  ["campeonatos.html", "♜", "Campeonatos", "championships"],
  ["times.html", "♟", "Times", "teams"],
  ["jogadores.html", "▥", "Jogadores", "players"],
  ["partidas.html", "▷", "Partidas", "matches"],
  ["comunidade.html", "☷", "Comunidade", "community"],
  ["jogo.html", "✹", "Last Fuse", "game"],
  ["sobre.html", "ⓘ", "Sobre", "about"]
];

function nav() {
  const active = page === "championship-detail" ? "championships"
    : page === "team-detail" ? "teams" : page;

  const session = getSession();

  const menu = session?.profile?.admin
    ? [...links.slice(0, -1), ["admin.html", "⚙", "Painel admin", "admin"], links[links.length - 1]]
    : links;

  const authButtons = session?.profile
    ? `<a class="tiny" href="perfil.html" title="Meu perfil" style="color:var(--lime);font-weight:700">● ${esc(session.profile.nick)}</a><button class="btn btn-outline" id="logoutBtn">Sair</button>`
    : `<a class="btn btn-outline" href="login.html">Entrar</a><a class="btn btn-primary" href="cadastro.html">Cadastrar</a>`;

  return `
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="index.html">
        <img src="assets/logos/logo2-ra.png" alt="Rivals Arena"
          onerror="this.style.display='none';this.parentNode.insertAdjacentHTML('beforeend','<span class=brand-fallback>RIVALS<br>ARENA</span>')">
      </a>
      <div class="nav-label">MENU PRINCIPAL</div>
      <nav class="nav">
        ${menu.map(([url, ico, label, key]) => `
          <a class="${active === key ? 'active' : ''}" href="${url}">
            <span class="nav-icon">${ico}</span>${label}
          </a>
        `).join("")}
      </nav>
            ${session?.profile ? '' : `
      <div class="side-promo">
        <strong>ENTRE NA ARENA.</strong>
        <p>Encontre sua equipe, dispute campeonatos e conquiste seu lugar.</p>
        <a class="btn btn-primary" href="cadastro.html">Criar meu perfil ↗</a>
      </div>`}
    </aside>

    <main class="main">
      <header class="topbar">
        <button class="mobile-toggle" id="menuToggle" aria-label="Abrir menu">☰</button>
        <div class="top-actions">
          <input class="search-top" id="globalSearch" placeholder="Buscar na arena..." aria-label="Buscar na arena">
          ${authButtons}
        </div>
      </header>
      <div class="content" id="content"></div>
      <footer class="footer">
        <span>© 2026 RIVALS ARENA · FEITO PARA QUEM JOGA.</span>
      </footer>
    </main>
  `;
}

function head(kicker, title, desc = "", action = "") {
  return `<div class="page-head"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${desc}</p></div>${action}</div>`;
}

function gameArt(game) {
  const g = games.find(x => x.name === game) || games[0];

  return g.cover
    ? `<div class="game-art has-cover" style="--game-color:${g.color}"><img src="${g.cover}" alt="${g.name}"></div>`
    : `<div class="game-art" style="--game-color:${g.color}"><b>${g.short}</b></div>`;
}

function eventCard(c) {
  return `<article class="item-card">
    <div class="item-top">
      <span class="game-chip">${c.game}</span>
      <span class="status ${c.status === 'Em andamento' ? 'purple' : c.status === 'Encerrado' ? 'gray' : ''}">${c.status}</span>
    </div>
    <h3>${c.name}</h3>
    <p>${c.description}</p>
    <div class="item-stats">
      <span>🏆 ${c.prize}</span>
      <span>♟ ${c.slots} vagas</span>
      <span>◷ ${c.date}</span>
    </div>
    <a class="btn btn-dark" href="campeonato.html?id=${c.id}">Ver detalhes ↗</a>
  </article>`;
}

function teamCard(t) {
  return `<article class="item-card">
    <div class="item-top">
      <span class="game-chip">${t.tag}</span>
      <span class="muted tiny">${t.game}</span>
    </div>
    <h3>${t.name}</h3>
    <p>${t.desc}</p>
    <div class="item-stats">
      <span>▥ ${t.points} pts</span>
      <span>♟ ${t.members} integrantes</span>
      <span>✓ ${t.wins} vitórias</span>
    </div>
    <a class="btn btn-dark" href="time.html?id=${t.id}">Ver equipe ↗</a>
  </article>`;
}

function home() {
  const content = $("#content");
  const feat = stateChampionships.find(c => c.status === 'Inscrições abertas') || stateChampionships[0];
  const live = stateMatches.find(m => m.state === 'Em andamento');

  content.innerHTML = `
    <section class="hero hero-home">
      <div class="hero-copy">
        <div class="eyebrow">SUA PRÓXIMA VITÓRIA COMEÇA AQUI</div>
        <h1>RIVALS ARENA<br>SUA ARENA DE <span>ESPORTS.</span></h1>
        <p>Compita em campeonatos, suba no ranking, forme seu time e faça parte de uma comunidade que joga para vencer.</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="campeonatos.html">♜ Explorar campeonatos</a>
          <a class="btn btn-outline" href="times.html">♟ Encontrar equipes</a>
        </div>
      </div>
      <img class="hero-logo" src="assets/logos/logo-hero.png" alt="Rivals Arena">
    </section>

    <div class="grid home-grid">
      <section class="panel">
        <div class="panel-head">
          <h2><span class="accent-icon">♜</span>Campeonatos em destaque</h2>
          <a href="campeonatos.html">Ver todos →</a>
        </div>
        ${feat ? `
          <div class="feature-event">
            ${gameArt(feat.game)}
            <div class="event-info">
              <span class="status ${feat.status === 'Em andamento' ? 'purple' : feat.status === 'Encerrado' ? 'gray' : ''}">${feat.status.toUpperCase()}</span>
              <h3>${feat.name}</h3>
              <div class="muted tiny">${feat.game}</div>
              <div class="event-meta">
                <b>🏆 ${feat.prize}</b>
                <span>♟ ${feat.slots}</span>
                <span>◷ ${feat.date}</span>
              </div>
              <a class="btn btn-primary" href="campeonato.html?id=${feat.id}">Ver detalhes →</a>
            </div>
          </div>
        ` : '<p class="muted">Nenhum campeonato cadastrado ainda.</p>'}
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2><span class="accent-icon">▣</span>Próximas partidas</h2>
          <a href="partidas.html">Ver todas →</a>
        </div>
        ${stateMatches.slice(0, 3).map(m => `
          <div class="match-row">
            <div class="crest">${m.a}</div>
            <div>
              <div class="match-title">${m.a} <span class="muted">vs</span> ${m.b}</div>
              <div class="tiny muted">${m.event}</div>
            </div>
            <div class="match-time">${m.date}<br><span class="status ${m.state === 'Em andamento' ? 'purple' : ''}">${m.state}</span></div>
          </div>
        `).join("")}
      </section>

      <section class="panel ranking-panel">
        <div class="panel-head">
          <h2><span class="accent-icon">▥</span>Ranking de jogadores</h2>
          <a href="jogadores.html">Ver todos →</a>
        </div>
        <div class="podium">
          ${(() => {
            const top = [...statePlayers].sort((a, b) => b.points - a.points).slice(0, 3);
            return [[top[1], 2], [top[0], 1], [top[2], 3]]
              .filter(([p]) => p)
              .map(([p, rank]) => `
                <div class="podium-item ${rank === 1 ? 'first' : ''}">
                  <div class="podium-rank">${rank}</div>
                  <div class="avatar">${p.nick[0]}</div>
                  <strong>${p.nick}</strong>
                  <small>${p.points.toLocaleString('pt-BR')} pts</small>
                </div>
              `).join("");
          })()}
        </div>
        <div class="tiny muted" style="text-align:center;margin-top:12px">Classificação da temporada</div>
      </section>
    </div>

    <div class="grid home-lower">
      <section class="panel">
        <div class="panel-head">
          <h2><span class="accent-icon">✦</span>Jogos disponíveis</h2>
          <a href="campeonatos.html">Explorar →</a>
        </div>
        <div class="game-grid">
          ${games.slice(0, 10).map(g => g.cover
            ? `<div class="game-tile has-cover" style="--game-color:${g.color}"><img src="${g.cover}" alt="${g.name}" loading="lazy"><span>${g.name}</span></div>`
            : `<div class="game-tile" style="--game-color:${g.color}"><b>${g.short}</b><span>${g.name}</span></div>`
          ).join("")}
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2><span class="accent-icon">▥</span>Ranking de equipes</h2>
          <a href="times.html">Ver todos →</a>
        </div>
        ${stateTeams.slice(0, 3).map((t, i) => `
          <div class="match-row">
            <div class="rank-num">${i + 1}</div>
            <div>
              <div class="match-title">${t.name}</div>
              <div class="tiny muted">${t.tag} · ${t.game}</div>
            </div>
            <b class="tiny">${t.points} pts</b>
          </div>
        `).join("")}
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2><span class="accent-icon">◉</span>Comunidade</h2>
          <a href="comunidade.html">Ver todas →</a>
        </div>
        ${statePosts.slice(0, 2).map(postHTML).join("")}
      </section>
    </div>

    ${live ? `
      <div class="live-strip">
        <div>
          <span class="live-dot"></span>
          <b>PARTIDA EM ANDAMENTO</b>
          <div class="tiny muted" style="margin:7px 0 0 17px">${live.event} · ${live.game}</div>
        </div>
        <strong style="color:var(--orange)">${live.a}　${live.score}　${live.b}</strong>
        <a class="btn btn-dark" href="partidas.html">Acompanhar partidas →</a>
      </div>
    ` : ''}
  `;
}

function postHTML(p, actions = false) {
  const botoes = actions && p.canEdit
    ? `<div class="post-actions"><button class="link-btn" data-edit="${p.id}">Editar</button><button class="link-btn danger" data-del="${p.id}">Apagar</button></div>`
    : '';

  return `<div class="community-post" data-post="${p.id}">
    <div class="avatar small">${p.user[0]}</div>
    <div class="post-body">
      <strong>${p.user}</strong>
      <span class="tag">• ${p.tag}</span>
      <div class="tiny muted">${p.time}</div>
      <p>${p.text}</p>
      ${botoes}
    </div>
  </div>`;
}

function championshipsPage() {
  const content = $("#content");
  const initialQ = new URLSearchParams(location.search).get("q") || "";

  content.innerHTML = head("DISPUTE E CONQUISTE", "CAMPEONATOS", "Encontre sua próxima competição, confira as regras e acompanhe cada etapa.") + `
    <div class="filters">
      <input id="filterSearch" value="${esc(initialQ)}" placeholder="Buscar campeonato...">
      <select id="filterGame">
        <option value="">Todos os jogos</option>
        ${games.map(g => `<option>${g.name}</option>`).join("")}
      </select>
      <select id="filterStatus">
        <option value="">Todos os status</option>
        <option>Inscrições abertas</option>
        <option>Em andamento</option>
        <option>Encerrado</option>
      </select>
    </div>
    <div class="cards" id="eventCards">${stateChampionships.map(eventCard).join("")}</div>
  `;

  const filter = () => {
    const q = $("#filterSearch").value.toLowerCase();
    const g = $("#filterGame").value;
    const s = $("#filterStatus").value;

    const list = stateChampionships.filter(c =>
      (c.name + " " + c.game).toLowerCase().includes(q) &&
      (!g || c.game === g) &&
      (!s || c.status === s)
    );

    $("#eventCards").innerHTML = list.length
      ? list.map(eventCard).join("")
      : `<div class="empty">Nenhum campeonato encontrado.</div>`;
  };

  ["filterSearch", "filterGame", "filterStatus"].forEach(id =>
    $("#" + id).addEventListener("input", filter)
  );

  if (initialQ) filter();
}

function championshipDetail(flash = '') {
  const content = $("#content");

  const c = stateChampionships.find(x =>
    x.id === Number(new URLSearchParams(location.search).get("id"))
  ) || stateChampionships[0];

  if (!c) {
    content.innerHTML = '<a class="btn btn-dark" href="campeonatos.html">← Voltar aos campeonatos</a><div class="empty">Campeonato não encontrado.</div>';
    return;
  }

  const session = getSession();
  const myTeam = session?.team || null;
  const inscrita = !!myTeam && c.teams.includes(esc(myTeam.nome));
  const aberto = c.status === 'Inscrições abertas';

  let joinBlock;

  if (!session?.profile) {
    joinBlock = '<div class="notice">Faça login primeiro para inscrever sua equipe. <a href="login.html" style="color:var(--lime)">Entrar</a></div>';
  } else if (inscrita) {
    joinBlock = `<div class="notice">Sua equipe, <b>${esc(myTeam.nome)}</b>, está inscrita neste campeonato.</div>${aberto ? '<button class="btn btn-dark" id="cancelEvent">Cancelar inscrição</button>' : ''}`;
  } else if (!aberto) {
    joinBlock = '<div class="notice">As inscrições deste campeonato não estão abertas.</div>';
  } else if (myTeam) {
    joinBlock = `<p class="muted tiny" style="margin:14px 0 10px">Você vai inscrever a equipe <b>${esc(myTeam.nome)}</b>.</p><button class="btn btn-primary" id="joinEvent">Solicitar inscrição ↗</button>`;
  } else {
    joinBlock = '<div class="field" style="margin-top:14px"><label>Nome da equipe <span class="tiny muted">(você ainda não tem uma, vamos criar)</span></label><input id="teamNameInput" placeholder="Ex: Rivals Squad" maxlength="40"></div><button class="btn btn-primary" id="joinEvent">Solicitar inscrição ↗</button>';
  }

  content.innerHTML = `
    <a class="btn btn-dark" href="campeonatos.html">← Voltar aos campeonatos</a>
    <div class="profile-hero section">
      ${gameArt(c.game)}
      <div>
        <div class="eyebrow">${c.game} · TEMPORADA 2026</div>
        <h2>${c.name}</h2>
        <p>${c.description}</p>
        <span class="status">${c.status}</span>
      </div>
    </div>

    <div class="detail-grid">
      <section class="panel">
        <div class="panel-head">
          <h2>Chaveamento</h2>
          <span class="muted tiny">Etapas do torneio</span>
        </div>
        <div class="bracket">
          ${c.rounds.map((r, i) => `
            <div class="round">
              <h4>${["Quartas / grupos", "Semifinal", "Final"][i]}</h4>
              ${r.map(x => `<div class="bracket-match">${x}</div>`).join("")}
            </div>
          `).join("")}
        </div>
        <div class="section">
          <h2 class="section-title">Equipes inscritas</h2>
          ${c.teams.map((t, i) => `
            <div class="match-row">
              <div class="crest">${t.slice(0, 3).toUpperCase()}</div>
              <div class="match-title">${t}</div>
              <span class="tiny muted">Equipe ${String(i + 1).padStart(2, "0")}</span>
            </div>
          `).join("")}
        </div>
      </section>

      <aside class="panel">
        <h2 class="section-title">Informações</h2>
        <div class="item-stats">🏆 Premiação: <b>${c.prize}</b></div>
        <div class="item-stats">♟ Vagas: <b>${c.slots}</b></div>
        <div class="item-stats">◷ Início: <b>${c.date}</b></div>
        <div class="item-stats">🎮 Jogo: <b>${c.game}</b></div>
        ${joinBlock}
        <div id="joinNotice">${flash ? `<div class="notice">${esc(flash)}</div>` : ''}</div>
      </aside>
    </div>
  `;

  const aviso = (msg) => {
    $("#joinNotice").innerHTML = `<div class="notice">${esc(msg)}</div>`;
  };

  const depois = async (msg) => {
    await syncBackendData();
    championshipDetail(msg);
  };

  const join = $("#joinEvent");

  if (join) join.onclick = async () => {
    join.disabled = true;

    try {
      const nome = $("#teamNameInput")?.value.trim() || '';
      const data = await api('POST', `/championships/${c.id}/register`, { team_name: nome });
      await depois(data.message);
    } catch (err) {
      join.disabled = false;
      aviso(err.message);
    }
  };

  const cancel = $("#cancelEvent");

  if (cancel) cancel.onclick = async () => {
    if (!confirm('Cancelar a inscrição da sua equipe neste campeonato?')) return;

    try {
      const data = await api('DELETE', `/championships/${c.id}/register`);
      await depois(data.message);
    } catch (err) {
      aviso(err.message);
    }
  };
}

function teamsPage() {
  const content = $("#content");

  content.innerHTML = head("CONEXÕES QUE VENCEM", "TIMES", "Conheça equipes, encontre novos parceiros e acompanhe quem domina a arena.") + `
    <div class="filters">
      <input id="filterSearch" placeholder="Buscar por nome ou tag...">
      <select id="filterGame">
        <option value="">Todos os jogos</option>
        ${games.map(g => `<option>${g.name}</option>`).join("")}
      </select>
    </div>
    <div class="cards" id="teamCards">${stateTeams.map(teamCard).join("")}</div>
  `;

  const filter = () => {
    let q = $("#filterSearch").value.toLowerCase();
    let g = $("#filterGame").value;

    let arr = stateTeams.filter(t =>
      (t.name + " " + t.tag).toLowerCase().includes(q) &&
      (!g || t.game === g)
    );

    $("#teamCards").innerHTML = arr.length
      ? arr.map(teamCard).join("")
      : '<div class="empty">Nenhuma equipe encontrada.</div>';
  };

  $("#filterSearch").oninput = filter;
  $("#filterGame").onchange = filter;
}

function teamDetail(flash = '') {
  const content = $("#content");

  const t = stateTeams.find(x =>
    x.id === Number(new URLSearchParams(location.search).get("id"))
  ) || stateTeams[0];

  if (!t) {
    content.innerHTML = '<a class="btn btn-dark" href="times.html">← Voltar aos times</a><div class="empty">Equipe não encontrada.</div>';
    return;
  }

  const session = getSession();
  const meuTime = session?.team || null;

  let acao = '';

  if (!session?.profile) {
    acao = '<p class="muted tiny">Quer jogar com esta equipe? <a href="login.html" style="color:var(--lime)">Entre na sua conta</a>.</p>';
  } else if (meuTime && meuTime.id === t.id) {
    acao = '<p class="muted tiny">Você faz parte desta equipe.</p><a class="btn btn-dark" href="perfil.html">Gerenciar minha equipe</a>';
  } else if (meuTime) {
    acao = '<p class="muted tiny">Você já está em outra equipe. Para entrar aqui, saia dela primeiro, no seu perfil.</p>';
  } else if (session.profile.jogo === unesc(t.game)) {
    acao = '<p class="muted tiny">Seu jogo principal é o mesmo desta equipe. Quer entrar?</p><button class="btn btn-primary" id="joinTeam">Entrar nesta equipe</button>';
  } else {
    acao = `<p class="muted tiny">Esta equipe joga ${t.game}, e o seu jogo principal é outro.</p>`;
  }

  content.innerHTML = `
    <a class="btn btn-dark" href="times.html">← Voltar aos times</a>
    <div class="profile-hero section">
      <div class="profile-mark">${t.tag}</div>
      <div>
        <div class="eyebrow">PERFIL DA EQUIPE · ${t.game}</div>
        <h2>${t.name}</h2>
        <p>${t.desc}</p>
      </div>
    </div>

    <div class="grid home-lower section">
      <section class="panel">
        <h2 class="section-title">Desempenho</h2>
        <div class="item-stats">▥ <b>${t.points} pontos</b></div>
        <div class="item-stats">✓ <b>${t.wins} vitórias</b></div>
        <div class="item-stats">× <b>${t.losses} derrotas</b></div>
        <div class="item-stats">♟ <b>${t.members} integrantes</b></div>
      </section>

      <section class="panel">
        <h2 class="section-title">Integrantes</h2>
        ${t.players.map((p, i) => `
          <div class="match-row">
            <div class="avatar small">${p[0]}</div>
            <div class="match-title">${p}</div>
            <span class="tiny muted">Jogador</span>
          </div>
        `).join("")}
      </section>

      <section class="panel">
        <h2 class="section-title">Próximo objetivo</h2>
        <p class="muted">A equipe está se preparando para as próximas competições da temporada.</p>
        <a class="btn btn-primary" href="campeonatos.html">Ver campeonatos →</a>
      </section>

      <section class="panel">
        <h2 class="section-title">Faça parte</h2>
        ${acao}
        <div id="teamNotice">${flash ? `<div class="notice">${esc(flash)}</div>` : ''}</div>
      </section>
    </div>
  `;

  const join = $("#joinTeam");

  if (join) join.onclick = async () => {
    join.disabled = true;

    try {
      const data = await api('POST', `/teams/${t.id}/join`);
      await syncBackendData();
      teamDetail(data.message);
    } catch (err) {
      join.disabled = false;
      $("#teamNotice").innerHTML = `<div class="notice">${esc(err.message)}</div>`;
    }
  };
}

function playersPage() {
  const content = $("#content");

  content.innerHTML = head("OS MELHORES DA ARENA", "RANKING DE JOGADORES", "Pontuação baseada no desempenho da temporada.") + `
    <div class="filters">
      <input id="filterSearch" placeholder="Buscar jogador ou equipe...">
      <select id="filterGame">
        <option value="">Todos os jogos</option>
        ${games.map(g => `<option>${g.name}</option>`).join("")}
      </select>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Posição</th><th>Jogador</th><th>Equipe</th><th>Jogo principal</th>
            <th>Vitórias</th><th>Derrotas</th><th>Pontos</th>
          </tr>
        </thead>
        <tbody id="playerRows"></tbody>
      </table>
    </div>

    <div class="section">
      <h2 class="section-title">Ranking de equipes</h2>
      <div class="cards">${stateTeams.slice(0, 3).map(teamCard).join("")}</div>
    </div>
  `;

  const render = () => {
    let q = $("#filterSearch").value.toLowerCase();
    let g = $("#filterGame").value;

    let arr = statePlayers.filter(p =>
      (p.nick + " " + p.team).toLowerCase().includes(q) &&
      (!g || p.game === g)
    );

    $("#playerRows").innerHTML = arr.map((p, i) => `
      <tr>
        <td class="rank-num">#${i + 1}</td>
        <td><strong>${p.nick}</strong></td>
        <td>${p.team}</td>
        <td>${p.game}</td>
        <td>${p.wins}</td>
        <td>${p.losses}</td>
        <td><b>${p.points.toLocaleString("pt-BR")}</b></td>
      </tr>
    `).join("") || '<tr><td colspan="7" class="empty">Nenhum jogador encontrado.</td></tr>';
  };

  $("#filterSearch").oninput = render;
  $("#filterGame").onchange = render;
  render();
}

function matchesPage() {
  const content = $("#content");

  content.innerHTML = head("ACOMPANHE CADA CONFRONTO", "PARTIDAS", "Calendário, placares e resultados da arena em um só lugar.") + `
    <div class="filters">
      <select id="matchState">
        <option value="">Todos os status</option>
        <option>Agendada</option>
        <option>Em andamento</option>
        <option>Finalizada</option>
      </select>
      <select id="matchGame">
        <option value="">Todos os jogos</option>
        ${games.map(g => `<option>${g.name}</option>`).join("")}
      </select>
    </div>
    <div class="cards" id="matchCards"></div>
  `;

  const render = () => {
    let s = $("#matchState").value;
    let g = $("#matchGame").value;

    let arr = stateMatches.filter(m =>
      (!s || m.state === s) &&
      (!g || m.game === g)
    );

    $("#matchCards").innerHTML = arr.map(m => `
      <article class="item-card">
        <div class="item-top">
          <span class="game-chip">${m.game}</span>
          <span class="status ${m.state === 'Em andamento' ? 'purple' : m.state === 'Finalizada' ? 'gray' : ''}">${m.state}</span>
        </div>
        <div class="match-title" style="font-size:17px;margin:20px 0">${m.teamA} <span class="muted">vs</span> ${m.teamB}</div>
        <div style="font:800 29px 'Barlow Condensed';color:var(--lime)">${m.score}</div>
        <div class="item-stats">
          <span>♜ ${m.event}</span>
          <span>◷ ${m.date}</span>
        </div>
      </article>
    `).join("") || '<div class="empty">Nenhuma partida encontrada.</div>';
  };

  $("#matchState").onchange = render;
  $("#matchGame").onchange = render;
  render();
}

function communityPage(flash = '') {
  const content = $("#content");
  const session = getSession();
  const logged = !!(session?.access_token && session?.profile);

  const formHTML = logged
    ? `<p class="tiny muted">Publicando como <b style="color:var(--lime)">${esc(session.profile.nick)}</b></p>
       <form id="postForm">
         <div class="field">
           <label>Categoria</label>
           <select name="tag">
             <option>Discussão</option><option>Procura time</option><option>Dicas</option><option>Clipes</option>
           </select>
         </div>
         <div class="field">
           <label>Mensagem</label>
           <textarea name="text" required maxlength="280" placeholder="Compartilhe com a comunidade..."></textarea>
         </div>
         <button class="btn btn-primary">Publicar no feed</button>
         <div id="postNotice"></div>
       </form>`
    : `<div class="notice">Entre na sua conta para publicar no feed. <a href="login.html" style="color:var(--lime)">Entrar</a> · <a href="cadastro.html" style="color:var(--lime)">Cadastrar</a></div>`;

  content.innerHTML = head("A ARENA É DE TODOS", "COMUNIDADE", "Compartilhe ideias, encontre jogadores e converse sobre seus jogos favoritos.") + `
    <div class="detail-grid">
      <section class="panel">
        <div class="panel-head">
          <h2>Publicações recentes</h2>
          <span class="muted tiny">Feed da comunidade</span>
        </div>
        <div id="feedNotice">${flash ? `<div class="notice">${esc(flash)}</div>` : ''}</div>
        <div id="feed">${statePosts.map(p => postHTML(p, true)).join("")}</div>
      </section>
      <aside class="panel">
        <h2 class="section-title">Criar publicação</h2>
        ${formHTML}
      </aside>
    </div>
  `;

  const aviso = (msg) => {
    $("#feedNotice").innerHTML = `<div class="notice">${esc(msg)}</div>`;
  };

  const recarregar = async (msg) => {
    statePosts = escDeep(await api('GET', '/posts'));
    communityPage(msg);
  };

  $("#feed").onclick = async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.dataset.del) {
      if (!confirm('Apagar esta publicação?')) return;

      try {
        await api('DELETE', `/posts/${btn.dataset.del}`);
        await recarregar('Publicação apagada.');
      } catch (err) {
        aviso(err.message);
      }
      return;
    }

    if (btn.dataset.edit) {
      const id = Number(btn.dataset.edit);
      const post = statePosts.find(p => p.id === id);
      const box = btn.closest('.post-body');

      box.querySelector('.post-actions').remove();
      box.querySelector('p').outerHTML = `
        <textarea class="edit-area" maxlength="280">${post.text}</textarea>
        <div class="post-actions">
          <button class="btn btn-primary btn-sm" data-save="${id}">Salvar</button>
          <button class="btn btn-dark btn-sm" data-cancel="1">Cancelar</button>
        </div>
      `;
      return;
    }

    if (btn.dataset.cancel) {
      communityPage();
      return;
    }

    if (btn.dataset.save) {
      const id = Number(btn.dataset.save);
      const post = statePosts.find(p => p.id === id);
      const texto = btn.closest('.post-body').querySelector('.edit-area').value;

      try {
        await api('PUT', `/posts/${id}`, { text: texto, tag: unesc(post.tag) });
        await recarregar('Publicação atualizada.');
      } catch (err) {
        aviso(err.message);
      }
    }
  };

  if (!logged) return;

  $("#postForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);

    try {
      await api('POST', '/posts', {
        tag: f.get("tag"),
        text: f.get("text")
      });

      await recarregar('Publicado!');
    } catch (err) {
      $("#postNotice").innerHTML = `<div class="notice">${esc(err.message)}</div>`;
    }
  };
}

// LOGIN E CADASTRO
function loginPage(signup = false) {
  const content = $("#content");

  content.innerHTML = `
    <div class="form-card">
      <div class="eyebrow">BEM-VINDO À ARENA</div>
      <h1>${signup ? 'CRIE SUA CONTA' : 'ENTRE NA ARENA'}</h1>
      <p class="muted">${signup ? 'Monte seu perfil e prepare-se para competir.' : 'Acesse seu perfil e continue sua jornada.'}</p>

      <form id="authForm">
        ${signup ? '<div class="field"><label>Nickname</label><input name="nick" required placeholder="Seu nome na arena"></div>' : ''}

        <div class="field">
          <label>E-mail</label>
          <input name="email" type="email" required placeholder="voce@email.com">
        </div>

        <div class="field">
          <label>Senha</label>
          <input name="password" type="password" required minlength="6" placeholder="Mínimo de 6 caracteres">

          ${!signup ? `
            <div style="text-align:right;margin-top:8px">
              <a href="recuperar-senha.html" style="color:var(--lime);font-size:13px">
                Esqueci minha senha
              </a>
            </div>
          ` : ''}
        </div>

        ${signup ? `
          <div class="field">
            <label>Jogo principal</label>
            <select name="game">${games.map(g => `<option>${g.name}</option>`).join("")}</select>
          </div>
        ` : ''}

        <button class="btn btn-primary">${signup ? 'Criar conta' : 'Entrar'}</button>

        <div class="form-note">
          ${signup
            ? 'Já tem uma conta? <a href="login.html" style="color:var(--lime)">Entrar</a>'
            : 'Ainda não tem conta? <a href="cadastro.html" style="color:var(--lime)">Cadastre-se</a>'
          }
        </div>

        <div id="authNotice"></div>
      </form>
    </div>
  `;

  $("#authForm").onsubmit = async e => {
    e.preventDefault();

    const f = new FormData(e.target);
    const payload = Object.fromEntries(f.entries());
    const endpoint = signup ? '/auth/register' : '/auth/login';

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      if (data.session) {
        localStorage.setItem('ra_session', JSON.stringify({
          access_token: data.session.access_token,
          expires_at: data.session.expires_at,
          profile: data.profile
        }));

        location.href = 'index.html';
      } else {
        $("#authNotice").innerHTML = `<div class="notice">${esc(data.message)}</div>`;
      }
    } catch (err) {
      $("#authNotice").innerHTML = `<div class="notice">Erro: ${esc(err.message === 'Failed to fetch' ? 'não foi possível falar com o servidor (o backend está rodando?)' : err.message)}</div>`;
    }
  };
}

// NOVA TELA: SOLICITAR RECUPERAÇÃO DE SENHA
function forgotPasswordPage() {
  const content = $("#content");

  content.innerHTML = `
    <div class="form-card">
      <div class="eyebrow">RECUPERE SEU ACESSO</div>
      <h1>ESQUECEU SUA SENHA?</h1>
      <p class="muted">
        Informe o e-mail cadastrado na Rivals Arena.
        Enviaremos um link para criar uma nova senha.
      </p>

      <form id="forgotForm">
        <div class="field">
          <label>E-mail</label>
          <input name="email" type="email" required placeholder="voce@email.com">
        </div>

        <button class="btn btn-primary" type="submit">
          Enviar link de recuperação
        </button>

        <div class="form-note">
          <a href="login.html" style="color:var(--lime)">← Voltar para o login</a>
        </div>

        <div id="forgotNotice"></div>
      </form>
    </div>
  `;

  $("#forgotForm").onsubmit = async e => {
    e.preventDefault();

    const form = e.target;
    const button = form.querySelector('button');
    const email = new FormData(form).get('email').trim();

    button.disabled = true;
    button.textContent = 'Enviando...';

    try {
      const data = await api('POST', '/auth/forgot-password', { email });

      $("#forgotNotice").innerHTML =
        `<div class="notice">${esc(data.message)}</div>`;
    } catch (err) {
      $("#forgotNotice").innerHTML =
        `<div class="notice">${esc(err.message)}</div>`;
    } finally {
      button.disabled = false;
      button.textContent = 'Enviar link de recuperação';
    }
  };
}

// NOVA TELA: CADASTRAR UMA NOVA SENHA
function resetPasswordPage() {
  const content = $("#content");

  const params = new URLSearchParams(location.hash.slice(1));
  const accessToken = params.get('access_token');
  const recoveryType = params.get('type');

  if (!accessToken || recoveryType !== 'recovery') {
    content.innerHTML = `
      <div class="form-card">
        <div class="eyebrow">RECUPERAÇÃO DE CONTA</div>
        <h1>LINK INVÁLIDO</h1>
        <p class="muted">
          Este link expirou ou não é válido.
          Solicite uma nova recuperação de senha.
        </p>
        <a class="btn btn-primary" href="recuperar-senha.html">
          Solicitar outro link
        </a>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="form-card">
      <div class="eyebrow">QUASE LÁ</div>
      <h1>CRIE UMA NOVA SENHA</h1>
      <p class="muted">Escolha uma nova senha para continuar na Rivals Arena.</p>

      <form id="resetForm">
        <div class="field">
          <label>Nova senha</label>
          <input name="password" type="password" required minlength="6" placeholder="Mínimo de 6 caracteres">
        </div>

        <div class="field">
          <label>Confirme a nova senha</label>
          <input name="confirmPassword" type="password" required minlength="6" placeholder="Digite novamente">
        </div>

        <button class="btn btn-primary" type="submit">
          Salvar nova senha
        </button>

        <div id="resetNotice"></div>
      </form>
    </div>
  `;

  $("#resetForm").onsubmit = async e => {
    e.preventDefault();

    const form = e.target;
    const button = form.querySelector('button');
    const values = Object.fromEntries(new FormData(form).entries());

    if (values.password !== values.confirmPassword) {
      $("#resetNotice").innerHTML =
        '<div class="notice">As senhas não coincidem.</div>';
      return;
    }

    button.disabled = true;
    button.textContent = 'Salvando...';

    try {
      const data = await api('POST', '/auth/reset-password', {
        access_token: accessToken,
        password: values.password
      });

      $("#resetNotice").innerHTML = `
        <div class="notice">
          ${esc(data.message)}
          <br>
          <a href="login.html" style="color:var(--lime)">
            Entrar com a nova senha
          </a>
        </div>
      `;

      history.replaceState(null, '', location.pathname);
    } catch (err) {
      $("#resetNotice").innerHTML =
        `<div class="notice">${esc(err.message)}</div>`;
    } finally {
      button.disabled = false;
      button.textContent = 'Salvar nova senha';
    }
  };
}

function aboutPage() {
  const content = $("#content");

  content.innerHTML = head("CONHEÇA A PLATAFORMA", "SOBRE A RIVALS ARENA", "Um ponto de encontro para quem leva competição a sério.") + `
    <div class="hero hero-about">
      <div class="hero-copy">
        <div class="eyebrow">COMPITA · CONECTE-SE · CONQUISTE</div>
        <h1>SUA JORNADA.<br><span>SUA ARENA.</span></h1>
        <p>A Rivals Arena nasce para aproximar jogadores, equipes e comunidades em torno da paixão pelos esports.</p>
        <a class="btn btn-primary" href="cadastro.html">Faça parte da arena ↗</a>
      </div>
      <img class="hero-logo" src="assets/logos/logo-hero.png" alt="Rivals Arena">
    </div>

    <div class="about-grid">
      <article class="about-block">
        <div class="eyebrow">NOSSO OBJETIVO</div>
        <h2>Mais do que jogar. Competir.</h2>
        <p>Reunir em um só espaço pessoas que querem participar de campeonatos, acompanhar rankings, montar equipes e evoluir em seus jogos favoritos.</p>
      </article>
      <article class="about-block">
        <div class="eyebrow">NOSSA PROPOSTA</div>
        <h2>Uma comunidade em movimento.</h2>
        <p>Dar visibilidade a jogadores e times, organizar informações de partidas e incentivar uma experiência competitiva acessível e colaborativa.</p>
      </article>
    </div>
  `;
}

const LAST_FUSE_URL = 'https://maycon-isac.itch.io/last-furse-rival-arena';

function gamePage() {
  const content = $("#content");

  const itch = (txt, cls = 'btn-primary') =>
    `<a class="btn ${cls}" href="${LAST_FUSE_URL}" target="_blank" rel="noopener noreferrer">${txt}</a>`;

  const passos = [
    ["PASSO 01", "A bomba é sorteada", "Um jogador recebe aleatoriamente uma bomba com cronômetro de 8 segundos. O tempo começa a correr na hora."],
    ["PASSO 02", "Encoste para passar", "Quem está com a bomba precisa encostar em outro participante para passá-la automaticamente. O cronômetro continua correndo, sem reiniciar."],
    ["PASSO 03", "Use o Dash", "Todos têm os mesmos controles: andar, pular e o Dash, uma arrancada rápida sem dano, com recarga de 2 segundos. Serve para fugir, perseguir ou escapar de perigos."],
    ["PASSO 04", "O tempo zera, a bomba explode", "Quem estiver com a bomba quando o tempo acabar explode e é eliminado. Em seguida, uma nova bomba é sorteada entre os jogadores vivos."],
    ["PASSO 05", "Eventos de arena", "A cada rodada, um evento de arena começa para deixar o mapa mais caótico e a partida mais imprevisível."],
    ["PASSO 06", "Último sobrevivente vence", "A partida continua até restar um único jogador em pé. Partidas rápidas, em arenas pequenas, feitas para jogar de novo."]
  ];

  content.innerHTML = head("PARTY GAME COMPETITIVO · 2D", "LAST FUSE", "Passe a bomba, escape no Dash e seja o último de pé.") + `
    <div class="hero hero-fuse">
      <div class="hero-copy">
        <div class="eyebrow">2 A 4 JOGADORES · HUMANOS OU BOTS</div>
        <h1>PASSE A BOMBA.<br><span>SOBREVIVA.</span></h1>
        <p>Uma bomba, oito segundos e uma arena pequena demais para todo mundo. Encoste em alguém antes que o tempo zere.</p>
        <div class="hero-actions">
          ${itch('Ver jogo no itch.io ↗')}
          <a class="btn btn-dark" href="#como-funciona">Como funciona</a>
        </div>
      </div>
      <img class="hero-logo" src="assets/logos/logo-hero.png" alt="Rivals Arena">
    </div>

    <div class="fuse-facts">
      <div class="panel"><strong>2–4</strong><span>jogadores, humanos ou bots</span></div>
      <div class="panel"><strong>8s</strong><span>de cronômetro por bomba</span></div>
      <div class="panel"><strong>2s</strong><span>de recarga do Dash</span></div>
      <div class="panel"><strong>1</strong><span>único sobrevivente vence</span></div>
    </div>

    <section class="section" id="como-funciona">
      <div class="panel-head">
        <h2><span class="accent-icon">✹</span>Como funciona</h2>
        <span class="muted tiny">Uma partida, do começo ao fim</span>
      </div>
      <div class="about-grid">
        ${passos.map(([k, t, d]) => `
          <article class="about-block">
            <div class="eyebrow">${k}</div>
            <h2>${t}</h2>
            <p>${d}</p>
          </article>
        `).join("")}
      </div>
    </section>

    <div class="detail-grid fuse-bottom">
      <section class="panel">
        <div class="panel-head">
          <h2>Sobre o protótipo</h2>
          <span class="status purple">EM VALIDAÇÃO</span>
        </div>
        <p class="fuse-text">O objetivo desta versão é validar se a jogabilidade central é <b>divertida, fluida e rejogável</b>, sem se preocupar com os gráficos finais. Teste, jogue com amigos e conte o que achou.</p>
      </section>

      <aside class="panel">
        <div class="panel-head"><h2>Pronto para jogar?</h2></div>
        <p class="fuse-text">A página do jogo no itch.io tem tudo para você começar.</p>
        <div class="fuse-action">${itch('Acessar no itch.io ↗')}</div>
      </aside>
    </div>
  `;
}

// PÁGINAS DO SITE
const renderers = {
  home,
  championships: championshipsPage,
  "championship-detail": championshipDetail,
  teams: teamsPage,
  "team-detail": teamDetail,
  players: playersPage,
  matches: matchesPage,
  community: communityPage,
  login: () => loginPage(false),
  signup: () => loginPage(true),
  "forgot-password": forgotPasswordPage,
  "reset-password": resetPasswordPage,
  about: aboutPage,
  game: gamePage,
  profile: window.profilePage,
  admin: window.adminPage
};

// INICIALIZAÇÃO
(async function init() {
  await syncBackendData();

  document.querySelector("#app").innerHTML = nav();

  $("#menuToggle").addEventListener("click", () =>
    $("#sidebar").classList.toggle("open")
  );

  $("#globalSearch").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      const q = e.target.value.trim();
      if (q) location.href = `campeonatos.html?q=${encodeURIComponent(q)}`;
    }
  });

  const logoutBtn = $("#logoutBtn");

  if (logoutBtn) {
    logoutBtn.onclick = () => {
      localStorage.removeItem('ra_session');
      location.reload();
    };
  }

  (renderers[page] || home)();
})();
