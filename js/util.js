// Utilidades: datas, horas, texto, ícones e constantes do app.

export const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const DIAS_LONGO = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export const PELE_CORES = ['#BFEBD3', '#DCF0B9', '#FFF0A8', '#FFD6AE', '#FFC0B5', '#F7A9BC'];
export const PELE_NOMES = ['limpinha', 'muito leve', 'leve', 'moderada', 'forte', 'crise'];
export const ROSTO = ['Testa', 'Olhos', 'Bochechas', 'Nariz', 'Ao redor da boca', 'Queixo', 'Pescoço', 'Orelhas'];
export const QUANTO = ['Repetiu', 'Comeu tudo', 'Comeu metade', 'Recusou'];
export const APARENCIA = ['Normal', 'Pastosa', 'Líquida', 'Endurecida'];

export const REFEICOES = {
  cafe: { nome: 'Café da manhã', cor: 'peach', icone: 'cup', hora: '07:00' },
  lancheManha: { nome: 'Lanche da manhã', cor: 'mint', icone: 'apple', hora: '09:30' },
  almoco: { nome: 'Almoço', cor: 'sky', icone: 'fork', hora: '11:30' },
  lancheTarde: { nome: 'Lanche da tarde', cor: 'mint', icone: 'apple', hora: '15:30' },
  janta: { nome: 'Janta', cor: 'peach', icone: 'fork', hora: '19:00' }
};

export const SONO = {
  acordou: { nome: 'Acordou', cor: 'butter', icone: 'sun', rotuloHora: 'Hora', q1: { key: 'bem', label: 'Acordou bem?' }, q2: { key: 'despertou', label: 'Despertou à noite?' } },
  cochilo: { nome: 'Cochilo', cor: 'pri', icone: 'moon', rotuloHora: 'Dormiu às', q1: { key: 'facil', label: 'Cochilou facilmente?' } },
  despertar: { nome: 'Despertar do cochilo', cor: 'butter', icone: 'sunrise', rotuloHora: 'Acordou às', q2: { key: 'despertou', label: 'Despertou durante o cochilo?' } },
  dormir: { nome: 'Dormir', cor: 'pri', icone: 'stars', rotuloHora: 'Dormiu às', q1: { key: 'facil', label: 'Dormiu facilmente?' } }
};

// ordem do dia na tela inicial
export const ORDEM = ['acordou', 'cafe', 'lancheManha', 'almoco', 'cochilo', 'despertar', 'lancheTarde', 'janta', 'dormir'];

export const EXTRAS = [
  { id: 'remedio', nome: 'Deu remédio', bg: '#FDE1EA', ring: '#B23E68' },
  { id: 'roupa', nome: 'Trocou roupa de cama', bg: '#DDEEFC', ring: '#2D6A9F' },
  { id: 'comida', nome: 'Comeu fora de hora', bg: '#FFE6D6', ring: '#B5562C' },
  { id: 'hidratante', nome: 'Passou hidratante', bg: '#DDF4E8', ring: '#2F7A57' },
  { id: 'pomada', nome: 'Passou pomada', bg: '#EAE3FF', ring: '#6A58C9' },
  { id: 'banho', nome: 'Banho', bg: '#FFF2C2', ring: '#8A6A00' },
  { id: 'calor', nome: 'Calor / suou', bg: '#E8F3F7', ring: '#2D6A9F' },
  { id: 'evacuou', nome: 'Evacuou', bg: '#FCEFD9', ring: '#9A5B12' },
  { id: 'outro', nome: 'Outro', bg: '#F4F0FB', ring: '#6A58C9', full: true }
];
export const extraInfo = (id) => EXTRAS.find((e) => e.id === id) || EXTRAS[EXTRAS.length - 1];

export const COR = {
  peach: ['#FFE6D6', '#B5562C'], mint: ['#DDF4E8', '#2F7A57'], sky: ['#DDEEFC', '#2D6A9F'],
  butter: ['#FFF2C2', '#8A6A00'], pri: ['#EAE3FF', '#6A58C9'], pink: ['#FDE1EA', '#B23E68']
};

// ── datas ──
const pad = (n) => String(n).padStart(2, '0');
export const dateId = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseId = (id) => { const [y, m, d] = id.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const todayId = () => dateId(new Date());
export const addDays = (id, n) => { const d = parseId(id); d.setDate(d.getDate() + n); return dateId(d); };
export const diffDays = (a, b) => Math.round((parseId(b) - parseId(a)) / 86400000);
export const weekday = (id) => parseId(id).getDay();
export const isWeekday = (id) => { const w = weekday(id); return w >= 1 && w <= 5; };
export const longDate = (id) => { const d = parseId(id); return `${DIAS_LONGO[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
export const shortDate = (id) => { const d = parseId(id); return `${d.getDate()}/${MESES[d.getMonth()].slice(0, 3)}`; };

// ── horas ──
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const toMin = (hm) => { if (!hm) return null; const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const fromMin = (m) => { m = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
export const addMin = (hm, n) => fromMin(toMin(hm || nowHM()) + n);
export const dur = (min) => { if (min == null) return '—'; const h = Math.floor(min / 60); const m = Math.round(min % 60); return `${h}h${pad(m)}`; };

// ── texto ──
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const cap = (s) => { s = String(s || '').trim(); return s ? s[0].toLocaleUpperCase('pt-BR') + s.slice(1) : s; };
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const fmtNum = (n, d = 1) => (n == null || isNaN(n) ? '—' : n.toFixed(d).replace('.', ','));

// ── ícones (traço, sem emoji) ──
const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  cup: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h2a2 2 0 0 1 0 4h-2"/><path d="M8 3v3M12 3v3"/>',
  apple: '<path d="M12 7c-1.5-1-5-1.5-6.5 1.5S5 16 7.5 19c1.5 2 3 1.5 4.5 1 1.5.5 3 1 4.5-1 2.5-3 3.5-8 2-10.5S13.5 6 12 7z"/><path d="M12 7c0-2 1-3.5 3-4"/>',
  fork: '<path d="M7 2v20M4 2v6a3 3 0 0 0 6 0V2"/><path d="M17 22V2c-2.5 1.5-3.5 4-3.5 7v4H17"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sunrise: '<path d="M17 18a5 5 0 0 0-10 0"/><path d="M12 10V3M4.2 10.2l1.4 1.4M2 18h2M20 18h2M18.4 11.6l1.4-1.4M22 22H2M9 6l3-3 3 3"/>',
  stars: '<path d="M18 15.5A7 7 0 1 1 8.5 6a5.5 5.5 0 0 0 9.5 9.5z"/><path d="M19 3v4M17 5h4"/>',
  house: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  pill: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="M8.6 8.6l6.8 6.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16l4-5 3 3 5-6"/>',
  book: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h12"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  drop: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  bath: '<path d="M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><path d="M6 12V6a2 2 0 0 1 4 0"/><path d="M7 19l-1 2M17 19l1 2"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'
};
export const icon = (name, extra = '') => `<svg class="svg" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${P[name] || ''}</svg>`;

export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}
