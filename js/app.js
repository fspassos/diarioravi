// Diário do Ravi — telas e lógica principal.
import { store } from './store.js';
import * as U from './util.js';
import { lerImagem, tipoDoPrint, lerDiario, lerCardapio } from './ocr.js';

const { esc, icon, REFEICOES, SONO, ORDEM, COR, PELE_CORES, QUANTO, APARENCIA, ROSTO } = U;
const VERSAO = '1.0';

const S = { date: U.todayId(), seguirHoje: true };
let view = null;
const app = document.getElementById('app');

const dia = (id = S.date) => store.dias[id] || {};
const isRef = (k) => k in REFEICOES;

// ───────────────────────── cálculos ─────────────────────────

function peleDoDia(id) {
  const ev = dia(id).ev || {};
  const v = ['acordou', 'cochilo', 'despertar', 'dormir'].map((k) => ev[k]?.pele).filter((n) => typeof n === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function peleAgora(id) {
  const ev = dia(id).ev || {};
  const v = ['acordou', 'cochilo', 'despertar', 'dormir'].map((k) => ev[k]).filter((e) => e && typeof e.pele === 'number');
  v.sort((a, b) => sortMin(a.hora, a === ev.dormir) - sortMin(b.hora, b === ev.dormir));
  return v.length ? v[v.length - 1].pele : null;
}
function sortMin(hm, ehDormir) { const m = U.toMin(hm); if (m == null) return 9999; return ehDormir && m < 720 ? m + 1440 : m; }

// sono da noite que termina na manhã do dia id
function sonoNoite(id) {
  const dormiu = dia(U.addDays(id, -1)).ev?.dormir?.hora;
  const acordou = dia(id).ev?.acordou?.hora;
  if (!dormiu || !acordou) return null;
  let ini = U.toMin(dormiu); const fim = U.toMin(acordou) + 1440;
  if (ini < 720) ini += 1440; // dormiu depois da meia-noite
  const d = fim - ini;
  return d > 0 && d < 1080 ? d : null;
}
function cochiloDur(id) {
  const ev = dia(id).ev || {};
  if (!ev.cochilo?.hora || !ev.despertar?.hora) return null;
  const d = U.toMin(ev.despertar.hora) - U.toMin(ev.cochilo.hora);
  return d > 0 && d < 600 ? d : null;
}
const vezesNum = (v) => (v === '4+' ? 4 : Number(v) || 0);

function temDados(id) { const d = store.dias[id]; return !!(d && ((d.ev && Object.keys(d.ev).length) || (d.extras && Object.keys(d.extras).length))); }

function remedioCobre(r, id) {
  if (!r || !r.inicio || id < r.inicio) return false;
  if (r.ativo === false && r.fim && id >= r.fim) return false;
  if (r.dias && U.diffDays(r.inicio, id) >= r.dias) return false;
  return true;
}
const doseKey = (rid, h) => `${rid}_${h.replace(':', '')}`;
function dosesDoDia(id) {
  const out = [];
  Object.entries(store.remedios).forEach(([rid, r]) => {
    if (!remedioCobre(r, id)) return;
    (r.horarios || []).forEach((h) => { const key = doseKey(rid, h); out.push({ rid, r, h, key, st: dia(id).doses?.[key] }); });
  });
  return out.sort((a, b) => U.toMin(a.h) - U.toMin(b.h));
}
function dosesPendentes(id) {
  const hoje = U.todayId(); const agora = U.toMin(U.nowHM());
  return dosesDoDia(id).filter((d) => !d.st && (id < hoje || (id === hoje && U.toMin(d.h) <= agora + 30)));
}

// histórico de comidas por refeição (para sugestões)
function contarComidas(filtro) {
  const cont = new Map();
  Object.keys(store.dias).sort().forEach((id) => filtro(dia(id)).forEach((c) => {
    const k = U.norm(c); if (!k) return;
    const e = cont.get(k) || { nome: c, n: 0 }; e.n++; e.nome = c; cont.set(k, e);
  }));
  return [...cont.values()].sort((a, b) => b.n - a.n);
}
const sugRefeicao = (tipo) => contarComidas((d) => d.ev?.[tipo]?.comidas || []);
const sugExtra = (tipo, campo) => contarComidas((d) => Object.values(d.extras || {}).filter((x) => x.tipo === tipo && x[campo]).flatMap((x) => (Array.isArray(x[campo]) ? x[campo] : [x[campo]])));

// resumo curto de cada registro
function resumoSono(tipo, e) {
  if (!e) return '';
  const p = [];
  if (tipo === 'acordou' && e.bem != null) p.push(e.bem ? 'Acordou bem' : 'Não acordou bem');
  if ((tipo === 'cochilo' || tipo === 'dormir') && e.facil != null) p.push(e.facil ? 'Dormiu fácil' : 'Custou a dormir');
  if (e.despertou != null && (tipo === 'acordou' || tipo === 'despertar')) p.push(e.despertou ? `despertou ${e.vezes || ''}×` : 'não despertou');
  if (typeof e.pele === 'number') p.push(`pele ${e.pele}${e.rosto?.length ? ' (' + e.rosto.join(', ').toLowerCase() + ')' : ''}`);
  return p.join(' · ');
}
function resumoRef(e) {
  if (!e) return '';
  const p = [];
  if (e.comidas?.length) p.push(e.comidas.join(', '));
  if (e.quanto) p.push(e.quanto.toLowerCase());
  return p.join(' · ');
}
function resumoExtra(x) {
  switch (x.tipo) {
    case 'remedio': return [x.nome, x.dose ? `${x.dose} ${x.unidade || ''}` : ''].filter(Boolean).join(' · ');
    case 'comida': return [x.comidas?.join(', '), x.quanto?.toLowerCase()].filter(Boolean).join(' · ');
    case 'hidratante': case 'pomada': return [x.produto, x.rosto?.join(', ').toLowerCase()].filter(Boolean).join(' · ');
    case 'banho': return x.produto || '';
    case 'evacuou': return x.aparencia ? `Aparência ${x.aparencia.toLowerCase()}` : '';
    case 'outro': return [x.descricao, x.quantidade ? `${x.quantidade} ${x.unidade || ''}` : ''].filter(Boolean).join(' · ');
    default: return '';
  }
}
const nomeExtra = (x) => (x.tipo === 'outro' && x.descricao ? x.descricao : U.extraInfo(x.tipo).nome);

// ───────────────────────── pedaços de tela ─────────────────────────

const statusCor = () => {
  if (store.mode === 'local') return '#B8B2C8';
  if (store.error) return '#E07A5F';
  if (store.fromCache || store.pending) return '#F2C94C';
  return '#6CC59B';
};

function nav(ativo) {
  const it = (h, ic, nome, k) => `<a href="#/${h}" class="${ativo === k ? 'on' : ''}" ${ativo === k ? 'aria-current="page"' : ''}>${icon(ic)}${nome}</a>`;
  return `<nav class="nav">${it('', 'sun', 'Hoje', 'hoje')}${it('diario', 'book', 'Diário', 'diario')}${it('relatorios', 'chart', 'Relatórios', 'rel')}${it('remedios', 'pill', 'Remédios', 'rem')}</nav>`;
}
function subtopo(titulo, sub, volta = '#/') {
  return `<div class="subtop"><a class="back" href="${volta}" aria-label="Voltar">${icon('left')}</a><div class="col"><h1>${esc(titulo)}</h1>${sub ? `<span class="sm">${esc(sub)}</span>` : ''}</div></div>`;
}
function heroHora(cor, ic, rotulo, hora) {
  const [bg, ink] = COR[cor];
  return `<div class="hero mx" style="background:${bg}">
  <span class="ic" style="color:${ink}">${icon(ic)}</span>
  <label class="col grow"><span class="sm" style="color:${ink}">${esc(rotulo)}</span><input class="time" type="time" data-i="hora" value="${esc(hora)}" aria-label="${esc(rotulo)}"></label>
  <div class="step"><button data-a="p5" aria-label="Mais 5 minutos" style="color:${ink}">+5</button><button data-a="m5" aria-label="Menos 5 minutos" style="color:${ink}">−5</button></div>
  </div>`;
}
function simNao(k, v, label) {
  return `<div class="q"><span class="ql">${esc(label)}</span><div class="seg">
  <button data-a="set" data-k="${k}" data-v="1" class="${v === true ? 'on' : ''}">Sim</button>
  <button data-a="set" data-k="${k}" data-v="0" class="${v === false ? 'on' : ''}">Não</button></div></div>`;
}
function escolha(k, opcoes, v, cls = '') {
  return `<div class="seg ${cls}">${opcoes.map((o) => `<button data-a="pick" data-k="${k}" data-v="${esc(o)}" class="${v === o ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`;
}
function escalaPele(v) {
  return `<div class="q"><span class="ql">Como está a dermatite?</span>
  <div class="scale">${PELE_CORES.map((c, n) => `<button data-a="pele" data-v="${n}" class="${v === n ? 'on' : ''}" style="background:${c}" aria-label="Nível ${n}">${n}</button>`).join('')}</div>
  <div class="row" style="justify-content:space-between"><span class="xs">0 · pele limpinha</span><span class="xs">5 · crise forte</span></div></div>`;
}
function rostoChips(sel, label = 'Onde no rosto?', lista = ROSTO) {
  return `<div class="q"><span class="ql">${esc(label)}</span><div class="wrap">${lista.map((r) => `<button data-a="rosto" data-v="${esc(r)}" class="chip ${sel.includes(r) ? 'on' : ''}">${esc(r)}</button>`).join('')}</div></div>`;
}
function obsBox(v, ph = 'Algo diferente? Coceira, vermelhidão, humor…') {
  return `<div class="card mx" style="gap:10px"><label class="ql" for="obs">Observações</label><textarea id="obs" class="in" rows="3" data-i="obs" placeholder="${esc(ph)}">${esc(v || '')}</textarea></div>`;
}
function saveBar(label = 'Salvar', cls = 'pri') {
  return `<div class="savebar"><button class="btn ${cls}" data-a="save">${esc(label)}</button></div>`;
}
function delBtn(existe, txt = 'Apagar este registro') {
  return existe ? `<button class="btn danger mx" data-a="del">${esc(txt)}</button>` : '';
}
function tags(lista, cls = '', acao = 'rm') {
  return lista.map((c, i) => `<span class="tag ${cls}">${esc(c)}<button data-a="${acao}" data-v="${i}" aria-label="Remover ${esc(c)}">×</button></span>`).join('');
}
function campoComida(id, valor, placeholder = 'Digite um alimento e aperte Enter') {
  return `<div class="row"><input id="${id}" class="in grow" data-i="${id}" data-enter="add_${id}" value="${esc(valor || '')}" placeholder="${esc(placeholder)}" enterkeyhint="done" autocomplete="off">
  <button class="btn pri" data-a="add_${id}" aria-label="Adicionar" style="width:52px;padding:0">${icon('plus')}</button></div>`;
}
function sugestoes(lista, acao = 'sug', titulo = '') {
  if (!lista.length) return '';
  return `${titulo ? `<span class="sm">${esc(titulo)}</span>` : ''}<div class="wrap">${lista.map((s) => `<button class="sug" data-a="${acao}" data-v="${esc(s.nome)}"><b>+</b>${esc(s.nome)}${s.n > 1 ? ` <small>${s.n}×</small>` : ''}</button>`).join('')}</div>`;
}
function addTexto(lista, texto) {
  const t = U.cap(texto);
  if (!t) return false;
  if (lista.some((c) => U.norm(c) === U.norm(t))) return false;
  lista.push(t); return true;
}

// ───────────────────────── tela: Hoje ─────────────────────────

function Home() {
  const linha = (k, opts = {}) => {
    const ehRef = isRef(k);
    const cfg = ehRef ? REFEICOES[k] : SONO[k];
    const e = dia().ev?.[k];
    const [bg, ink] = COR[cfg.cor];
    const href = opts.href || (ehRef ? `#/ref/${k}` : `#/ev/${k}`);
    const resumo = e ? (ehRef ? resumoRef(e) : resumoSono(k, e)) : (opts.pendente || 'Ainda não registrado');
    const dir = e?.hora ? `<span class="ok">${esc(e.hora)}<span class="okdot">${icon('check', 'style="width:14px;height:14px;stroke-width:3"')}</span></span>` : `<span class="go">${esc(opts.chip || 'Registrar')}</span>`;
    return `<a class="it" href="${href}"><span class="ic" style="background:${bg};color:${ink}">${icon(cfg.icone)}</span><span class="col grow"><span class="nm">${esc(cfg.nome)}</span><span class="sb">${esc(resumo)}</span></span>${dir}</a>`;
  };

  const blocoAldeia = () => {
    const foi = dia().aldeia?.foi ?? true;
    const feito = dia().ev?.lancheManha && dia().ev?.almoco;
    return `<div class="aldeia">
      <div class="row" style="padding:0 2px"><span class="ic" style="width:36px;height:36px;border-radius:12px;background:#fff;color:var(--sky-ink)">${icon('house')}</span>
      <span class="col grow"><span style="font-weight:800;font-size:15px">${foi ? 'Foi para a Aldeia' : 'Não foi para a Aldeia'}</span><span class="xs" style="color:#2D5F8C">${foi ? 'Lanche e almoço vêm do print da creche' : 'Lanche e almoço preenchidos em casa'}</span></span>
      <button class="switch" role="switch" aria-checked="${foi}" aria-label="Foi para a Aldeia" data-a="aldeia"></button></div>
      ${foi ? linha('lancheManha', { href: '#/aldeia', chip: 'Na Aldeia', pendente: 'Aguardando o print' }) + linha('almoco', { href: '#/aldeia', chip: 'Na Aldeia', pendente: 'Aguardando o print' })
            + `<a class="btn sky" href="#/aldeia">${icon(feito ? 'check' : 'camera')}${feito ? 'Ver registros da Aldeia' : 'Enviar print da Aldeia'}</a>`
            : linha('lancheManha') + linha('almoco')}
    </div>`;
  };

  return {
    live: true,
    html() {
      const hoje = U.todayId();
      const d = dia();
      const semana = [-3, -2, -1, 0, 1, 2, 3].map((i) => {
        const id = U.addDays(S.date, i); const dt = U.parseId(id);
        return `<button class="day ${i === 0 ? 'on' : ''} ${temDados(id) ? 'has' : ''}" data-a="dia" data-v="${id}" aria-label="${esc(U.longDate(id))}"><span class="w">${U.DIAS[dt.getDay()]}</span><span class="n">${dt.getDate()}</span><span class="mk"></span></button>`;
      }).join('');
      const pa = peleAgora(S.date);
      const refs = Object.keys(REFEICOES).filter((k) => d.ev?.[k]).length;
      const pend = dosesPendentes(S.date).slice(0, 3).map((x) => {
        const n = remedioCobre(x.r, S.date) && x.r.dias ? ` (dia ${U.diffDays(x.r.inicio, S.date) + 1} de ${x.r.dias})` : '';
        return `<div class="med mx"><span class="ic" style="background:#fff;color:var(--pink-ink)">${icon('pill')}</span>
        <span class="col grow"><span class="t">${esc(x.r.nome)}${x.r.dose ? ' · ' + esc(x.r.dose) : ''}</span><span class="s">Dose das ${esc(x.h)} foi dada?${n}</span></span>
        <button class="y" data-a="dose" data-k="${x.key}" data-v="1">Sim</button><button class="n" data-a="dose" data-k="${x.key}" data-v="0">Não</button></div>`;
      }).join('');
      let lista = '';
      ORDEM.forEach((k) => {
        if (k === 'almoco' && U.isWeekday(S.date)) return;
        if (k === 'lancheManha' && U.isWeekday(S.date)) { lista += blocoAldeia(); return; }
        lista += linha(k);
      });
      const extras = Object.entries(d.extras || {}).sort((a, b) => U.toMin(a[1].hora) - U.toMin(b[1].hora));
      const listaExtras = extras.map(([id, x]) => {
        const info = U.extraInfo(x.tipo);
        return `<a class="it" href="#/extra/${id}"><span class="ic" style="background:${info.bg};color:${info.ring}">${icon(x.tipo === 'remedio' ? 'pill' : x.tipo === 'banho' ? 'bath' : x.tipo === 'comida' ? 'apple' : 'star')}</span><span class="col grow"><span class="nm">${esc(nomeExtra(x))}</span><span class="sb">${esc(resumoExtra(x) || 'Registrado')}</span></span><span class="ok">${esc(x.hora || '')}</span></a>`;
      }).join('');
      const alerta = store.error === 'permission-denied'
        ? `<div class="note mx" style="background:var(--pink);color:#8C2F51">Sem permissão para ver os dados da família. Confira se seu e-mail está nas regras do Firebase (veja o LEIA-ME).</div>` : '';

      return `
      <div class="top"><div class="col"><span class="sm">${S.date === hoje ? 'Hoje · ' : ''}${esc(U.longDate(S.date))}</span><h1>Diário do Ravi</h1></div>
      <button class="avatar" data-a="conta" aria-label="Conta e sincronização">R<span class="dot" style="background:${statusCor()}"></span></button></div>
      ${alerta}
      <div class="week">${semana}</div>
      ${S.date !== hoje ? `<div class="px"><button class="today-link" data-a="hoje">Voltar para hoje</button></div>` : ''}
      <div class="card mx stats">
        <div class="stat"><span class="sm">Pele agora</span><span class="row" style="gap:6px">${pa == null ? '<span class="big">—</span>' : `<span class="lvl" style="background:${PELE_CORES[pa]}">${pa}</span><span style="font-weight:800;font-size:14px">${U.PELE_NOMES[pa]}</span>`}</span></div>
        <div class="stat"><span class="sm">Sono da noite</span><span class="big">${U.dur(sonoNoite(S.date))}</span></div>
        <div class="stat"><span class="sm">Refeições</span><span class="big">${refs} de 5</span></div>
      </div>
      ${pend}
      <div class="sec"><h2>${S.date === hoje ? 'O dia de hoje' : 'O dia'}</h2><a class="pill" href="#/extra">${icon('plus', 'style="width:16px;height:16px;stroke-width:2.5"')}Item extra</a></div>
      <div class="list">${lista}</div>
      ${listaExtras ? `<div class="sec"><h2>Extras do dia</h2></div><div class="list">${listaExtras}</div>` : ''}
      ${nav('hoje')}`;
    },
    act(a, el) {
      if (a === 'dia') { S.date = el.dataset.v; S.seguirHoje = S.date === U.todayId(); render(); }
      if (a === 'hoje') { S.date = U.todayId(); S.seguirHoje = true; render(); }
      if (a === 'conta') go('#/conta');
      if (a === 'aldeia') { const foi = dia().aldeia?.foi ?? true; store.setDay(S.date, 'aldeia.foi', !foi); }
      if (a === 'dose') {
        store.setDay(S.date, `doses.${el.dataset.k}`, { dada: el.dataset.v === '1', em: U.nowHM() });
        U.toast(el.dataset.v === '1' ? 'Dose registrada' : 'Anotado: dose não dada');
      }
    }
  };
}

// ───────────────────────── telas de sono ─────────────────────────

function SonoView(tipo) {
  const cfg = SONO[tipo];
  if (!cfg) return Home();
  const e = dia().ev?.[tipo];
  const st = {
    hora: e?.hora || U.nowHM(), bem: e?.bem ?? null, facil: e?.facil ?? null, despertou: e?.despertou ?? null,
    vezes: e?.vezes || null, pele: e?.pele ?? null, rosto: [...(e?.rosto || [])], obs: e?.obs || ''
  };
  return {
    html() {
      const q1 = cfg.q1 ? simNao(cfg.q1.key, st[cfg.q1.key], cfg.q1.label) : '';
      const q2 = cfg.q2 ? simNao('despertou', st.despertou, cfg.q2.label) + (st.despertou ? `<div class="sub"><span class="sm">Quantas vezes?</span><div class="nums">${['1', '2', '3', '4+'].map((n) => `<button data-a="vezes" data-v="${n}" class="${st.vezes === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : '') : '';
      return `${subtopo(cfg.nome, U.longDate(S.date))}
      ${heroHora(cfg.cor, cfg.icone, cfg.rotuloHora, st.hora)}
      <div class="card mx gap18">${q1}${q2 ? `<div class="q" style="gap:10px">${q2}</div>` : ''}${escalaPele(st.pele)}${rostoChips(st.rosto)}</div>
      ${obsBox(st.obs)}
      ${delBtn(!!e)}
      ${saveBar()}`;
    },
    input(k, el) { st[k] = el.value; },
    act(a, el) {
      const v = el.dataset.v;
      if (a === 'set') { st[el.dataset.k] = v === '1'; if (el.dataset.k === 'despertou' && v !== '1') st.vezes = null; }
      if (a === 'vezes') st.vezes = v;
      if (a === 'pele') st.pele = st.pele === Number(v) ? null : Number(v);
      if (a === 'rosto') st.rosto = st.rosto.includes(v) ? st.rosto.filter((r) => r !== v) : [...st.rosto, v];
      if (a === 'p5') st.hora = U.addMin(st.hora, 5);
      if (a === 'm5') st.hora = U.addMin(st.hora, -5);
      if (a === 'save') {
        if (!st.hora) return U.toast('Coloque a hora');
        const out = { hora: st.hora, pele: st.pele, rosto: st.rosto, obs: st.obs.trim(), em: Date.now() };
        if (cfg.q1) out[cfg.q1.key] = st[cfg.q1.key];
        if (cfg.q2) { out.despertou = st.despertou; out.vezes = st.despertou ? st.vezes : null; }
        store.setDay(S.date, `ev.${tipo}`, out);
        U.toast('Salvo!'); return go('#/');
      }
      if (a === 'del') { if (confirm('Apagar este registro?')) { store.delDay(S.date, `ev.${tipo}`); return go('#/'); } return; }
      render();
    }
  };
}

// ───────────────────────── telas de refeição ─────────────────────────

function RefView(tipo) {
  const cfg = REFEICOES[tipo];
  if (!cfg) return Home();
  const e = dia().ev?.[tipo];
  const st = { hora: e?.hora || U.nowHM(), comidas: [...(e?.comidas || [])], quanto: e?.quanto || null, obs: e?.obs || '', novo: '', foco: false };
  const salvar = () => {
    if (st.novo.trim()) addTexto(st.comidas, st.novo);
    if (!st.hora) return U.toast('Coloque a hora');
    if (!st.comidas.length && !st.quanto) return U.toast('Adicione o que ele comeu');
    store.setDay(S.date, `ev.${tipo}`, { hora: st.hora, comidas: st.comidas, quanto: st.quanto, obs: st.obs.trim(), origem: 'casa', em: Date.now() });
    U.toast('Refeição salva!'); go('#/');
  };
  return {
    html() {
      const sug = sugRefeicao(tipo).filter((s) => !st.comidas.some((c) => U.norm(c) === U.norm(s.nome))).slice(0, 14);
      return `${subtopo(cfg.nome, U.longDate(S.date))}
      ${heroHora(cfg.cor, cfg.icone, 'Hora', st.hora)}
      <div class="card mx">
        <label class="ql" for="novo">O que ele comeu?</label>
        ${campoComida('novo', st.novo)}
        ${st.comidas.length ? `<div class="wrap">${tags(st.comidas)}</div>` : ''}
        ${sug.length ? `<div style="height:1px;background:var(--line)"></div>${sugestoes(sug, 'sug', `Ele costuma comer no ${cfg.nome.toLowerCase()}`)}` : `<span class="xs">Com o uso, aqui vão aparecer os alimentos que ele mais come nessa refeição.</span>`}
      </div>
      <div class="card mx"><span class="ql">Quanto comeu?</span>${escolha('quanto', QUANTO, st.quanto, 'green')}</div>
      ${obsBox(st.obs, 'Recusou algo? Comeu algo novo? Ficou vermelhinho depois?')}
      ${delBtn(!!e)}
      ${saveBar('Salvar refeição')}`;
    },
    after() { if (st.foco) { const i = document.getElementById('novo'); i && i.focus(); st.foco = false; } },
    input(k, el) { st[k] = el.value; },
    act(a, el) {
      const v = el.dataset.v;
      if (a === 'add_novo') { addTexto(st.comidas, st.novo); st.novo = ''; st.foco = true; }
      if (a === 'rm') st.comidas.splice(Number(v), 1);
      if (a === 'sug') addTexto(st.comidas, v);
      if (a === 'pick') st.quanto = st.quanto === v ? null : v;
      if (a === 'p5') st.hora = U.addMin(st.hora, 5);
      if (a === 'm5') st.hora = U.addMin(st.hora, -5);
      if (a === 'save') return salvar();
      if (a === 'del') { if (confirm('Apagar esta refeição?')) { store.delDay(S.date, `ev.${tipo}`); return go('#/'); } return; }
      render();
    }
  };
}

// ───────────────────────── tela: Aldeia ─────────────────────────

function AldeiaView() {
  const d = dia();
  const meal = (k, h) => ({ hora: d.ev?.[k]?.hora || h, comidas: [...(d.ev?.[k]?.comidas || [])], quanto: d.ev?.[k]?.quanto || null, novo: '' });
  const st = {
    foi: d.aldeia?.foi ?? true,
    lm: meal('lancheManha', '09:30'), al: meal('almoco', '11:30'),
    evac: d.aldeia?.evacuacao || null, banhos: d.aldeia?.banhos ?? null, obs: d.aldeia?.obs || '',
    prints: { cardapio: false, diario: false }, lendo: null
  };
  const evacOpcoes = ['Não evacuou', ...APARENCIA];
  const evacAtual = () => (!st.evac ? null : st.evac.evacuou === false ? 'Não evacuou' : st.evac.aparencia);

  const cardRef = (k, nome) => {
    const m = st[k];
    return `<div class="card mx">
      <div class="row" style="justify-content:space-between"><span class="ql">${nome}</span>
      <input type="time" class="in" data-i="hora_${k}" value="${esc(m.hora)}" style="width:132px;padding:8px 10px;font-weight:800" aria-label="Hora do ${nome}"></div>
      ${m.comidas.length ? `<div class="wrap">${tags(m.comidas, 'sky', 'rm_' + k)}</div>` : '<span class="xs">Nenhum alimento ainda. Envie o print do cardápio ou digite abaixo.</span>'}
      ${campoComida('novo_' + k, m.novo, 'Adicionar alimento')}
      <span class="sm">Quanto comeu?</span>
      ${escolha('quanto_' + k, QUANTO, m.quanto, 'green')}
    </div>`;
  };

  async function lerArquivos(files) {
    const lista = [...files].slice(0, 4);
    let lidos = 0;
    for (let i = 0; i < lista.length; i++) {
      st.lendo = { i: i + 1, n: lista.length, p: 0 }; render();
      try {
        const texto = await lerImagem(lista[i], (p) => { const bar = document.querySelector('.progress i'); if (bar) bar.style.width = Math.round(p * 100) + '%'; });
        const tipo = tipoDoPrint(texto);
        if (tipo === 'diario') {
          const r = lerDiario(texto);
          if (r.lancheManha) st.lm.quanto = r.lancheManha;
          if (r.almoco) st.al.quanto = r.almoco;
          if (r.evacuacao) st.evac = r.evacuacao;
          if (r.banhos != null) st.banhos = r.banhos;
          st.prints.diario = true; lidos++;
        } else if (tipo === 'cardapio') {
          const r = lerCardapio(texto);
          r.lancheManha.forEach((c) => addTexto(st.lm.comidas, c));
          r.almoco.forEach((c) => addTexto(st.al.comidas, c));
          st.prints.cardapio = true; lidos++;
        } else {
          U.toast('Não reconheci um dos prints. Confira se é o cardápio ou o diário.');
        }
      } catch (err) {
        console.error(err);
        U.toast('Não consegui ler o print. Tente de novo ou preencha à mão.');
      }
    }
    st.lendo = null; render();
    if (lidos) U.toast('Pronto! Confira os dados antes de salvar.');
  }

  return {
    html() {
      const thumb = (ok, nome, info) => `<div class="col" style="gap:6px"><div class="thumb ${ok ? 'ok' : ''}">${icon(ok ? 'check' : 'image')}${ok ? 'Lido' : 'Ainda não enviado'}</div><span style="font-weight:800;font-size:14px">${nome}</span><span class="xs">${info}</span></div>`;
      const corpo = st.foi ? `
      <div class="card mx">
        <span class="ql">Prints da creche de hoje</span>
        <div class="thumbs">${thumb(st.prints.cardapio, 'Cardápio do dia', 'O que foi servido')}${thumb(st.prints.diario, 'Diário do dia', 'Quanto comeu, evacuação e banho')}</div>
        ${st.lendo ? `<div class="col" style="gap:6px"><span class="sm">Lendo o print ${st.lendo.i} de ${st.lendo.n}…</span><div class="progress"><i style="width:0%"></i></div><span class="xs">Na primeira vez demora um pouquinho mais.</span></div>`
          : `<label class="btn dash" style="color:var(--sky-ink);border-color:#9CC3E6;background:#F8FBFE">${icon('image')}Escolher prints na galeria<input type="file" accept="image/*" multiple data-c="files" class="hidden"></label>`}
        <div class="note">${icon('lock', 'style="width:20px;height:20px"')}<span>A leitura é feita no próprio celular. O print não sai do aparelho e não fica guardado; só o texto entra no diário.</span></div>
      </div>
      <div class="row mx"><span style="width:8px;height:8px;border-radius:4px;background:var(--sky-ink)"></span><span style="font-weight:800;font-size:15px">Confira antes de salvar</span></div>
      ${cardRef('lm', 'Lanche da manhã')}
      ${cardRef('al', 'Almoço')}
      <div class="card mx">
        <span class="ql">Outros registros da creche</span>
        <span class="sm">Evacuação</span>
        <div class="wrap">${evacOpcoes.map((o) => `<button class="chip ${evacAtual() === o ? 'on' : ''}" data-a="evac" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <span class="sm">Banhos na creche</span>
        <div class="nums">${[0, 1, 2, 3].map((n) => `<button data-a="banhos" data-v="${n}" class="${st.banhos === n ? 'on' : ''}">${n}</button>`).join('')}</div>
      </div>
      ${obsBox(st.obs, 'Recado da professora, algo diferente na creche…')}`
        : `<div class="note mx" style="background:var(--soft2);color:var(--muted)">Sem Aldeia hoje: o lanche da manhã e o almoço aparecem na tela inicial para preencher como as outras refeições.</div>`;
      return `${subtopo('Dia de Aldeia', U.longDate(S.date))}
      <div class="mx" style="background:var(--sky);border-radius:24px;padding:14px 16px;display:flex;flex-direction:column;gap:10px">
        <span class="ql">Foi para a Aldeia hoje?</span>
        <div class="seg" style="background:#fff"><button data-a="foi" data-v="1" class="${st.foi ? 'on' : ''}">Sim</button><button data-a="foi" data-v="0" class="${!st.foi ? 'on' : ''}">Não, ficou em casa</button></div>
      </div>
      ${corpo}
      ${st.lendo ? '' : saveBar(st.foi ? 'Salvar registros da Aldeia' : 'Salvar', 'sky')}`;
    },
    input(k, el) {
      if (k === 'obs') st.obs = el.value;
      if (k.startsWith('hora_')) st[k.slice(5)].hora = el.value;
      if (k.startsWith('novo_')) st[k.slice(5)].novo = el.value;
    },
    change(k, el) { if (k === 'files' && el.files?.length) lerArquivos(el.files); },
    act(a, el) {
      const v = el.dataset.v;
      if (a === 'foi') st.foi = v === '1';
      if (a.startsWith('add_novo_')) { const m = st[a.slice(9)]; addTexto(m.comidas, m.novo); m.novo = ''; }
      if (a.startsWith('rm_')) st[a.slice(3)].comidas.splice(Number(v), 1);
      if (a === 'pick') { const m = st[el.dataset.k.slice(7)]; m.quanto = m.quanto === v ? null : v; }
      if (a === 'evac') st.evac = evacAtual() === v ? null : v === 'Não evacuou' ? { evacuou: false, aparencia: null } : { evacuou: true, aparencia: v };
      if (a === 'banhos') st.banhos = st.banhos === Number(v) ? null : Number(v);
      if (a === 'save') {
        if (!st.foi) { store.setDay(S.date, 'aldeia.foi', false); U.toast('Anotado: sem Aldeia hoje'); return go('#/'); }
        ['lm', 'al'].forEach((k) => { const m = st[k]; if (m.novo.trim()) addTexto(m.comidas, m.novo); m.novo = ''; });
        const grava = (k, m) => { if (m.comidas.length || m.quanto) store.setDay(S.date, `ev.${k}`, { hora: m.hora, comidas: m.comidas, quanto: m.quanto, obs: '', origem: 'aldeia', em: Date.now() }); };
        grava('lancheManha', st.lm); grava('almoco', st.al);
        store.setDay(S.date, 'aldeia', { foi: true, evacuacao: st.evac, banhos: st.banhos, obs: st.obs.trim() });
        U.toast('Registros da Aldeia salvos!'); return go('#/');
      }
      render();
    }
  };
}

// ───────────────────────── tela: Item extra ─────────────────────────

function ExtraView(id) {
  const x = id ? dia().extras?.[id] : null;
  if (id && !x) return Home();
  const st = {
    tipo: x?.tipo || 'remedio', hora: x?.hora || U.nowHM(),
    nome: x?.nome || '', dose: x?.dose || '', unidade: x?.unidade || 'ml',
    comidas: [...(x?.comidas || [])], quanto: x?.quanto || null, novo: '',
    produto: x?.produto || '', rosto: [...(x?.rosto || [])], aparencia: x?.aparencia || null,
    descricao: x?.descricao || '', quantidade: x?.quantidade || '', obs: x?.obs || ''
  };
  const rostoExtra = ['Rosto todo', ...ROSTO];
  return {
    html() {
      const t = st.tipo;
      const tipos = U.EXTRAS.map((e) => `<button class="${e.full ? 'full' : ''} ${t === e.id ? 'on' : ''}" style="background:${e.bg};--ring:${e.ring}" data-a="tipo" data-v="${e.id}">${esc(e.nome)}</button>`).join('');
      const unidades = (k, lista) => `<div class="wrap">${lista.map((u) => `<button class="chip ${st[k] === u ? 'on' : ''}" data-a="un" data-k="${k}" data-v="${u}">${u}</button>`).join('')}</div>`;
      let campos = '';
      if (t === 'remedio') {
        const sug = sugExtra('remedio', 'nome').filter((s) => U.norm(s.nome) !== U.norm(st.nome)).slice(0, 8);
        campos = `<label class="ql" for="nome">Qual remédio?</label><input id="nome" class="in" data-i="nome" value="${esc(st.nome)}" placeholder="Nome do remédio" autocomplete="off">
        ${sugestoes(sug, 'sugset', 'Já usados')}
        <label class="ql" for="dose">Dose</label><div class="row"><input id="dose" class="in" data-i="dose" value="${esc(st.dose)}" inputmode="decimal" style="width:90px;text-align:center;font-weight:800">${unidades('unidade', ['ml', 'gotas', 'comprimido'])}</div>`;
      } else if (t === 'comida') {
        const sug = (sugExtra('comida', 'comidas').length ? sugExtra('comida', 'comidas') : contarComidas((d) => Object.keys(REFEICOES).flatMap((k) => d.ev?.[k]?.comidas || [])))
          .filter((s) => !st.comidas.some((c) => U.norm(c) === U.norm(s.nome))).slice(0, 10);
        campos = `<label class="ql" for="novo">O que comeu?</label>${campoComida('novo', st.novo)}
        ${st.comidas.length ? `<div class="wrap">${tags(st.comidas)}</div>` : ''}
        ${sugestoes(sug, 'sug', 'Sugestões')}
        <span class="ql">Quanto comeu?</span>${escolha('quanto', QUANTO, st.quanto, 'green')}`;
      } else if (t === 'hidratante' || t === 'pomada') {
        const sug = sugExtra(t, 'produto').filter((s) => U.norm(s.nome) !== U.norm(st.produto)).slice(0, 8);
        campos = `<label class="ql" for="produto">Qual produto?</label><input id="produto" class="in" data-i="produto" value="${esc(st.produto)}" placeholder="Nome ${t === 'pomada' ? 'da pomada' : 'do hidratante'}" autocomplete="off">
        ${sugestoes(sug, 'sugset', 'Já usados')}${rostoChips(st.rosto, 'Onde passou?', rostoExtra)}`;
      } else if (t === 'banho') {
        const sug = sugExtra('banho', 'produto').filter((s) => U.norm(s.nome) !== U.norm(st.produto)).slice(0, 8);
        if (!sug.some((s) => U.norm(s.nome) === 'so agua') && U.norm(st.produto) !== 'so agua') sug.push({ nome: 'Só água', n: 0 });
        campos = `<label class="ql" for="produto">Sabonete ou produto <span class="sm">(opcional)</span></label><input id="produto" class="in" data-i="produto" value="${esc(st.produto)}" placeholder="Ex.: sabonete líquido" autocomplete="off">
        ${sugestoes(sug, 'sugset', 'Já usados')}`;
      } else if (t === 'evacuou') {
        campos = `<span class="ql">Aparência</span>${escolha('aparencia', APARENCIA, st.aparencia, 'green')}`;
      } else if (t === 'outro') {
        campos = `<label class="ql" for="descricao">O que foi?</label><input id="descricao" class="in" data-i="descricao" value="${esc(st.descricao)}" placeholder="Descreva o item" autocomplete="off">
        <label class="ql" for="quantidade">Quantidade <span class="sm">(opcional)</span></label><div class="row"><input id="quantidade" class="in" data-i="quantidade" value="${esc(st.quantidade)}" style="width:90px;text-align:center;font-weight:800">${unidades('unidade', ['unid.', 'ml', 'g', 'colher'])}</div>`;
      } else {
        campos = `<div class="note">${icon('check', 'style="width:20px;height:20px"')}<span>Só a hora já basta. Se quiser, anote algo nas observações.</span></div>`;
      }
      return `${subtopo(x ? 'Editar item extra' : 'Item extra', U.longDate(S.date))}
      <div class="card mx"><span class="ql">O que aconteceu?</span><div class="types">${tipos}</div></div>
      <div class="card mx">
        <div class="row" style="justify-content:space-between"><label class="ql" for="hora">Hora</label><input id="hora" type="time" class="in" data-i="hora" value="${esc(st.hora)}" style="width:130px;font-family:Fredoka;font-weight:600;font-size:20px;background:var(--peach);border:0"></div>
        ${campos}
      </div>
      ${obsBox(st.obs, 'Algum detalhe a mais?')}
      ${delBtn(!!x)}
      ${saveBar(x ? 'Salvar' : 'Adicionar ao dia')}`;
    },
    after() { if (st.foco) { const i = document.getElementById('novo'); i && i.focus(); st.foco = false; } },
    input(k, el) { st[k] = el.value; },
    act(a, el) {
      const v = el.dataset.v;
      if (a === 'tipo') st.tipo = v;
      if (a === 'un') st[el.dataset.k] = v;
      if (a === 'sugset') { if (st.tipo === 'remedio') st.nome = v; else st.produto = v; }
      if (a === 'add_novo') { addTexto(st.comidas, st.novo); st.novo = ''; st.foco = true; }
      if (a === 'rm') st.comidas.splice(Number(v), 1);
      if (a === 'sug') addTexto(st.comidas, v);
      if (a === 'pick') st[el.dataset.k] = st[el.dataset.k] === v ? null : v;
      if (a === 'rosto') st.rosto = st.rosto.includes(v) ? st.rosto.filter((r) => r !== v) : [...st.rosto, v];
      if (a === 'del') { if (confirm('Apagar este item?')) { store.delDay(S.date, `extras.${id}`); return go('#/'); } return; }
      if (a === 'save') {
        const t = st.tipo;
        if (!st.hora) return U.toast('Coloque a hora');
        const o = { tipo: t, hora: st.hora, obs: st.obs.trim(), em: Date.now() };
        if (t === 'remedio') { if (!st.nome.trim()) return U.toast('Qual remédio?'); Object.assign(o, { nome: U.cap(st.nome), dose: st.dose.trim(), unidade: st.unidade }); }
        if (t === 'comida') { if (st.novo.trim()) addTexto(st.comidas, st.novo); if (!st.comidas.length) return U.toast('O que ele comeu?'); Object.assign(o, { comidas: st.comidas, quanto: st.quanto }); }
        if (t === 'hidratante' || t === 'pomada') Object.assign(o, { produto: U.cap(st.produto), rosto: st.rosto });
        if (t === 'banho') o.produto = U.cap(st.produto);
        if (t === 'evacuou') o.aparencia = st.aparencia;
        if (t === 'outro') { if (!st.descricao.trim()) return U.toast('O que foi?'); Object.assign(o, { descricao: U.cap(st.descricao), quantidade: st.quantidade.trim(), unidade: st.unidade }); }
        store.setDay(S.date, `extras.${id || U.uid()}`, o);
        U.toast('Item salvo!'); return go('#/');
      }
      render();
    }
  };
}

// ───────────────────────── tela: Remédios ─────────────────────────

function horariosPara(h1, vezes) {
  const base = U.toMin(h1 || '08:00'); const passo = Math.round(1440 / vezes);
  return Array.from({ length: vezes }, (_, i) => U.fromMin(base + i * passo));
}

function RemediosView() {
  const f = { nome: '', dose: '', h1: '08:00', vezes: 3, horarios: horariosPara('08:00', 3), dias: 7, outro: false, outroDias: '', inicio: U.todayId() };
  return {
    live: true,
    html() {
      const hoje = U.todayId();
      const todos = Object.entries(store.remedios).sort((a, b) => (b[1].criado || 0) - (a[1].criado || 0));
      const ativos = todos.filter(([, r]) => remedioCobre(r, hoje));
      const antigos = todos.filter(([, r]) => !remedioCobre(r, hoje) && r.inicio <= hoje).slice(0, 10);
      const agora = U.toMin(U.nowHM());
      const cards = ativos.map(([rid, r]) => {
        const nDia = U.diffDays(r.inicio, hoje) + 1;
        const doses = dosesDoDia(hoje).filter((d) => d.rid === rid).map((d) => {
          if (d.st) return `<div class="row" style="background:#fff;border-radius:16px;padding:10px 12px"><span class="big" style="font-size:17px;width:56px">${d.h}</span><span class="grow" style="font-weight:700;font-size:14px;color:${d.st.dada ? 'var(--mint-ink)' : 'var(--pink-ink)'}">${d.st.dada ? 'Dada' + (d.st.em ? ' às ' + d.st.em : '') : 'Não foi dada'}</span><button class="go" data-a="desfaz" data-k="${d.key}" style="border:0">Desfazer</button></div>`;
          if (U.toMin(d.h) <= agora + 30) return `<div class="med" style="background:#fff;padding:8px 8px 8px 12px;box-shadow:inset 0 0 0 2px #E58AA8"><span class="big" style="font-size:17px;width:56px">${d.h}</span><span class="grow t" style="font-size:14px">Foi dado?</span><button class="y" data-a="dose" data-k="${d.key}" data-v="1">Sim</button><button class="n" data-a="dose" data-k="${d.key}" data-v="0" style="background:var(--pink)">Não</button></div>`;
          return `<div class="row" style="background:rgba(255,255,255,.6);border-radius:16px;padding:10px 12px"><span class="big" style="font-size:17px;width:56px;color:var(--muted)">${d.h}</span><span class="sm">Mais tarde</span></div>`;
        }).join('');
        const pct = r.dias ? Math.min(100, Math.round((nDia / r.dias) * 100)) : null;
        return `<div class="mx" style="background:var(--pink);border-radius:24px;padding:16px;display:flex;flex-direction:column;gap:12px">
          <div class="row" style="justify-content:space-between;align-items:flex-start"><div class="col"><span class="big">${esc(r.nome)}</span><span class="sm" style="color:#8C2F51">${esc(r.dose || '')}${r.dose ? ' · ' : ''}${r.horarios.length}× ao dia · ${r.dias ? r.dias + ' dias' : 'uso contínuo'}</span></div>
          <span class="fc" style="background:#fff;color:#8C2F51;flex:none">${r.dias ? `Dia ${nDia} de ${r.dias}` : `Dia ${nDia}`}</span></div>
          ${pct != null ? `<div class="progress" style="height:10px"><i style="width:${pct}%;background:#E07A9C"></i></div>` : ''}
          <div class="col" style="gap:8px">${doses}</div>
          ${r.ativo === false ? '<span class="xs" style="text-align:center">Encerrado — último dia hoje</span>' : `<button class="btn danger" data-a="encerrar" data-k="${rid}" style="min-height:36px">Encerrar este tratamento</button>`}
        </div>`;
      }).join('');
      const listaAnt = antigos.map(([, r]) => `<div class="row" style="justify-content:space-between"><span style="font-weight:800">${esc(r.nome)}</span><span class="xs">${U.shortDate(r.inicio)} · ${r.dias ? r.dias + ' dias' : 'contínuo'}</span></div>`).join('');
      const durs = [5, 7, 10, 14];
      return `<div class="top"><h1>Remédios</h1></div>
      ${cards || '<div class="card mx empty">Nenhum tratamento em andamento.</div>'}
      <div class="card mx">
        <h2 style="font-size:19px">Novo remédio de uso prolongado</h2>
        <label class="ql" for="rnome">Nome</label><input id="rnome" class="in" data-i="nome" value="${esc(f.nome)}" placeholder="Ex.: antibiótico, antialérgico" autocomplete="off">
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
          <label class="col" style="gap:8px"><span class="ql">Dose</span><input class="in" data-i="dose" value="${esc(f.dose)}" placeholder="5 ml"></label>
          <label class="col" style="gap:8px"><span class="ql">1º horário</span><input class="in" type="time" data-i="h1" value="${esc(f.h1)}"></label>
        </div>
        <span class="ql">Quantas vezes por dia?</span>
        <div class="nums">${[1, 2, 3, 4].map((n) => `<button data-a="vezes" data-v="${n}" class="${f.vezes === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <span class="sm">Horários (dá para ajustar)</span>
        <div class="wrap">${f.horarios.map((h, i) => `<input class="in" type="time" data-i="hor_${i}" value="${h}" style="width:120px;font-weight:800" aria-label="Horário ${i + 1}">`).join('')}</div>
        <span class="ql">Por quanto tempo?</span>
        <div class="seg c5">${durs.map((n) => `<button data-a="dias" data-v="${n}" class="${!f.outro && f.dias === n ? 'on' : ''}">${n} d</button>`).join('')}<button data-a="dias" data-v="outro" class="${f.outro ? 'on' : ''}">Outro</button></div>
        ${f.outro ? `<div class="row"><input class="in" data-i="outroDias" inputmode="numeric" value="${esc(f.outroDias)}" placeholder="Dias" style="width:100px"><span class="sm">dias · deixe vazio para uso contínuo</span></div>` : ''}
        <label class="row"><span class="ql grow">Começa em</span><input class="in" type="date" data-i="inicio" value="${f.inicio}" style="width:170px"></label>
        <button class="btn pri" data-a="criar" style="min-height:52px">Começar tratamento</button>
      </div>
      ${listaAnt ? `<div class="card mx"><span class="ql">Tratamentos anteriores</span>${listaAnt}</div>` : ''}
      ${nav('rem')}`;
    },
    input(k, el) {
      if (k.startsWith('hor_')) { f.horarios[Number(k.slice(4))] = el.value; return; }
      f[k] = el.value;
      if (k === 'h1') { f.horarios = horariosPara(f.h1, f.vezes); const box = document.querySelectorAll('[data-i^="hor_"]'); box.forEach((b, i) => { b.value = f.horarios[i]; }); }
    },
    act(a, el) {
      const v = el.dataset.v; const hoje = U.todayId();
      if (a === 'vezes') { f.vezes = Number(v); f.horarios = horariosPara(f.h1, f.vezes); }
      if (a === 'dias') { if (v === 'outro') f.outro = true; else { f.outro = false; f.dias = Number(v); } }
      if (a === 'dose') { store.setDay(hoje, `doses.${el.dataset.k}`, { dada: v === '1', em: U.nowHM() }); return; }
      if (a === 'desfaz') { store.delDay(hoje, `doses.${el.dataset.k}`); return; }
      if (a === 'encerrar') {
        if (!confirm('Encerrar este tratamento? As doses de hoje continuam aparecendo.')) return;
        const r = store.remedios[el.dataset.k]; store.setRemedio(el.dataset.k, { ...r, ativo: false, fim: U.addDays(hoje, 1) }); return;
      }
      if (a === 'criar') {
        if (!f.nome.trim()) return U.toast('Qual é o remédio?');
        const hs = [...new Set(f.horarios.filter(Boolean))].sort((x, y) => U.toMin(x) - U.toMin(y));
        if (!hs.length) return U.toast('Coloque os horários');
        const dias = f.outro ? (parseInt(f.outroDias, 10) || null) : f.dias;
        store.setRemedio(U.uid(), { nome: U.cap(f.nome), dose: f.dose.trim(), horarios: hs, inicio: f.inicio || hoje, dias, ativo: true, criado: Date.now() });
        Object.assign(f, { nome: '', dose: '', outro: false, outroDias: '' });
        U.toast('Tratamento começou! O app vai perguntar a cada dose.');
      }
      render();
    }
  };
}

// ───────────────────────── tela: Relatórios ─────────────────────────

function itensAntes(id) {
  // tudo o que ele comeu e os fatores extras de um dia
  const d = dia(id); const itens = new Map();
  const add = (nome, cat) => { const k = cat + ':' + U.norm(nome); if (!itens.has(k)) itens.set(k, { nome, cat }); };
  Object.keys(REFEICOES).forEach((k) => (d.ev?.[k]?.comidas || []).forEach((c) => add(c, 'comida')));
  Object.values(d.extras || {}).forEach((x) => {
    if (x.tipo === 'comida') (x.comidas || []).forEach((c) => add(c, 'comida'));
    else if (x.tipo === 'remedio') add(`Remédio: ${x.nome}`, 'fator');
    else if ((x.tipo === 'hidratante' || x.tipo === 'pomada' || x.tipo === 'banho') && x.produto) add(`${U.extraInfo(x.tipo).nome}: ${x.produto}`, 'fator');
    else if (x.tipo !== 'outro' && x.tipo !== 'evacuou') add(U.extraInfo(x.tipo).nome, 'fator');
  });
  return [...itens.values()];
}

// Compara o que apareceu na véspera dos dias do grupo com o que costuma aparecer
// na véspera de qualquer dia. Só mostra o que aparece MAIS do que o normal,
// para não destacar coisas do dia a dia (pão, hidratante de sempre).
function analisar(ids, filtro) {
  const base = ids.filter((id) => peleDoDia(id) != null && itensAntes(U.addDays(id, -1)).length);
  const grupo = base.filter((id) => filtro(peleDoDia(id)));
  const contar = (lista) => {
    const m = new Map();
    lista.forEach((id) => itensAntes(U.addDays(id, -1)).forEach((it) => {
      const k = it.cat + ':' + U.norm(it.nome); const e = m.get(k) || { ...it, n: 0 }; e.n++; m.set(k, e);
    }));
    return m;
  };
  const todos = contar(base); const g = contar(grupo);
  const min = grupo.length >= 3 ? 2 : 1;
  const itens = [...g.entries()].map(([k, e]) => {
    const taxa = e.n / grupo.length; const geral = (todos.get(k)?.n || 0) / base.length;
    return { ...e, taxa, geral, dif: taxa - geral };
  }).filter((e) => e.n >= min && (base.length === grupo.length || e.dif >= 0.15))
    .sort((a, b) => b.dif - a.dif || b.n - a.n).slice(0, 6);
  return { N: grupo.length, itens };
}

function RelView() {
  const st = { dias: 14 };
  return {
    live: true,
    html() {
      const hoje = U.todayId(); const n = st.dias;
      const ids = Array.from({ length: n }, (_, i) => U.addDays(hoje, i - n + 1));
      const antes = Array.from({ length: n }, (_, i) => U.addDays(hoje, i - 2 * n + 1));
      const media = (arr) => { const v = arr.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const pele = ids.map(peleDoDia); const mPele = media(pele); const mAntes = media(antes.map(peleDoDia));
      const diff = mPele != null && mAntes != null ? mPele - mAntes : null;
      const tend = diff == null ? '' : diff <= -0.3 ? '<span class="fc" style="background:var(--mint);color:var(--mint-ink)">melhorando</span>' : diff >= 0.3 ? '<span class="fc" style="background:var(--pink);color:#8C2F51">piorando</span>' : '<span class="fc" style="background:var(--soft);color:var(--muted)">estável</span>';
      const gap = n > 30 ? 1 : n > 14 ? 2 : 5;
      const barsPele = pele.map((p, i) => `<div title="${U.shortDate(ids[i])}: ${p == null ? 'sem registro' : U.fmtNum(p)}" style="height:${p == null ? 4 : Math.round(p * 20 + 10)}px;background:${p == null ? '#EEEAF5' : PELE_CORES[Math.round(p)]}"></div>`).join('');
      const rotulos = `<div class="row xs" style="justify-content:space-between"><span>${U.shortDate(ids[0])}</span><span>${U.shortDate(ids[Math.floor(n / 2)])}</span><span>hoje</span></div>`;

      const noites = ids.map(sonoNoite); const mSono = media(noites);
      const desp = ids.map((id) => { const a = dia(id).ev?.acordou; return a && a.despertou != null ? (a.despertou ? vezesNum(a.vezes) : 0) : null; });
      const barsSono = noites.map((m, i) => `<div title="${U.shortDate(ids[i])}: ${U.dur(m)}" style="height:${m == null ? 4 : Math.max(8, Math.round((m / 60 - 6) * 14))}px;background:${m == null ? '#EEEAF5' : '#C9BCF5'}"></div>`).join('');
      const coch = ids.map(cochiloDur); const facil = ids.map((id) => dia(id).ev?.cochilo?.facil).filter((x) => x != null);

      const qt = { Repetiu: 0, 'Comeu tudo': 0, 'Comeu metade': 0, Recusou: 0 };
      ids.forEach((id) => { const d = dia(id); Object.keys(REFEICOES).forEach((k) => { const q = d.ev?.[k]?.quanto; if (q in qt) qt[q]++; }); Object.values(d.extras || {}).forEach((x) => { if (x.tipo === 'comida' && x.quanto in qt) qt[x.quanto]++; }); });

      const alto = analisar(ids, (p) => p >= 3); const baixo = analisar(ids, (p) => p <= 1);
      const chips = (r, bg, cor) => r.itens.length ? `<div class="wrap">${r.itens.map((e) => `<span class="fc" style="background:${bg};color:${cor}" title="Aparece na véspera de ${Math.round(e.geral * 100)}% dos dias em geral">${esc(e.nome)} · ${e.n} de ${r.N}</span>`).join('')}</div>` : `<span class="xs">${r.N ? 'Nada aparece mais do que o normal antes desses dias.' : 'Ainda não há dias assim com o dia anterior anotado.'}</span>`;

      return `<div class="top"><h1>Relatórios</h1></div>
      <div class="mx seg c3" style="background:#fff">${[[14, '2 semanas'], [30, 'Mês'], [90, '3 meses']].map(([d, t]) => `<button data-a="per" data-v="${d}" class="${st.dias === d ? 'on' : ''}">${t}</button>`).join('')}</div>

      <div class="card mx">
        <div class="row" style="justify-content:space-between;align-items:flex-end"><div class="col"><h2 style="font-size:19px">Como está a pele</h2><span class="sm">Nível da dermatite por dia (média)</span></div>${tend}</div>
        <div class="bars" style="height:120px;grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${barsPele}</div>${rotulos}
        <div class="minis"><div class="mini"><span class="sm">Média</span><span class="big" style="font-size:24px">${U.fmtNum(mPele)}</span></div>
        <div class="mini"><span class="sm">vs. período anterior</span><span class="big" style="font-size:24px;color:${diff == null ? 'var(--ink)' : diff <= 0 ? 'var(--mint-ink)' : 'var(--pink-ink)'}">${diff == null ? '—' : (diff > 0 ? '+' : diff < 0 ? '−' : '') + U.fmtNum(Math.abs(diff))}</span></div></div>
      </div>

      <div class="card mx">
        <div class="col"><h2 style="font-size:19px">Sono da noite</h2><span class="sm">Da hora de dormir até acordar no dia seguinte</span></div>
        <div class="bars" style="height:100px;grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${barsSono}</div>${rotulos}
        <div class="minis"><div class="mini"><span class="sm">Média por noite</span><span class="big" style="font-size:24px">${U.dur(mSono)}</span></div>
        <div class="mini"><span class="sm">Despertares</span><span class="big" style="font-size:24px">${U.fmtNum(media(desp))}<span style="font-size:14px"> /noite</span></span></div></div>
      </div>

      <div class="card mx" style="flex-direction:row;align-items:center;gap:14px">
        <span class="ic" style="width:52px;height:52px;border-radius:18px;background:var(--pri-soft);color:var(--pri)">${icon('moon')}</span>
        <div class="col grow"><h2 style="font-size:19px">Cochilos</h2><span class="sm">Média de ${U.dur(media(coch))}${facil.length ? ` · dormiu fácil em ${facil.filter(Boolean).length} de ${facil.length}` : ''}</span></div>
      </div>

      <div class="card mx">
        <h2 style="font-size:19px">Quanto comeu</h2>
        <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px">${Object.entries(qt).map(([k, v]) => `<div class="mini" style="padding:8px;align-items:center"><span class="big">${v}</span><span class="xs" style="text-align:center">${k}</span></div>`).join('')}</div>
      </div>

      <div class="card mx">
        <div class="col"><h2 style="font-size:19px">Comida, produtos e pele</h2><span class="sm">O que apareceu na véspera dos dias de pele alta ou baixa mais do que costuma aparecer</span></div>
        <span style="font-weight:800;font-size:14px;color:#9A3450">Antes de dias com pele 3 ou mais</span>${chips(alto, 'var(--pink)', '#8C2F51')}
        <span style="font-weight:800;font-size:14px;color:var(--mint-ink)">Antes de dias com pele 0 ou 1</span>${chips(baixo, 'var(--mint)', '#245F44')}
        <span class="xs" style="background:var(--soft2);border-radius:12px;padding:8px 10px">São pistas para levar à consulta, não uma conclusão.</span>
      </div>
      ${nav('rel')}`;
    },
    act(a, el) { if (a === 'per') { st.dias = Number(el.dataset.v); render(); } }
  };
}

// ───────────────────────── tela: Diário ─────────────────────────

function eventosDoDia(id) {
  const d = dia(id); const out = [];
  const cores = { acordou: '#F2C94C', cochilo: '#A391EB', despertar: '#F2C94C', dormir: '#7C6BD6', cafe: '#F0A47A', lancheManha: '#6CC59B', almoco: '#6FA8DC', lancheTarde: '#6CC59B', janta: '#F0A47A' };
  Object.entries(d.ev || {}).forEach(([k, e]) => {
    if (!e) return;
    const nome = (REFEICOES[k] || SONO[k])?.nome + (e.origem === 'aldeia' ? ' · Aldeia' : '');
    let info = isRef(k) ? resumoRef(e) : resumoSono(k, e);
    if (k === 'despertar' && cochiloDur(id)) info = `Cochilo de ${U.dur(cochiloDur(id))} · ${info}`;
    out.push({ h: e.hora, ord: sortMin(e.hora, k === 'dormir'), nome, info: [info, e.obs].filter(Boolean).join(' — '), cor: cores[k] });
  });
  Object.values(d.extras || {}).forEach((x) => out.push({ h: x.hora, ord: sortMin(x.hora), nome: nomeExtra(x), info: [resumoExtra(x), x.obs].filter(Boolean).join(' — '), cor: '#B8B2C8' }));
  dosesDoDia(id).forEach((x) => { if (x.st) out.push({ h: x.h, ord: sortMin(x.h), nome: `${x.r.nome}${x.r.dose ? ' ' + x.r.dose : ''}`, info: x.st.dada ? `Dose dada${x.st.em ? ' às ' + x.st.em : ''}` : 'Dose não dada', cor: '#E07A9C' }); });
  const al = d.aldeia;
  if (al && al.foi !== false && (al.evacuacao || al.banhos != null || al.obs)) {
    const p = [];
    if (al.evacuacao) p.push(al.evacuacao.evacuou === false ? 'Não evacuou' : `Evacuação ${al.evacuacao.aparencia?.toLowerCase() || ''}`);
    if (al.banhos != null) p.push(`${al.banhos} banho${al.banhos === 1 ? '' : 's'}`);
    if (al.obs) p.push(al.obs);
    out.push({ h: 'Aldeia', ord: 800, nome: 'Na creche', info: p.join(' · '), cor: '#6FA8DC' });
  }
  return out.sort((a, b) => a.ord - b.ord);
}

function DiarioView() {
  const st = { sel: S.date, mes: U.parseId(S.date) };
  st.mes.setDate(1);
  return {
    live: true,
    html() {
      const y = st.mes.getFullYear(); const m = st.mes.getMonth(); const hoje = U.todayId();
      const ini = new Date(y, m, 1, 12).getDay(); const nd = new Date(y, m + 1, 0, 12).getDate();
      let cal = '';
      for (let i = 0; i < ini; i++) cal += '<span></span>';
      for (let dd = 1; dd <= nd; dd++) {
        const id = U.dateId(new Date(y, m, dd, 12)); const p = peleDoDia(id);
        const bg = p != null ? PELE_CORES[Math.round(p)] : temDados(id) ? '#EAE3FF' : '#F7F5FA';
        cal += `<button class="${temDados(id) ? 'd' : ''} ${id === st.sel ? 'sel' : ''} ${id === hoje ? 'today' : ''}" style="background:${bg}" data-a="sel" data-v="${id}" aria-label="${dd} de ${U.MESES[m]}">${dd}</button>`;
      }
      const ev = eventosDoDia(st.sel);
      const p = peleDoDia(st.sel);
      const tl = ev.length ? ev.map((e, i) => `<div class="tl"><span class="h">${esc(e.h || '')}</span><span class="ln"><i style="background:${e.cor}"></i>${i < ev.length - 1 ? '<b></b>' : ''}</span><span class="tx"><strong>${esc(e.nome)}</strong><span>${esc(e.info)}</span></span></div>`).join('')
        : '<div class="empty">Nada anotado neste dia.</div>';
      return `<div class="top"><h1>Diário</h1></div>
      <div class="card mx" style="gap:8px">
        <div class="row" style="justify-content:space-between"><button class="back" style="background:var(--soft)" data-a="mes" data-v="-1" aria-label="Mês anterior">${icon('left')}</button>
        <span class="big" style="font-size:18px">${U.cap(U.MESES[m])} ${y}</span>
        <button class="back" style="background:var(--soft)" data-a="mes" data-v="1" aria-label="Próximo mês">${icon('right')}</button></div>
        <div class="cal xs">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
        <div class="cal">${cal}</div>
        <div class="row xs" style="justify-content:center;gap:6px;padding-top:4px">Pele: ${[0, 2, 4, 5].map((n) => `<span style="width:14px;height:14px;border-radius:5px;background:${PELE_CORES[n]}"></span>${n}`).join(' ')}</div>
      </div>
      <div class="mx col" style="gap:10px">
        <h2 style="font-size:20px">${esc(U.longDate(st.sel))}</h2>
        <div class="stats">
          <div class="mini" style="background:${p != null ? PELE_CORES[Math.round(p)] : 'var(--soft2)'}"><span class="xs" style="color:var(--ink)">Pele (média)</span><span class="big">${U.fmtNum(p)}</span></div>
          <div class="mini" style="background:var(--pri-soft)"><span class="xs" style="color:var(--pri-ink)">Sono</span><span class="big">${U.dur(sonoNoite(st.sel))}</span></div>
          <div class="mini" style="background:var(--sky)"><span class="xs" style="color:#1F4E78">Cochilo</span><span class="big">${U.dur(cochiloDur(st.sel))}</span></div>
        </div>
      </div>
      <div class="card mx" style="padding:14px 14px 6px;gap:0">${tl}</div>
      <button class="btn soft mx" data-a="editar">${icon('book')}Abrir este dia para editar</button>
      ${nav('diario')}`;
    },
    act(a, el) {
      if (a === 'sel') st.sel = el.dataset.v;
      if (a === 'mes') st.mes.setMonth(st.mes.getMonth() + Number(el.dataset.v));
      if (a === 'editar') { S.date = st.sel; S.seguirHoje = S.date === U.todayId(); return go('#/'); }
      render();
    }
  };
}

// ───────────────────────── conta e login ─────────────────────────

function ContaView() {
  return {
    live: true,
    html() {
      const nuvem = store.mode === 'nuvem';
      const status = !nuvem ? 'Guardando só neste aparelho' : store.error ? `Problema: ${store.error}` : store.pending ? 'Enviando alterações…' : store.fromCache ? 'Sem internet — salvo no celular, envia depois' : 'Tudo sincronizado com a família';
      const podeEnviar = nuvem && store.hasLocalData() && !store.localJaEnviado();
      return `${subtopo('Conta e dados', '')}
      <div class="card mx">
        <div class="row"><span style="width:14px;height:14px;border-radius:7px;background:${statusCor()}"></span><span style="font-weight:800">${esc(status)}</span></div>
        ${nuvem ? `<span class="sm">Conectado como ${esc(store.user?.email || '')}</span>` : `<span class="sm">Para a família toda usar o mesmo diário, configure o Firebase seguindo o LEIA-ME. Até lá, tudo fica salvo só neste celular.</span>`}
      </div>
      ${podeEnviar ? `<div class="card mx"><span class="ql">Dados anotados antes do Firebase</span><span class="sm">Este celular tem registros feitos no modo local. Envie para a nuvem para a família ver.</span><button class="btn pri" data-a="enviar">${icon('cloud')}Enviar para a nuvem</button></div>` : ''}
      <div class="card mx"><span class="ql">Cópia de segurança</span><span class="sm">Baixa um arquivo com tudo o que foi anotado.</span><button class="btn soft" data-a="backup">${icon('download')}Baixar cópia</button></div>
      ${nuvem ? `<button class="btn danger mx" data-a="sair">Sair desta conta</button>` : ''}
      <span class="xs" style="text-align:center">Diário do Ravi · versão ${VERSAO}</span>`;
    },
    async act(a) {
      if (a === 'backup') {
        const blob = new Blob([store.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob); const link = document.createElement('a');
        link.href = url; link.download = `diario-ravi-${U.todayId()}.json`; document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      if (a === 'enviar') {
        try { const n = await store.enviarLocalParaNuvem(); U.toast(`${n} registros enviados!`); render(); }
        catch (e) { console.error(e); U.toast('Não deu para enviar agora. Tente com internet.'); }
      }
      if (a === 'sair') { if (confirm('Sair desta conta neste celular?')) { await store.logout(); route(); } }
    }
  };
}

function LoginView() {
  const st = { email: '', senha: '', erro: '', carregando: false };
  const msg = (c) => ({
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'E-mail ou senha incorretos.', 'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'Esse e-mail não parece certo.', 'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
    'auth/network-request-failed': 'Sem internet. Conecte e tente de novo.'
  }[c] || 'Não consegui entrar. Tente de novo.');
  return {
    html() {
      return `<div class="col login mx" style="gap:18px">
        <div class="col" style="align-items:center;gap:10px"><img src="icons/icon-192.png" alt="" width="96" height="96" style="border-radius:28px"><h1 style="font-size:30px">Diário do Ravi</h1><span class="sm">Entre com a conta da família</span></div>
        <div class="card" style="gap:12px">
          <label class="col" style="gap:6px"><span class="ql">E-mail</span><input class="in" type="email" data-i="email" value="${esc(st.email)}" autocomplete="username" autocapitalize="none"></label>
          <label class="col" style="gap:6px"><span class="ql">Senha</span><input class="in" type="password" data-i="senha" data-enter="entrar" autocomplete="current-password"></label>
          ${st.erro ? `<span style="color:var(--pink-ink);font-weight:700;font-size:14px">${esc(st.erro)}</span>` : ''}
          <button class="btn pri" data-a="entrar" ${st.carregando ? 'disabled' : ''}>${st.carregando ? 'Entrando…' : 'Entrar'}</button>
          <button class="btn danger" data-a="reset" style="color:var(--pri)">Esqueci a senha</button>
        </div></div>`;
    },
    input(k, el) { st[k] = el.value; },
    async act(a) {
      if (a === 'entrar') {
        st.carregando = true; st.erro = ''; render();
        try { await store.login(st.email, st.senha); if (location.hash !== '#/') location.hash = '#/'; else route(); }
        catch (e) { st.carregando = false; st.erro = msg(e.code); render(); }
      }
      if (a === 'reset') {
        if (!st.email) { st.erro = 'Escreva seu e-mail primeiro.'; return render(); }
        try { await store.resetSenha(st.email); U.toast('Enviamos um e-mail para trocar a senha.'); } catch (e) { st.erro = msg(e.code); render(); }
      }
    }
  };
}

// ───────────────────────── navegação ─────────────────────────

const ROTAS = { '': Home, ev: SonoView, ref: RefView, aldeia: AldeiaView, extra: ExtraView, remedios: RemediosView, relatorios: RelView, diario: DiarioView, conta: ContaView };

function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
function route() {
  const [nome, arg] = location.hash.replace(/^#\/?/, '').split('/');
  if (store.mode === 'nuvem' && !store.user) view = LoginView();
  else view = (ROTAS[nome] || Home)(arg);
  render();
  window.scrollTo(0, 0);
}
function render() {
  const y = window.scrollY;
  app.innerHTML = view.html();
  view.after && view.after();
  window.scrollTo(0, y);
}

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || !app.contains(el)) return;
  e.preventDefault();
  view.act && view.act(el.dataset.a, el, e);
});
app.addEventListener('input', (e) => { const el = e.target.closest('[data-i]'); if (el && view.input) view.input(el.dataset.i, el, e); });
app.addEventListener('change', (e) => { const el = e.target.closest('[data-c]'); if (el && view.change) view.change(el.dataset.c, el, e); });
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const el = e.target.closest('[data-enter]');
  if (el) { e.preventDefault(); view.act && view.act(el.dataset.enter, el, e); }
});
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.seguirHoje && S.date !== U.todayId()) { S.date = U.todayId(); if (view?.live) render(); }
});

let pendente = false;
store.on(() => {
  if (!view?.live || pendente) return;
  // não redesenha enquanto alguém digita
  const ativo = document.activeElement;
  if (ativo && app.contains(ativo) && /INPUT|TEXTAREA/.test(ativo.tagName)) return;
  pendente = true; requestAnimationFrame(() => { pendente = false; render(); });
});

(async function iniciar() {
  app.innerHTML = '<div class="empty" style="padding-top:40vh">Abrindo o diário…</div>';
  store.onAuth = route;
  try { await store.init(); }
  catch (e) { console.error(e); app.innerHTML = '<div class="empty" style="padding-top:30vh">Não consegui abrir o diário. Confira o arquivo firebase-config.js.</div>'; return; }
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
