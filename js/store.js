// Onde os dados ficam guardados.
// Sem Firebase configurado: só neste aparelho (localStorage).
// Com Firebase: na nuvem da família, com cópia offline no celular.

const LS_KEY = 'diarioRavi.v1';
const FAMILIA = 'ravi';

const clean = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const nest = (path, value) => path.split('.').reduceRight((acc, k) => ({ [k]: acc }), value);

function deepSet(obj, keys, value) {
  let o = obj;
  keys.slice(0, -1).forEach((k) => { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; });
  o[keys[keys.length - 1]] = value;
}
function deepDel(obj, keys) {
  let o = obj;
  for (const k of keys.slice(0, -1)) { if (!o[k]) return; o = o[k]; }
  delete o[keys[keys.length - 1]];
}

class Store {
  constructor() {
    this.dias = {};
    this.remedios = {};
    this.mode = 'local';
    this.user = null;
    this.ready = false;
    this.fromCache = false;
    this.pending = false;
    this.error = null;
    this.listeners = new Set();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { this.listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

  get configured() { return !!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey); }

  async init() {
    if (!this.configured) {
      this.mode = 'local';
      this.loadLocal();
      this.ready = true;
      return;
    }
    this.mode = 'nuvem';
    const fb = await import('./firebase-bundle.js');
    this.fb = fb;
    const app = fb.initializeApp(window.FIREBASE_CONFIG);
    this.auth = fb.getAuth(app);
    this.db = fb.initializeFirestore(app, {
      localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() })
    });
    await new Promise((resolve) => {
      fb.onAuthStateChanged(this.auth, (user) => {
        this.user = user;
        if (user) this.subscribe(); else this.unsubscribe();
        const primeira = !this.ready;
        this.ready = true;
        this.emit();
        if (primeira) resolve(); else if (this.onAuth) this.onAuth();
      });
    });
  }

  // ── modo local ──
  loadLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      this.dias = raw.dias || {};
      this.remedios = raw.remedios || {};
    } catch (e) { this.dias = {}; this.remedios = {}; }
  }
  saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ dias: this.dias, remedios: this.remedios })); }
    catch (e) { console.error(e); }
  }
  hasLocalData() {
    try { const raw = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); return Object.keys(raw.dias || {}).length + Object.keys(raw.remedios || {}).length > 0; }
    catch (e) { return false; }
  }

  // ── modo nuvem ──
  ref(col, id) { return this.fb.doc(this.db, 'familias', FAMILIA, col, id); }
  subscribe() {
    this.unsubscribe();
    const { collection, onSnapshot } = this.fb;
    const opts = { includeMetadataChanges: true };
    const onErr = (err) => { this.error = err.code || String(err); this.emit(); };
    this.unsubs = [
      onSnapshot(collection(this.db, 'familias', FAMILIA, 'dias'), opts, (snap) => {
        const d = {}; snap.forEach((doc) => { d[doc.id] = doc.data(); });
        this.dias = d; this.fromCache = snap.metadata.fromCache; this.pending = snap.metadata.hasPendingWrites; this.error = null;
        this.emit();
      }, onErr),
      onSnapshot(collection(this.db, 'familias', FAMILIA, 'remedios'), opts, (snap) => {
        const r = {}; snap.forEach((doc) => { r[doc.id] = doc.data(); });
        this.remedios = r; this.emit();
      }, onErr)
    ];
  }
  unsubscribe() { (this.unsubs || []).forEach((u) => u()); this.unsubs = []; }

  async login(email, senha) { return this.fb.signInWithEmailAndPassword(this.auth, email.trim(), senha); }
  async logout() { this.unsubscribe(); this.dias = {}; this.remedios = {}; return this.fb.signOut(this.auth); }
  async resetSenha(email) { return this.fb.sendPasswordResetEmail(this.auth, email.trim()); }

  writeFail(err) {
    console.error(err);
    this.error = err.code || String(err);
    this.emit();
  }

  // ── gravação ──
  // path: 'ev.cafe', 'aldeia', 'extras.<id>', 'doses.<chave>'
  setDay(id, path, value) {
    value = clean(value);
    deepSet(this.dias, [id, ...path.split('.')], value);
    if (this.mode === 'local') { this.saveLocal(); this.emit(); return; }
    this.emit();
    this.fb.setDoc(this.ref('dias', id), nest(path, value), { mergeFields: [path] }).catch((e) => this.writeFail(e));
  }
  delDay(id, path) {
    deepDel(this.dias, [id, ...path.split('.')]);
    if (this.mode === 'local') { this.saveLocal(); this.emit(); return; }
    this.emit();
    this.fb.setDoc(this.ref('dias', id), nest(path, this.fb.deleteField()), { merge: true }).catch((e) => this.writeFail(e));
  }
  setRemedio(id, value) {
    value = clean(value);
    this.remedios[id] = value;
    if (this.mode === 'local') { this.saveLocal(); this.emit(); return; }
    this.emit();
    this.fb.setDoc(this.ref('remedios', id), value).catch((e) => this.writeFail(e));
  }

  // leva o que foi anotado no modo local para a nuvem da família
  async enviarLocalParaNuvem() {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    const itens = [
      ...Object.entries(raw.dias || {}).map(([id, v]) => ['dias', id, v]),
      ...Object.entries(raw.remedios || {}).map(([id, v]) => ['remedios', id, v])
    ];
    for (let i = 0; i < itens.length; i += 400) {
      const batch = this.fb.writeBatch(this.db);
      itens.slice(i, i + 400).forEach(([col, id, v]) => batch.set(this.ref(col, id), clean(v), { merge: true }));
      await batch.commit();
    }
    localStorage.setItem(LS_KEY + '.enviado', new Date().toISOString());
    return itens.length;
  }
  localJaEnviado() { return !!localStorage.getItem(LS_KEY + '.enviado'); }

  exportJSON() {
    return JSON.stringify({ app: 'Diário do Ravi', exportado: new Date().toISOString(), dias: this.dias, remedios: this.remedios }, null, 2);
  }
}

export const store = new Store();
