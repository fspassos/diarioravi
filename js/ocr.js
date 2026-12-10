// Leitura dos prints da creche, feita inteiramente no celular.
// Usa o Tesseract (arquivos em vendor/tesseract); nada é enviado para fora.

import { cap, norm, QUANTO } from './util.js';

let workerPromise = null;
let progressCb = null;

function base() { return new URL('../vendor/tesseract/', import.meta.url).href; }

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Não consegui carregar o leitor de prints.'));
    document.head.appendChild(s);
  });
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const b = base();
      await loadScript(b + 'tesseract.min.js');
      return window.Tesseract.createWorker('por', 1, {
        workerPath: b + 'worker.min.js',
        corePath: b + 'core',
        langPath: b + 'lang',
        workerBlobURL: false,
        logger: (m) => { if (progressCb && m.status === 'recognizing text') progressCb(m.progress); }
      });
    })();
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

export async function lerImagem(file, onProgress) {
  progressCb = onProgress;
  const worker = await getWorker();
  const { data } = await worker.recognize(file);
  progressCb = null;
  return data.text || '';
}

// ── interpretação do texto ──

const linhas = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);

export function tipoDoPrint(texto) {
  const t = norm(texto);
  if (/refeicao|evacua|fralda/.test(t)) return 'diario';
  if (/lanche da tarde|jantar|cardapio|almoco/.test(t)) return 'cardapio';
  return null;
}

export function quantoDe(linha) {
  const t = norm(linha);
  if (/repet/.test(t)) return 'Repetiu';
  if (/tudo|bem/.test(t)) return 'Comeu tudo';
  if (/metade|meio|pouco|parte/.test(t)) return 'Comeu metade';
  if (/recus|nao (comeu|aceit|quis)/.test(t)) return 'Recusou';
  return null;
}

export function aparenciaDe(linha) {
  const t = norm(linha);
  if (/nao evacu/.test(t)) return { evacuou: false, aparencia: null };
  if (/past/.test(t)) return { evacuou: true, aparencia: 'Pastosa' };
  if (/liquid|diarr/.test(t)) return { evacuou: true, aparencia: 'Líquida' };
  if (/endurec|dura|ressec/.test(t)) return { evacuou: true, aparencia: 'Endurecida' };
  if (/evacu|normal|formad/.test(t)) return { evacuou: true, aparencia: 'Normal' };
  return null;
}

// Diário: "Lanche da manhã: / Comeu tudo", "Almoço: / Repetiu", "Evacuação / ...", "1 Banho"
export function lerDiario(texto) {
  const L = linhas(texto);
  const out = { lancheManha: null, almoco: null, evacuacao: null, banhos: null };
  const depois = (re) => {
    const i = L.findIndex((l) => re.test(norm(l)));
    if (i < 0) return null;
    // o valor pode vir na mesma linha (depois dos dois pontos) ou na seguinte
    const mesma = L[i].split(':').slice(1).join(':').trim();
    if (mesma) return mesma;
    for (let j = i + 1; j < Math.min(L.length, i + 3); j++) if (!/refeicao/.test(norm(L[j]))) return L[j];
    return null;
  };
  const lm = depois(/^lanche da manha/); if (lm) out.lancheManha = quantoDe(lm);
  const al = depois(/^almoco/); if (al) out.almoco = quantoDe(al);
  const ev = depois(/^evacuacao/); if (ev) out.evacuacao = aparenciaDe(ev);
  const b = norm(texto).match(/(\d+)\s*banhos?/);
  if (b) out.banhos = Number(b[1]);
  else if (/nao tomou banho|sem banho/.test(norm(texto))) out.banhos = 0;
  return out;
}

const TITULOS = { 'lanche da manha': 'lancheManha', almoco: 'almoco', 'lanche da tarde': 'lancheTarde', jantar: 'jantar', janta: 'jantar' };

export function separarComidas(linha) {
  return linha
    .replace(/^\s*(frutas?|sucos?|bebidas?|sobremesas?|acompanhamentos?|prato principal|salada)\s*:\s*/i, '')
    .split(/,|\+|\/|;|\s+e\s+/i)
    .map((s) => s.replace(/[.·•*]+$/g, '').replace(/^[-–•*\s]+/, '').trim())
    .filter((s) => s.length >= 3 && /[a-zà-ú]/i.test(s))
    .map(cap);
}

// Cardápio: blocos com título e as comidas logo abaixo
export function lerCardapio(texto) {
  const L = linhas(texto);
  const out = { lancheManha: [], almoco: [] };
  let atual = null;
  for (const l of L) {
    const chave = TITULOS[norm(l).replace(/:$/, '').trim()];
    if (chave) { atual = chave; continue; }
    if (atual === 'lancheManha' || atual === 'almoco') out[atual].push(...separarComidas(l));
  }
  return out;
}

export { QUANTO };
