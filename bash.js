// The second half of the lab: a small bash (if, for, while, $1, $( )) and the vi editor.
(function (G) {
const { Shell, KIT } = G, { CMD, lines } = KIT;
const M = c => String.fromCharCode(0xE000 + c.charCodeAt(0)), mark = s => s.replace(/[*?[\]{},~]/g, M), un = s => s.replace(/[\uE000-\uE0FF]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xE000));
const close = (s, i) => { // s[i] is "(": index of the matching ")"
  let d = 0; for (; i < s.length; i++) { const c = s[i]; if (c === '\\') { i++; continue; } if (c === "'") { i = s.indexOf("'", i + 1); if (i < 0) return -1; continue; } if (c === '"') { i = quote(s, i + 1); if (i < 0) return -1; continue; } if (c === '(') d++; if (c === ')' && !--d) return i; } return -1;
};
const quote = (s, i) => { for (; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === '$' && s[i + 1] === '(') { i = close(s, i + 1); if (i < 0) return -1; } else if (s[i] === '"') return i; } return -1; };
const KW = t => t && t.w && t.w.length === 1 && !t.w[0].q ? t.w[0].s : null;

class Bash extends Shell {
  constructor(h) { super(h); this.vars = {}; this.args = ['bash']; this.steps = 0; }
  lex(s) {
    const T = []; let w = null, i = 0; const push = () => { if (w) T.push({ w }); w = null; };
    const add = t => { w = w || []; const l = w[w.length - 1]; if (l && !l.q) l.s += t; else w.push({ s: t, q: '' }); };
    while (i < s.length) {
      const c = s[i];
      if (c === '\n') { push(); T.push({ op: ';', nl: 1 }); i++; continue; }
      if (/\s/.test(c)) { push(); i++; continue; }
      if (c === '#' && !w) { while (i < s.length && s[i] !== '\n') i++; continue; }
      const op = !((c === '2' || c === '&') && w) && /^(2>>|2>&1|>&2|1>&2|2>|&>|&&|\|\||>>|>|<|\||;|&)/.exec(s.slice(i));
      if (op) { push(); T.push({ op: op[0] === '1>&2' ? '>&2' : op[0] }); i += op[0].length; continue; }
      if (c === "'") { const e = s.indexOf("'", i + 1); if (e < 0) throw "unexpected EOF while looking for matching `''"; (w = w || []).push({ s: s.slice(i + 1, e), q: c }); i = e + 1; continue; }
      if (c === '"') { const e = quote(s, i + 1); if (e < 0) throw "unexpected EOF while looking for matching `\"'"; (w = w || []).push({ s: s.slice(i + 1, e), q: c }); i = e + 1; continue; }
      if (c === '`') { const e = s.indexOf('`', i + 1); if (e < 0) throw "unexpected EOF while looking for matching ``'"; add('$(' + s.slice(i + 1, e) + ')'); i = e + 1; continue; }
      if (c === '$' && s[i + 1] === '(') { const e = close(s, i + 1); if (e < 0) throw "unexpected EOF while looking for matching `)'"; add(s.slice(i, e + 1)); i = e + 1; continue; }
      if (c === '\\') { if (s[i + 1] === '\n') i += 2; else if (i + 1 < s.length) { (w = w || []).push({ s: s[i + 1], q: "'" }); i += 2; } else i++; continue; }
      add(c); i++;
    }
    push(); return T;
  }
  parse(T) {
    let i = 0; const end = () => { throw 'syntax error: unexpected end of file'; }, bad = t => { throw `syntax error near unexpected token \`${t.op ? t.nl ? 'newline' : t.op : KW(t)}'`; };
    const skip = () => { while (T[i] && T[i].op === ';') i++; };
    const redir = () => { const R = []; while (T[i] && T[i].op && !/^(;|&|&&|\|\||\|)$/.test(T[i].op)) { R.push(T[i]); if (!/&/.test(T[i++].op) || T[i - 1].op === '&>') { if (!T[i]) end(); R.push(T[i++]); } } return R; };
    const want = k => { if (i >= T.length) end(); if (KW(T[i]) !== k) bad(T[i]); i++; };
    const body = stop => { const L = list(stop); if (!L.length) i < T.length ? bad(T[i]) : end(); return L; };
    const cmd = () => {
      const k = KW(T[i]);
      if (k === 'if') { i++; const C = []; let els = null; C.push([body(['then']), (want('then'), body(['elif', 'else', 'fi']))]); while (KW(T[i]) === 'elif') { i++; C.push([body(['then']), (want('then'), body(['elif', 'else', 'fi']))]); } if (KW(T[i]) === 'else') { i++; els = body(['fi']); } want('fi'); return { k: 'if', C, els, r: redir() }; }
      if (k === 'while' || k === 'until') { i++; const c = body(['do']); want('do'); const b = body(['done']); want('done'); return { k, c, b, r: redir() }; }
      if (k === 'for') { i++; const v = KW(T[i]); if (!v || !/^\w+$/.test(v)) i < T.length ? bad(T[i]) : end(); i++; let L = null; if (KW(T[i]) === 'in') { i++; L = []; while (T[i] && T[i].w) L.push(T[i++].w); } skip(); want('do'); const b = body(['done']); want('done'); return { k, v, L, b, r: redir() }; }
      if (k === '{') { i++; const b = body(['}']); want('}'); return { k, b, r: redir() }; }
      if (['then', 'fi', 'do', 'done', 'else', 'elif', '}'].includes(k)) bad(T[i]);
      const t = []; while (T[i] && !/^(;|&|&&|\|\||\|)$/.test(T[i].op || '')) t.push(T[i++]); if (!t.length) i < T.length ? bad(T[i]) : end(); return { k: '', t };
    };
    const pipe = () => { let not = false; if (KW(T[i]) === '!') { not = true; i++; } const S = [cmd()]; while (T[i] && T[i].op === '|') { i++; skip(); S.push(cmd()); } return { S, not }; };
    const list = stop => {
      const L = []; let con = ';'; skip();
      while (i < T.length && !(stop && stop.includes(KW(T[i])))) {
        const p = pipe(); p.con = con; L.push(p); const t = T[i]; if (!t) break; if (!/^(;|&|&&|\|\|)$/.test(t.op || '')) bad(t);
        i++; if (t.op === '&') { p.bg = 1; con = ';'; } else con = t.op; if (con === ';') skip(); else { while (T[i] && T[i].nl) i++; if (!T[i]) end(); }
      }
      return L;
    };
    const L = list(null); if (i < T.length) bad(T[i]); return L;
  }
  // ---- words
  val(n) { const E = { HOME: this.home, USER: this.user, LOGNAME: this.user, PWD: this.cwd, HOSTNAME: this.host, SHELL: '/bin/bash', PATH: '/usr/local/bin:/usr/bin:/usr/sbin', UID: this.user === 'root' ? '0' : '1000' }; return n === '?' ? '' + this.code : n === '#' ? '' + (this.args.length - 1) : n === '@' || n === '*' ? this.args.slice(1).join(' ') : n === '$' ? '4242' : /^\d+$/.test(n) ? this.args[n] ?? '' : Object.hasOwn(this.vars, n) ? this.vars[n] : E[n] ?? ''; }
  cap(c) { const r = this.mk(c), v = { ...this.vars }, d = this.cwd; try { this.list(this.parse(this.lex(c)), null, true, r); } catch (e) { if (e && e.exit !== undefined) this.code = e.exit; else if (typeof e === 'string') r.out.push({ s: 'bash: ' + e, e: 1 }); else throw e; } this.vars = v; this.cwd = d; r.out.filter(o => o.e).forEach(o => (this.top || r).out.push(o)); this.capd = 1; return r.out.filter(o => !o.e).map(o => o.s).join('\n').replace(/\n+$/, ''); }
  seg(s) {
    const O = []; let i = 0, l = ''; const v = x => { if (l) O.push({ l }); l = ''; O.push({ v: String(x) }); };
    while (i < s.length) {
      if (s[i] === '\\' && /[$"\\`]/.test(s[i + 1] || '')) { l += M(s[i + 1]); i += 2; continue; }
      if (s[i] !== '$') { l += s[i++]; continue; }
      if (s.startsWith('$((', i)) { const e = s.indexOf('))', i); if (e > 0) { const x = s.slice(i + 3, e).replace(/\$?\{?([A-Za-z_]\w*|#)\}?/g, (_, n) => this.val(n) || 0).replace(/\$(\d)/g, (_, n) => this.val(n) || 0); v(/^[\d\s+\-*/%()<>=!&|]+$/.test(x) ? Math.trunc(Number(Function('return (' + x + ')')())) : 0); i = e + 2; continue; } }
      if (s[i + 1] === '(') { const e = close(s, i + 1); v(this.cap(s.slice(i + 2, e))); i = e + 1; continue; }
      let m = /^\$\{(\w+|[#?@*])(?:(%%?|##?)([^}]*))?\}/.exec(s.slice(i));
      if (m) { let x = this.val(m[1]); if (m[2]) { const g = Shell.glob(m[3]).source.replace(/^\^|\$$/g, ''); const L = [...Array(x.length + 1).keys()]; if (m[2][0] === '%') { if (m[2].length === 1) L.reverse(); const k = L.find(k => new RegExp('^(?:' + g + ')$').test(x.slice(k))); if (k !== undefined) x = x.slice(0, k); } else { if (m[2].length === 2) L.reverse(); const k = L.find(k => new RegExp('^(?:' + g + ')$').test(x.slice(0, k))); if (k !== undefined) x = x.slice(k); } } v(x); i += m[0].length; continue; }
      m = /^\$([A-Za-z_]\w*|[\d#?@*$])/.exec(s.slice(i)); if (m) { v(this.val(m[1])); i += m[0].length; continue; }
      l += s[i++];
    }
    if (l) O.push({ l }); return O;
  }
  fields(w) {
    const F = [{ s: '', has: 0 }]; const cur = () => F[F.length - 1];
    w.forEach((p, k) => {
      if (p.q === "'") { cur().s += mark(p.s); cur().has = 1; } else if (p.q === '"') {
        if (p.s === '$@' || p.s === '${@}') { this.args.slice(1).forEach((a, j) => { if (j) F.push({ s: '', has: 1 }); cur().s += mark(a); cur().has = 1; }); return; }
        cur().s += this.seg(p.s).map(x => mark(x.l ?? x.v)).join(''); cur().has = 1;
      } else this.seg(k ? p.s : p.s.replace(/^~(?=\/|$)/, this.home).replace(/^~(\w+)/, '/home/$1')).forEach(x => {
        if (x.l !== undefined) { cur().s += x.l; cur().has = 1; return; }
        const L = x.v.split(/\s+/); L.forEach((y, j) => { if (j) F.push({ s: '', has: 0 }); if (y) { cur().s += y; cur().has = 1; } });
      });
    });
    return F.filter(f => f.has).map(f => f.s);
  }
  expand(w) { return this.fields(w).flatMap(s => this.globs(s)); }
  str(w) { return un(this.fields(w).join(' ')); }
  // ---- running
  mk(line) { return { line, out: [], code: 0, clear: false, cmds: [], text: '', args: [] }; }
  done(r) { r.code = this.code; r.text = r.out.filter(o => !o.e).map(o => o.s).join('\n'); return r; }
  // run fn(x) and put what it prints into r
  into(r, fn) { let o = '', e = ''; const c = fn({ in: null, O: s => o += s, E: s => e += s + '\n', tty: true, res: r }); this.code = c || 0; if (e) e.replace(/\n$/, '').split('\n').forEach(s => r.out.push({ s, e: 1 })); if (o) o.replace(/\n$/, '').split('\n').forEach(s => r.out.push({ s })); return this.done(r); }
  ask(x, p, cb, secret) { if (x.in !== null && x.in !== undefined) { const L = lines(x.in); x.in = L.slice(1).join('\n'); return cb.call(this, L[0] ?? '', x); } if (!x.tty) return cb.call(this, '', x); this.pend = { p, cb, secret }; return 0; }
  run(line, inScript) {
    const r = this.mk(line); this.steps = 0;
    if (this.pend && !inScript) { const p = this.pend; this.pend = null; return this.into(r, x => p.cb.call(this, line, x)); }
    if (!inScript && line.trim()) this.hist.push(line);
    const top = this.top; this.top = r;
    try { this.list(this.parse(this.lex(line)), null, true, r); } catch (e) {
      if (typeof e === 'string') { r.out.push({ s: 'bash: ' + e, e: 1 }); this.code = 2; } else if (e && e.exit !== undefined) { this.code = e.exit; if (!inScript && e.exit !== 130) this.leave(r); } else if (!e || !e.loop) throw e;
    }
    this.top = top; return this.done(r);
  }
  leave(r) { r.out.push({ s: '(this is the first shell; there is nothing to go back to)' }); }
  list(L, input, last, r) { for (const p of L) { if (p.con === '&&' && this.code || p.con === '||' && !this.code) continue; if (++this.steps > 3000) { r.out.push({ s: '^C (stopped: this loop does not end)', e: 1 }); throw { exit: 130 }; } this.pipe(p, input, last, r); } }
  pipe(p, input, last, r) {
    if (p.bg && p.S.length === 1 && !p.S[0].k && this.bg) { this.bg(p.S[0].t, r); return; }
    let inp = input; p.S.forEach((s, k) => { const l = k === p.S.length - 1 && last; inp = s.k ? this.comp(s, k ? inp : null, l, r) : this.one(s.t, k ? inp : null, l, r); });
    if (p.not) this.code = this.code ? 0 : 1; return inp;
  }
  comp(s, input, last, r) {
    let out = null, app = false;
    for (let i = 0; i < s.r.length; i++) { const o = s.r[i].op; if (/&/.test(o)) continue; const f = this.str(s.r[++i].w); if (o === '<') { const n = this.get(f); if (!n) { r.out.push({ s: `bash: ${f}: No such file or directory`, e: 1 }); this.code = 1; return ''; } input = n.d || ''; } else if (o === '>' || o === '>>') { out = f; app = o === '>>'; if (f !== '/dev/null') { const m = this.write(f, '', app); if (m) { r.out.push({ s: `bash: ${f}: ${m}`, e: 1 }); this.code = 1; return ''; } } } }
    const q = this.mk(''), old = this.sin; if (input !== null && input !== undefined) this.sin = { s: input }; let ex = null;
    const loop = f => { try { f(); } catch (e) { if (e && e.loop) { if (--e.n > 0) throw e; return e.loop === 'break'; } throw e; } return false; };
    try {
      if (s.k === 'if') { let hit = false; for (const [c, b] of s.C) { this.list(c, null, true, q); if (!this.code) { hit = true; this.list(b, null, true, q); break; } } if (!hit) { this.code = 0; if (s.els) this.list(s.els, null, true, q); } }
      else if (s.k === '{') this.list(s.b, null, true, q);
      else if (s.k === 'for') { const W = s.L ? s.L.flatMap(w => this.expand(w)) : this.args.slice(1); this.code = 0; for (const w of W) { this.vars[s.v] = w; if (loop(() => this.list(s.b, null, true, q))) break; } }
      else { let c = 0; for (;;) { this.list(s.c, null, true, q); if (!this.code !== (s.k === 'while')) break; const b = loop(() => this.list(s.b, null, true, q)); c = this.code; if (b) break; } this.code = c; }
    } catch (e) { ex = e; }
    this.sin = old; r.cmds.push(...q.cmds); r.args.push(...q.args); let t = ''; q.out.forEach(o => { if (o.e) r.out.push(o); else if (out !== null || !last) t += o.s + '\n'; else r.out.push(o); });
    if (out !== null) { if (out !== '/dev/null') this.write(out, t, true); t = ''; } if (ex) throw ex; return t;
  }
  one(T, input, last, r) {
    let i = 0; const as = [];
    while (T[i] && T[i].w && !T[i].w[0].q && /^[A-Za-z_]\w*=/.test(T[i].w[0].s)) { const w = T[i++].w, m = /^(\w+)=([\s\S]*)$/.exec(w[0].s); as.push([m[1], [{ s: m[2], q: '' }, ...w.slice(1)]]); }
    if (as.length && i === T.length) { this.capd = 0; as.forEach(([k, w]) => { const q = this.str(w); this.vars[k] = q; }); if (!this.capd) this.code = 0; return ''; }
    if (!as.length) return super.one(T, input, last, r);
    const v = { ...this.vars }; as.forEach(([k, w]) => { const q = this.str(w); this.vars[k] = q; }); const o = super.one(T.slice(i), input, last, r); this.vars = v; return o;
  }
  exec(argv, x) { if (this.trace) x.E('+ ' + argv.map(a => /^[\w@%+=:,./-]+$/.test(a) ? a : `'${a}'`).join(' ')); return super.exec(argv, x); }
  script(text, argv, x) {
    if ((this.depth || 0) > 5) { x.E('bash: too many nested scripts'); return 1; }
    const s = [this.args, this.vars, this.cwd, this.sin, this.trace], q = this.mk(''); this.depth = (this.depth || 0) + 1; this.args = argv; this.vars = {}; this.sin = x.in !== null && x.in !== undefined ? { s: x.in } : null; this.code = 0; if (x.trace) this.trace = 1;
    try { this.list(this.parse(this.lex(text)), null, true, q); } catch (e) { if (typeof e === 'string') { x.E(`${argv[0]}: ${e}`); this.code = 2; } else if (e && e.exit !== undefined) this.code = e.exit; else if (!e || !e.loop) throw e; }
    [this.args, this.vars, this.cwd, this.sin, this.trace] = s; this.depth--; q.out.forEach(o => o.e ? x.E(o.s) : x.O(o.s + '\n')); return this.code;
  }
}
const num = (a, x, c) => { if (/^\s*[-+]?\d+\s*$/.test(a)) return parseInt(a, 10); x.E(`bash: ${c}: ${a}: integer expression expected`); throw { exit2: 1 }; };
function test(a, x, c) {
  const S = this, un1 = { '-f': n => n && n.t === 'f', '-d': n => n && n.t === 'd', '-e': n => !!n, '-r': n => n && S.can(n, 4), '-w': n => n && S.can(n, 2), '-x': n => n && S.can(n, 1), '-s': n => n && (n.t === 'd' || n.d.length > 0) };
  const bin = { '=': (p, q) => p === q, '==': (p, q) => p === q, '!=': (p, q) => p !== q }, nb = { '-eq': (p, q) => p === q, '-ne': (p, q) => p !== q, '-lt': (p, q) => p < q, '-le': (p, q) => p <= q, '-gt': (p, q) => p > q, '-ge': (p, q) => p >= q };
  const t = a => {
    let i = a.indexOf('-o'); if (i > 0 && a.length > 3) return t(a.slice(0, i)) || t(a.slice(i + 1)); i = a.indexOf('-a'); if (i > 0 && a.length > 3) return t(a.slice(0, i)) && t(a.slice(i + 1));
    if (a[0] === '!' && a.length > 1) return !t(a.slice(1)); if (!a.length) return false; if (a.length === 1) return a[0] !== '';
    if (a.length === 2) { if (a[0] === '-z') return a[1] === ''; if (a[0] === '-n') return a[1] !== ''; if (a[0] === '-L' || a[0] === '-h') { const n = S.get(a[1], false); return !!n && n.t === 'l'; } if (un1[a[0]]) return !!un1[a[0]](S.get(a[1])); x.E(`bash: ${c}: ${a[0]}: unary operator expected`); throw { exit2: 1 }; }
    if (a.length === 3) { if (Object.hasOwn(bin, a[1])) return bin[a[1]](a[0], a[2]); if (Object.hasOwn(nb, a[1])) return nb[a[1]](num(a[0], x, c), num(a[2], x, c)); x.E(`bash: ${c}: ${a[1]}: binary operator expected`); throw { exit2: 1 }; }
    x.E(`bash: ${c}: too many arguments`); throw { exit2: 1 };
  };
  try { return t(a) ? 0 : 1; } catch (e) { if (e.exit2) return 2; throw e; }
}
const pf = (f, a) => { let k = 0; const once = () => f.replace(/\\([ntr\\"'e]|0?33)|%(-?\d*)([sdqb%])/g, (m, e, w, c) => { if (e) return { n: '\n', t: '\t', r: '', '\\': '\\', '"': '"', "'": "'" }[e] ?? ''; if (c === '%') return '%'; const v = String(a[k++] ?? (c === 'd' ? 0 : '')); return w ? w[0] === '-' ? v.padEnd(+w.slice(1)) : v.padStart(+w) : v; }); let o = once(); while (k && k < a.length) o += once(); return o; };
const BCMD = {
  '[': function (a, x) { if (a[a.length - 1] !== ']') { x.E("bash: [: missing `]'"); return 2; } return test.call(this, a.slice(0, -1), x, '['); },
  '[[': function (a, x) { if (a[a.length - 1] !== ']]') { x.E("bash: syntax error in conditional expression"); return 2; } return test.call(this, a.slice(0, -1), x, '[['); },
  test(a, x) { return test.call(this, a, x, 'test'); }, ':'() { }, export(a) { a.forEach(s => { const m = /^(\w+)=(.*)$/s.exec(s); if (m) this.vars[m[1]] = m[2]; }); },
  exit(a) { throw { exit: a.length ? parseInt(a[0], 10) & 255 || 0 : this.code }; }, break(a) { throw { loop: 'break', n: +a[0] || 1 }; }, continue(a) { throw { loop: 'continue', n: +a[0] || 1 }; },
  shift() { if (this.args.length > 1) this.args.splice(1, 1); }, set(a) { this.trace = a[0] === '-x' ? 1 : a[0] === '+x' ? 0 : this.trace; },
  read(a, x) { while (a[0] && a[0][0] === '-') a = a[0] === '-p' ? a.slice(2) : a.slice(1); const src = x.in !== null && x.in !== undefined ? { s: x.in } : this.sin; if (!src || !src.s) return 1; const i = src.s.indexOf('\n'), l = i < 0 ? src.s : src.s.slice(0, i); src.s = i < 0 ? '' : src.s.slice(i + 1); let L = l.trim(); const V = a.length ? a : ['REPLY']; V.forEach((v, k) => { const m = k < V.length - 1 ? /^(\S*)\s*([\s\S]*)$/.exec(L) : [0, L, '']; this.vars[v] = m[1]; L = m[2]; }); return 0; },
  printf(a, x) { if (!a.length) { x.E('printf: usage: printf format [arguments]'); return 2; } x.O(pf(a[0], a.slice(1))); },
  echo(a, x) { let n = false, e = false; while (/^-[neE]+$/.test(a[0] || '')) { if (/n/.test(a[0])) n = true; if (/e/.test(a[0])) e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); x.O(s + (n ? '' : '\n')); },
  seq(a, x) { const [p, q, s] = a.length === 1 ? [1, +a[0], 1] : a.length === 2 ? [+a[0], +a[1], 1] : [+a[0], +a[2], +a[1]]; const L = []; for (let i = p; s > 0 ? i <= q : i >= q; i += s) { L.push(i); if (L.length > 500 || !s) break; } if (L.length) x.O(L.join('\n') + '\n'); },
  bash(a, x) {
    let n = 0, t = 0; while (a[0] && a[0][0] === '-') { const o = a.shift(); if (o === '-c') { return this.script(a[0] || '', ['bash', ...a.slice(1)], x); } if (/n/.test(o)) n = 1; if (/x/.test(o)) t = 1; }
    if (!a.length) { if (x.in) return this.script(x.in, ['bash'], { ...x, in: null }); return 0; } const f = this.get(a[0]); if (!f) { x.E(`bash: ${a[0]}: No such file or directory`); return 127; } if (f.t === 'd') { x.E(`bash: ${a[0]}: Is a directory`); return 126; } if (!this.can(f, 4)) { x.E(`bash: ${a[0]}: Permission denied`); return 126; }
    if (n) { try { this.parse(this.lex(f.d)); return 0; } catch (e) { x.E(`${a[0]}: ${e}`); return 2; } } x.res.ran = a[0]; return this.script(f.d, a, { ...x, trace: t });
  },
  source(a, x) { const f = this.get(a[0] || ''); if (!f) { x.E(`bash: ${a[0]}: No such file or directory`); return 1; } const q = this.mk(''); this.list(this.parse(this.lex(f.d)), null, true, q); q.out.forEach(o => o.e ? x.E(o.s) : x.O(o.s + '\n')); return this.code; },
  tee(a, x) { const p = a[0] === '-a'; if (p) a = a.slice(1); let c = 0; a.forEach(f => { if (f === '/dev/null') return; const m = this.write(f, x.in || '', p); if (m) { x.E(`tee: ${f}: ${m}`); c = 1; } }); x.O(x.in || ''); return c; },
  cut(a, x) { let d = '\t', f = '1'; const F = []; for (let i = 0; i < a.length; i++) { if (/^-d/.test(a[i])) d = a[i].slice(2) || a[++i]; else if (/^-f/.test(a[i])) f = a[i].slice(2) || a[++i]; else F.push(a[i]); } const n = F.length ? this.get(F[0]) : { d: x.in || '' }; if (!n) { x.E(`cut: ${F[0]}: No such file or directory`); return 1; } const K = f.split(',').flatMap(k => { const m = /^(\d+)-(\d*)$/.exec(k); return m ? Array.from({ length: (m[2] || 20) - m[1] + 1 }, (_, i) => +m[1] + i) : [+k]; }); lines(n.d).forEach(l => { const P = l.split(d); x.O((P.length < 2 ? l : K.map(k => P[k - 1]).filter(v => v !== undefined).join(d)) + '\n'); }); },
  awk(a, x) { let fs = null; const F = []; for (let i = 0; i < a.length; i++) { if (/^-F/.test(a[i])) fs = a[i].slice(2) || a[++i]; else F.push(a[i]); } const m = /^\s*(?:\/(.*?)\/)?\s*\{\s*print\s*(.*?)\s*\}\s*$/.exec(F[0] || ''); if (!m) { x.E('awk: this lab knows only: awk \'{print $1}\' and awk -F: \'/word/ {print $1, $3}\''); return 2; } const n = F[1] ? this.get(F[1]) : { d: x.in || '' }; if (!n) { x.E(`awk: cannot open file \`${F[1]}'`); return 2; } lines(n.d).forEach(l => { if (m[1] && !new RegExp(m[1]).test(l)) return; const P = fs ? l.split(fs) : l.trim().split(/\s+/); const V = !m[2] ? [l] : m[2].split(',').map(t => t.trim().split(/\s+(?=[$"])/).map(k => k === '$0' ? l : k === '$NF' ? P[P.length - 1] : /^\$\d+$/.test(k) ? P[k.slice(1) - 1] ?? '' : k.replace(/^"|"$/g, '')).join('')); x.O(V.join(' ') + '\n'); }); },
  tr(a, x) { const X = s => s.replace(/(.)-(.)/g, (_, p, q) => { let o = ''; for (let i = p.charCodeAt(0); i <= q.charCodeAt(0); i++) o += String.fromCharCode(i); return o; }); let s = x.in || ''; if (a[0] === '-d') { const k = X(a[1] || ''); s = [...s].filter(c => !k.includes(c)).join(''); } else { const p = X(a[0] || ''), q = X(a[1] || ''); s = [...s].map(c => { const i = p.indexOf(c); return i < 0 ? c : q[Math.min(i, q.length - 1)]; }).join(''); } x.O(s); },
  sed(a, x) {
    let ip = false, q = false; const S = [], F = []; for (let i = 0; i < a.length; i++) { if (/^-i/.test(a[i]) || a[i] === '--in-place') ip = true; else if (a[i] === '-n') q = true; else if (a[i] === '-E' || a[i] === '-r') S.E = 1; else if (a[i] === '-e') S.push(a[++i]); else F.push(a[i]); } if (!S.length) S.push(F.shift() || ''); let code = 0;
    const re = p => new RegExp(S.E ? p : p.replace(/\\([+?{}()|])|([+?{}()|])/g, (_, e, c) => e ? e : '\\' + c));
    let C; try { C = S.flatMap(s => s.split(/;(?=\s*(?:\d|\/|s|\$))/)).map(s => { const m = /^\s*(?:(\d+|\$)(?:,(\d+|\$))?|\/((?:\\.|[^/])*)\/)?\s*(s|d|p|a|i|c)(.*)$/s.exec(s); if (!m) throw 0; const o = { a: m[1], b: m[2], re: m[3] !== undefined && re(m[3]), c: m[4] }; if (o.c === 's') { const d = m[5][0], P = m[5].slice(1).split(new RegExp(`(?<!\\\\)\\${d}`)); if (P.length < 3) throw 0; o.f = re(P[0].replaceAll('\\' + d, d)); if (/g/.test(P[2])) o.f = new RegExp(o.f.source, 'g'); o.t = P[1].replaceAll('\\' + d, d).replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/(?<!\\)&/g, '$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n'); o.p = /p/.test(P[2]); } else o.t = m[5].replace(/^\\?\s*/, ''); return o; }); } catch { x.E(`sed: -e expression #1, char ${S[0].length}: unknown command or unterminated \`s' command`); return 1; }
    const go = d => { const L = lines(d), O = []; L.forEach((l, i) => { let del = false; const af = [], bf = []; for (const c of C) { const n = i + 1, A = v => v === '$' ? L.length : +v; if (c.re ? !c.re.test(l) : c.a ? c.b ? n < A(c.a) || n > A(c.b) : n !== A(c.a) : false) continue; if (c.c === 'd') { del = true; break; } if (c.c === 'p') bf.push(l); else if (c.c === 'a') af.push(c.t); else if (c.c === 'i') bf.push(c.t); else if (c.c === 'c') l = c.t; else { const k = l.replace(c.f, c.t); if (c.p && k !== l) bf.push(k); l = k; } } O.push(...bf); if (!del && !q) O.push(l); O.push(...af); }); return O.length ? O.join('\n') + '\n' : ''; };
    if (!F.length) { x.O(go(x.in || '')); return 0; } for (const f of F) { const n = this.get(f); if (!n) { x.E(`sed: can't read ${f}: No such file or directory`); code = 2; continue; } if (!this.can(n, 4)) { x.E(`sed: can't read ${f}: Permission denied`); code = 2; continue; } if (ip) { const m = this.write(f, go(n.d)); if (m) { x.E(`sed: couldn't open temporary file ${f}: ${m}`); code = 4; } } else x.O(go(n.d)); } return code;
  },
};
BCMD['.'] = BCMD.source; BCMD.sh = BCMD.bash; BCMD.logout = BCMD.exit;

// ---- vi. Pure state, fed one key at a time, so it can be tested without a browser.
class Vi {
  constructor(name, text, io) { this.name = name; this.L = lines(text ?? ''); if (!this.L.length) this.L = ['']; this.y = 0; this.x = 0; this.mode = 'n'; this.cmd = ''; this.pre = ''; this.msg = text === null ? `"${name}" [New]` : `"${name}" ${text ? this.L.length : 0}L, ${text.length}B`; this.undo = []; this.redo = []; this.reg = []; this.saved = this.txt(); this.io = io; this.find = ''; this.quit = false; this.wrote = false; this.ro = io.ro; if (this.ro) this.msg = `"${name}" [readonly]`; }
  txt() { return this.L.length === 1 && !this.L[0] ? '' : this.L.join('\n') + '\n'; }
  snap() { this.undo.push([this.L.slice(), this.y, this.x]); if (this.undo.length > 200) this.undo.shift(); this.redo = []; }
  fix() { this.y = Math.max(0, Math.min(this.L.length - 1, this.y)); this.x = Math.max(0, Math.min(this.L[this.y].length - (this.mode === 'i' ? 0 : 1), this.x)); if (this.x < 0) this.x = 0; }
  keys(s) { for (const k of s.match(/<\w+>|[\s\S]/g) || []) { this.key({ '<Esc>': 'Escape', '<CR>': 'Enter', '<BS>': 'Backspace', '<Del>': 'Delete', '\n': 'Enter', '<Up>': 'ArrowUp', '<Down>': 'ArrowDown', '<Left>': 'ArrowLeft', '<Right>': 'ArrowRight', '<CtrlR>': 'Ctrl+r' }[k] || k); if (this.quit) break; } return this; }
  search(d) { if (!this.find) return; let re; try { re = new RegExp(this.find); } catch { re = new RegExp(this.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); } const n = this.L.length; for (let k = 0; k <= n; k++) { const y = ((this.y + d * k) % n + n) % n, l = this.L[y]; const H = [...l.matchAll(new RegExp(re.source, 'g'))].map(m => m.index).filter(i => k || (d > 0 ? i > this.x : i < this.x)); if (H.length) { this.y = y; this.x = d > 0 ? H[0] : H[H.length - 1]; return; } } this.msg = `E486: Pattern not found: ${this.find}`; }
  word(d) { const c = ch => /\w/.test(ch) ? 1 : /\s/.test(ch || ' ') ? 0 : 2; let { x, y } = this, l = this.L[y]; if (d > 0) { const k = c(l[x]); while (x < l.length && c(l[x]) === k && k) x++; while (x < l.length && !c(l[x])) x++; if (x >= l.length && y < this.L.length - 1) { y++; x = Math.max(0, this.L[y].search(/\S/)); } } else { if (!x && y) { y--; l = this.L[y]; x = l.length; } x--; while (x > 0 && !c(l[x])) x--; const k = c(l[x]); while (x > 0 && c(l[x - 1]) === k) x--; } this.x = x; this.y = y; }
  key(k) {
    if (this.mode === 'i') return this.ins(k); if (this.mode === ':') return this.ex(k); this.msg = '';
    if (k === 'Escape') { this.pre = ''; return; } const L = this.L, l = L[this.y], A = { ArrowLeft: 'h', ArrowRight: 'l', ArrowUp: 'k', ArrowDown: 'j', Enter: 'j', Backspace: 'h', Delete: 'x', ' ': 'l' }; k = A[k] || k; if (k.length > 1 && k !== 'Ctrl+r') return;
    if (/\d/.test(k) && (k !== '0' || /\d$/.test(this.pre))) { this.pre += k; return; } const m = /^(\d*)([a-zA-Z]?)(\d*)$/.exec(this.pre) || [0, '', '', ''], n = (+m[1] || 1) * (+m[3] || 1), op = m[2]; this.pre = '';
    const edit = f => { this.snap(); f(); this.fix(); }, goI = () => { this.mode = 'i'; };
    if (op === 'r') { if (l) edit(() => { L[this.y] = l.slice(0, this.x) + k + l.slice(this.x + 1); }); return; }
    if (op === 'g') { if (k === 'g') { this.y = +m[1] ? m[1] - 1 : 0; this.x = 0; this.fix(); } return; }
    if (op === 'Z') { if (k === 'Z') this.line('wq'); if (k === 'Q') this.line('q!'); return; }
    if (op) { // d, y, c with a motion
      if (k === op) { const D = L.slice(this.y, this.y + n); if (op === 'y') { this.reg = { l: 1, t: D }; if (n > 2) this.msg = `${D.length} lines yanked`; return; } edit(() => { this.reg = { l: 1, t: D }; if (op === 'c') { L.splice(this.y, D.length, ''); this.x = 0; goI(); } else { L.splice(this.y, D.length); if (!L.length) L.push(''); this.x = 0; } }); return; }
      let a = this.x, b; if (k === '$') b = l.length; else if (k === '0') { b = a; a = 0; } else if (k === 'w' || k === 'e') { b = a; for (let q = 0; q < n; q++) { const w = /^(\w+|[^\w\s]+|\s+)/.exec(l.slice(b)); if (!w) break; b += w[0].length; if (k === 'w' && op !== 'c' || q < n - 1) { const s = /^\s+/.exec(l.slice(b)); if (s) b += s[0].length; } } } else if (k === 'l') b = a + n; else if (k === 'h') { b = a; a = Math.max(0, a - n); } else if (k === 'G' && op === 'd') { edit(() => { this.reg = { l: 1, t: L.splice(this.y) }; if (!L.length) L.push(''); }); return; } else if (k === 'j' && op === 'd') { this.pre = 'd'; return this.key.call(Object.assign(this, { pre: '2d' }), 'd'); } else return;
      this.reg = { l: 0, t: [l.slice(a, b)] }; if (op === 'y') return; edit(() => { L[this.y] = l.slice(0, a) + l.slice(b); this.x = a; if (op === 'c') goI(); }); return;
    }
    if ('dycrgZ'.includes(k)) { this.pre = m[1] + k; return; }
    switch (k) {
      case 'h': this.x -= n; break; case 'l': this.x += n; break; case 'j': this.y += n; break; case 'k': this.y -= n; break;
      case '0': this.x = 0; break; case '^': this.x = Math.max(0, l.search(/\S/)); break; case '$': this.x = l.length; break; case 'G': this.y = m[1] ? m[1] - 1 : L.length - 1; this.x = 0; break; case 'w': case 'e': for (let q = 0; q < n; q++) this.word(1); break; case 'b': for (let q = 0; q < n; q++) this.word(-1); break;
      case 'i': this.snap(); goI(); return; case 'a': this.snap(); goI(); if (l) this.x++; return; case 'I': this.snap(); goI(); this.x = Math.max(0, l.search(/\S/)); return; case 'A': this.snap(); goI(); this.x = l.length; return;
      case 'o': edit(() => { L.splice(this.y + 1, 0, ''); this.y++; this.x = 0; goI(); }); return; case 'O': edit(() => { L.splice(this.y, 0, ''); this.x = 0; goI(); }); return;
      case 'x': if (l) edit(() => { this.reg = { l: 0, t: [l.slice(this.x, this.x + n)] }; L[this.y] = l.slice(0, this.x) + l.slice(this.x + n); }); break; case 'X': if (this.x) edit(() => { L[this.y] = l.slice(0, this.x - 1) + l.slice(this.x); this.x--; }); break;
      case 'D': edit(() => { this.reg = { l: 0, t: [l.slice(this.x)] }; L[this.y] = l.slice(0, this.x); }); break; case 'C': edit(() => { L[this.y] = l.slice(0, this.x); goI(); }); return; case 'J': if (this.y < L.length - 1) edit(() => { L.splice(this.y, 2, l + ' ' + L[this.y + 1].trim()); }); break; case 's': edit(() => { L[this.y] = l.slice(0, this.x) + l.slice(this.x + 1); goI(); }); return;
      case 'Y': this.reg = { l: 1, t: L.slice(this.y, this.y + n) }; break;
      case 'p': case 'P': { const R = this.reg; if (!R.t) break; edit(() => { if (R.l) { const at = this.y + (k === 'p' ? 1 : 0); for (let q = 0; q < n; q++) L.splice(at, 0, ...R.t); this.y = at; this.x = 0; } else { const at = k === 'p' && l ? this.x + 1 : this.x; L[this.y] = l.slice(0, at) + R.t[0].repeat(n) + l.slice(at); this.x = at + R.t[0].length * n - 1; } }); break; }
      case 'u': case 'Ctrl+r': { const F = k === 'u' ? this.undo : this.redo, T = k === 'u' ? this.redo : this.undo, s = F.pop(); if (!s) { this.msg = k === 'u' ? 'Already at oldest change' : 'Already at newest change'; break; } T.push([L.slice(), this.y, this.x]); [this.L, this.y, this.x] = [s[0], s[1], s[2]]; break; }
      case 'n': this.search(1); break; case 'N': this.search(-1); break; case ':': case '/': this.mode = ':'; this.cmd = k; return;
      default: this.msg = '';
    }
    this.fix();
  }
  ins(k) {
    const L = this.L, l = L[this.y];
    if (k === 'Escape') { this.mode = 'n'; this.x--; this.fix(); const s = this.undo[this.undo.length - 1]; if (s && s[0].join('\n') === L.join('\n')) this.undo.pop(); return; }
    if (k === 'Enter') { L.splice(this.y, 1, l.slice(0, this.x), l.slice(this.x)); this.y++; this.x = 0; } else if (k === 'Backspace') { if (this.x) { L[this.y] = l.slice(0, this.x - 1) + l.slice(this.x); this.x--; } else if (this.y) { this.x = L[this.y - 1].length; L.splice(this.y - 1, 2, L[this.y - 1] + l); this.y--; } } else if (k === 'Delete') { L[this.y] = l.slice(0, this.x) + l.slice(this.x + 1); } else if (k === 'ArrowLeft') this.x--; else if (k === 'ArrowRight') this.x++; else if (k === 'ArrowUp') this.y--; else if (k === 'ArrowDown') this.y++; else if (k === 'Tab') { L[this.y] = l.slice(0, this.x) + '\t' + l.slice(this.x); this.x++; } else if (k.length === 1) { L[this.y] = l.slice(0, this.x) + k + l.slice(this.x); this.x++; }
    this.fix();
  }
  ex(k) { if (k === 'Escape') { this.mode = 'n'; return; } if (k === 'Backspace') { this.cmd = this.cmd.slice(0, -1); if (!this.cmd) this.mode = 'n'; return; } if (k !== 'Enter') { if (k.length === 1) this.cmd += k; return; } this.mode = 'n'; this.msg = ''; const c = this.cmd; if (c[0] === '/') { if (c.length > 1) this.find = c.slice(1); this.search(1); this.fix(); } else this.line(c.slice(1).trim()); }
  save(force) { const e = this.ro && !force ? "E45: 'readonly' option is set (add ! to override)" : this.io.save(this.txt()); if (e) { this.msg = e; return false; } this.saved = this.txt(); this.wrote = true; this.msg = `"${this.name}" ${this.L.length}L, ${this.saved.length}B written`; return true; }
  line(c) {
    if (!c) return; let m;
    if (/^\d+$/.test(c)) { this.y = c - 1; this.x = 0; } else if (c === '$') this.y = this.L.length - 1; else if (/^w!?$/.test(c)) this.save(/!/.test(c)); else if (/^(wq|x)!?$/.test(c)) { if (this.save(/!/.test(c))) this.quit = true; } else if (c === 'q') { if (this.txt() !== this.saved) this.msg = 'E37: No write since last change (add ! to override)'; else this.quit = true; } else if (c === 'q!') this.quit = true;
    else if ((m = /^(%|\d+,(?:\d+|\$)|\d+)?s(\W)((?:\\.|(?!\2).)*)\2((?:\\.|(?!\2).)*)(?:\2([gi]*))?$/.exec(c))) { let [a, b] = !m[1] ? [this.y, this.y] : m[1] === '%' ? [0, this.L.length - 1] : m[1].split(',').map(v => v === '$' ? this.L.length - 1 : v - 1); if (b === undefined) b = a; let re; try { re = new RegExp(m[3].replaceAll('\\' + m[2], m[2]).replace(/([+?{}()|])/g, '\\$1'), (m[5] || '').replace(/[^gi]/g, '')); } catch { this.msg = 'E486: Pattern not found'; return; } let n = 0; this.snap(); for (let y = a; y <= b && y < this.L.length; y++) { const t = this.L[y].replace(re, m[4].replaceAll('\\' + m[2], m[2]).replace(/\$/g, '$$$$')); if (t !== this.L[y]) { n++; this.L[y] = t; this.y = y; } } if (!n) { this.undo.pop(); this.msg = `E486: Pattern not found: ${m[3]}`; } else this.msg = `${n} substitution${n > 1 ? 's' : ''} on ${n} line${n > 1 ? 's' : ''}`; }
    else if ((m = /^(\d+)(?:,(\d+))?d$/.exec(c)) || c === 'd') { const a = m ? m[1] - 1 : this.y, b = m && m[2] ? m[2] - 1 : a; this.snap(); this.reg = { l: 1, t: this.L.splice(a, b - a + 1) }; if (!this.L.length) this.L = ['']; } else if (/^set? /.test(c) || c === 'noh') { if (/nu/.test(c)) this.nu = !/nonu/.test(c); } else this.msg = `E492: Not an editor command: ${c}`; this.fix();
  }
}
G.Bash = Bash; G.BCMD = BCMD; G.Vi = Vi;
})(typeof window === 'undefined' ? globalThis : window);
