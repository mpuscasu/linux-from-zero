// A small simulated shell: file tree, users' permissions, pipes, redirects, globs.
(function (G) {
const NOW = Date.now();
let ino = 131072;
const dir = (c = {}, x = {}) => ({ t: 'd', c, m: 0o755, o: 'mo', g: 'mo', ts: NOW, n: 1, i: ino++, ...x });
const file = (d = '', x = {}) => ({ t: 'f', d, m: 0o644, o: 'mo', g: 'mo', ts: NOW, n: 1, i: ino++, ...x });
const R = { o: 'root', g: 'root' };

const MAN = {
  whoami: ['whoami', 'print the user name you are logged in as', {}],
  pwd: ['pwd', 'print the full name of the current folder', {}],
  hostname: ['hostname', 'show the name of this machine', {}],
  date: ['date [+FORMAT]', 'print the date and time', { '+%F': 'only the date, as 2027-01-31' }],
  id: ['id [USER]', 'print user and group numbers', { '-u': 'only the user number', '-un': 'only the user name' }],
  ls: ['ls [OPTION]... [FILE]...', 'list what is in a folder', { '-a': 'show hidden names too (they start with a dot)', '-l': 'long format: permissions, owner, size, date', '-h': 'with -l, sizes such as 1K or 2M', '-d': 'show the folder itself, not its contents', '-i': 'show the inode number', '-r': 'reverse the order', '-R': 'list subfolders too', '-S': 'sort by file size, largest first', '-t': 'sort by time, newest first', '-1': 'one name per line' }],
  cd: ['cd [DIR]', 'change the current folder; with no DIR, go home', { '..': 'the folder above', '~': 'your home folder', '-': 'the folder you were in before' }],
  mkdir: ['mkdir [OPTION]... DIRECTORY...', 'make folders', { '-p': 'make parent folders as needed, no error if they exist', '-v': 'print a message for each folder made', '-m': 'set the permissions, as in chmod' }],
  touch: ['touch FILE...', 'create an empty file, or update its time', {}],
  cp: ['cp [OPTION]... SOURCE... DEST', 'copy files and folders', { '-r': 'copy folders and everything in them', '-a': 'archive: like -r, and keep permissions and times', '-p': 'keep permissions and times', '-v': 'explain what is being done' }],
  mv: ['mv [OPTION]... SOURCE... DEST', 'move or rename files and folders', { '-v': 'explain what is being done', '-n': 'do not overwrite an existing file' }],
  rm: ['rm [OPTION]... FILE...', 'remove files; there is no recycle bin', { '-r': 'remove folders and their contents', '-f': 'ignore files that do not exist, never ask', '-v': 'explain what is being done' }],
  rmdir: ['rmdir DIRECTORY...', 'remove empty folders', {}],
  cat: ['cat [OPTION]... [FILE]...', 'print whole files', { '-n': 'number the lines' }],
  head: ['head [OPTION]... [FILE]...', 'print the first 10 lines', { '-n NUM': 'print the first NUM lines' }],
  tail: ['tail [OPTION]... [FILE]...', 'print the last 10 lines', { '-n NUM': 'print the last NUM lines' }],
  less: ['less FILE', 'read a file page by page', {}],
  wc: ['wc [OPTION]... [FILE]...', 'count lines, words and bytes', { '-l': 'only lines', '-w': 'only words', '-c': 'only bytes' }],
  grep: ['grep [OPTION]... PATTERN [FILE]...', 'print the lines that match a pattern', { '-i': 'ignore upper and lower case', '-v': 'print the lines that do NOT match', '-c': 'print only how many lines match', '-n': 'show line numbers', '-r': 'search folders too', '-l': 'print only the names of matching files', '-E': 'extended patterns', '-w': 'match whole words' }],
  sort: ['sort [OPTION]... [FILE]...', 'sort lines of text', { '-n': 'compare as numbers', '-r': 'reverse the order', '-u': 'drop repeated lines' }],
  uniq: ['uniq [OPTION]... [FILE]', 'drop repeated neighbouring lines', { '-c': 'show how many times each line appeared' }],
  echo: ['echo [OPTION]... [TEXT]...', 'print text', { '-n': 'no new line at the end' }],
  find: ['find [PATH]... [TEST]...', 'search a folder tree', { '-name PATTERN': 'match the name; quote patterns such as "*.log"', '-type f': 'only files', '-type d': 'only folders' }],
  chmod: ['chmod [OPTION]... MODE FILE...', 'change permissions', { 'u+x': 'let the owner (u) run (x) the file', 'g-w': 'take write (w) from the group (g)', '640': 'numbers: owner, group, others; r=4 w=2 x=1', '-R': 'folders and everything in them' }],
  ln: ['ln [OPTION]... TARGET LINK_NAME', 'make links between files', { '-s': 'make a symbolic (soft) link instead of a hard link' }],
  readlink: ['readlink FILE', 'print where a symbolic link points', {}],
  tar: ['tar [OPTION]... [FILE]...', 'pack many files into one archive', { '-c': 'create an archive', '-x': 'extract an archive', '-t': 'list what is inside', '-f NAME': 'the archive file; put it last in the group: -czf NAME', '-z': 'compress with gzip (.tar.gz)', '-j': 'compress with bzip2 (.tar.bz2)', '-v': 'print the names as you go', '-C DIR': 'go to DIR first' }],
  man: ['man COMMAND', 'read the manual page of a command', {}],
  history: ['history', 'list the commands you have typed', {}],
  clear: ['clear', 'clear the screen', {}],
  file: ['file FILE...', 'say what kind of file it is', {}],
};
const REAL = ['vi', 'vim', 'nano', 'ssh', 'scp', 'su', 'sudo', 'dnf', 'flatpak', 'systemctl', 'journalctl', 'mount', 'reboot', 'fdisk', 'parted', 'nmcli', 'firewall-cmd', 'setenforce', 'useradd', 'passwd'];

class Shell {
  constructor(home) {
    this.user = 'mo'; this.host = 'rhel10'; this.home = '/home/mo'; this.hist = []; this.code = 0; this.old = null; this.um = 0o22; this.T = CMD;
    this.cwd = this.home;
    this.root = dir({
      home: dir({ mo: dir(home || {}, { m: 0o700 }) }, R),
      etc: dir({
        hostname: file('rhel10\n', R),
        'redhat-release': file('Red Hat Enterprise Linux release 10 (simulated)\n', R),
        passwd: file('root:x:0:0:root:/root:/bin/bash\nmo:x:1000:1000:Mo:/home/mo:/bin/bash\n', R),
        shadow: file('', { ...R, m: 0 }), hosts: file('127.0.0.1 localhost\n10.0.0.11 web01\n10.0.0.12 db01\n', R),
        ssh: dir({ sshd_config: file('Port 22\n', { ...R, m: 0o600 }) }, R),
      }, R),
      var: dir({ log: dir({ messages: file('', { ...R, m: 0o600 }) }, R) }, R),
      tmp: dir({}, { ...R, m: 0o1777 }), root: dir({}, { ...R, m: 0o550 }), usr: dir({ bin: dir({}, R) }, R), opt: dir({}, R),
    }, R);
  }
  abs(p) {
    const a = (p[0] === '/' ? p : this.cwd + '/' + p).split('/'), o = [];
    for (const s of a) { if (!s || s === '.') continue; if (s === '..') o.pop(); else o.push(s); }
    return '/' + o.join('/');
  }
  get(p, follow = true, depth = 0) {
    const parts = this.abs(p).split('/').filter(Boolean); let n = this.root, at = '';
    for (let k = 0; k < parts.length; k++) {
      if (!n || n.t !== 'd') return null;
      n = Object.hasOwn(n.c, parts[k]) ? n.c[parts[k]] : null;
      if (n && n.t === 'l' && (follow || k < parts.length - 1)) {
        if (depth > 8) return null;
        n = this.get(n.to[0] === '/' ? n.to : (at || '') + '/' + n.to, true, depth + 1);
      }
      at += '/' + parts[k];
    }
    return n;
  }
  split(p) { const a = this.abs(p), i = a.lastIndexOf('/'); return [a.slice(0, i) || '/', a.slice(i + 1)]; }
  can(n, bit) { const s = n.o === this.user ? 6 : n.g === this.user ? 3 : 0; return !!((n.m >> s) & bit); }
  write(p, d, append) {
    const n = this.get(p);
    if (n) {
      if (n.t === 'd') return 'Is a directory';
      if (!this.can(n, 2)) return 'Permission denied';
      n.d = append ? n.d + d : d; delete n.arc; n.ts = Date.now(); return '';
    }
    const [pp, name] = this.split(p), par = this.get(pp);
    if (!par || /\/$/.test(p)) return 'No such file or directory';
    if (par.t !== 'd') return 'Not a directory';
    if (!this.can(par, 2)) return 'Permission denied';
    par.c[name] = file(d, { ts: Date.now(), ...this.own(par), m: 0o666 & ~this.um }); return '';
  }
  own() { return { o: this.user, g: this.user }; }
  label() { }
  busy() { return false; }
  sticky(par, n) { return !(par.m & 0o1000) || this.user === 'root' || n.o === this.user || par.o === this.user; }
  clone(n, keep, par) {
    if (n.t === 'l') return { ...n, i: ino++ };
    const x = { ...n, i: ino++, n: 1, ...(keep && this.user === 'root' ? {} : this.own(par)), ts: keep ? n.ts : Date.now() };
    if (n.t === 'd') { x.c = {}; for (const k in n.c) x.c[k] = this.clone(n.c[k], keep, x); }
    return x;
  }
  prompt() {
    const w = this.cwd === this.home ? '~' : this.cwd === '/' ? '/' : this.cwd.split('/').pop();
    return `[${this.user}@${this.host} ${w}]$ `;
  }
  // ---- parsing
  lex(s) {
    const T = []; let w = null, i = 0;
    const push = () => { if (w) { T.push({ w }); w = null; } };
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { push(); i++; continue; }
      if (c === '#' && !w) break;
      const op = !((c === '2' || c === '&') && w) && /^(2>>|2>&1|2>|&>|&&|\|\||>>|>|<|\||;|&)/.exec(s.slice(i));
      if (op) { push(); T.push({ op: op[0] }); i += op[0].length; continue; }
      w = w || [];
      if (c === "'" || c === '"') {
        const e = s.indexOf(c, i + 1); if (e < 0) throw `unexpected EOF while looking for matching \`${c}'`;
        w.push({ s: s.slice(i + 1, e), q: c }); i = e + 1;
      } else if (c === '\\' && i + 1 < s.length) { w.push({ s: s[i + 1], q: "'" }); i += 2; }
      else { const l = w[w.length - 1]; if (l && !l.q) l.s += c; else w.push({ s: c, q: '' }); i++; }
    }
    push(); return T;
  }
  expand(w) {
    const V = s => s.replace(/\$(\?|\w+|\{\w+\})/g, (_, n) => { n = n.replace(/[{}]/g, ''); return n === '?' ? this.code : ({ HOME: this.home, USER: this.user, PWD: this.cwd, HOSTNAME: this.host, SHELL: '/bin/bash' })[n] ?? ''; });
    // private marks keep quoted specials literal
    const esc = s => s.replace(/[*?[\]{},~]/g, c => String.fromCharCode(0xE000 + c.charCodeAt(0)));
    let s = w.map((p, i) => p.q === "'" ? esc(p.s) : p.q === '"' ? esc(V(p.s)) : V(i === 0 ? p.s.replace(/^~(?=\/|$)/, this.home) : p.s)).join('');
    return this.globs(s);
  }
  globs(s) {
    const un = s => s.replace(/[\uE000-\uE0FF]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xE000));
    const br = t => {
      const m = /^(.*?)\{([^{}]*)\}(.*)$/s.exec(t); if (!m) return [t];
      let L; const r = /^(-?\d+)\.\.(-?\d+)$/.exec(m[2]);
      if (r) { L = []; const a = +r[1], b = +r[2], d = a <= b ? 1 : -1; for (let k = a; d > 0 ? k <= b : k >= b; k += d) L.push(k); if (L.length > 500) L.length = 500; }
      else if (m[2].includes(',')) L = m[2].split(','); else return [t];
      return L.flatMap(x => br(m[1] + x + m[3]));
    };
    return br(s).flatMap(t => {
      if (!/[*?]|\[.+\]/.test(t)) return [un(t)];
      const parts = t.split('/'); let acc = [t[0] === '/' ? '/' : ''];
      for (const p of parts) {
        if (!p) continue;
        acc = acc.flatMap(b => {
          if (!/[*?[]/.test(p)) return this.get(b + un(p), false) ? [b + un(p) + '/'] : [];
          const n = this.get(b || '.'); if (!n || n.t !== 'd') return [];
          const re = Shell.glob(p);
          return Object.keys(n.c).filter(k => re.test(k) && (k[0] !== '.' || p[0] === '.')).sort((x, y) => x.localeCompare(y)).map(k => b + k + '/');
        });
      }
      return acc.length ? acc.map(x => x.slice(0, -1)) : [un(t)];
    });
  }
  static glob(p) { return new RegExp('^' + p.replace(/[\uE000-\uE0FF]/g, c => '\\' + String.fromCharCode(c.charCodeAt(0) - 0xE000)).replace(/[.+^$()|]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\[!/g, '[^') + '$'); }
  // returns {out:[{s,e}], code, clear, cmds, text}
  run(line, inScript) {
    const res = { line, out: [], code: 0, clear: false, cmds: [], text: '', args: [] };
    if (!inScript && line.trim()) this.hist.push(line);
    let T; try { T = this.lex(line); } catch (m) { res.out.push({ s: 'bash: ' + m, e: 1 }); res.code = this.code = 2; return res; }
    const list = []; let cur = { sep: ';', pipe: [[]] };
    for (const t of T) {
      if (t.op === '&&' || t.op === '||' || t.op === ';' || t.op === '&') { list.push(cur); cur = { sep: t.op, pipe: [[]] }; }
      else if (t.op === '|') cur.pipe.push([]); else cur.pipe[cur.pipe.length - 1].push(t);
    }
    list.push(cur);
    const bad = list.findIndex((l, i) => l.pipe.some(p => !p.length) && !(l.pipe.length === 1 && i === list.length - 1 && !/&&|\|\|/.test(l.sep)));
    if (bad >= 0) { res.out.push({ s: 'bash: syntax error near unexpected token', e: 1 }); res.code = this.code = 2; return res; }
    for (const l of list) {
      if (!l.pipe[0].length) continue;
      if (l.sep === '&&' && this.code) continue; if (l.sep === '||' && !this.code) continue;
      let input = null;
      for (let i = 0; i < l.pipe.length; i++) input = this.one(l.pipe[i], input, i === l.pipe.length - 1, res);
    }
    res.code = this.code; res.text = res.out.filter(o => !o.e).map(o => o.s).join('\n'); return res;
  }
  one(toks, input, last, res) {
    const argv = [], red = {}; let both = false, toErr = false;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.w) { argv.push(...this.expand(t.w)); continue; }
      if (t.op === '2>&1') { both = true; continue; } if (t.op === '>&2') { toErr = true; continue; }
      const nx = toks[++i]; if (!nx || !nx.w) { res.out.push({ s: "bash: syntax error near unexpected token `newline'", e: 1 }); this.code = 2; return ''; }
      red[t.op] = this.expand(nx.w)[0];
    }
    let out = '', err = '';
    const E = s => { err += s + '\n'; }, O = s => { out += s; };
    const fail = (p, m) => { res.out.push({ s: `bash: ${p}: ${m}`, e: 1 }); this.code = 1; return ''; };
    if (red['<'] !== undefined) { const n = red['<'] === '/dev/null' ? { d: '' } : this.get(red['<']); if (!n) return fail(red['<'], 'No such file or directory'); input = n.d || ''; }
    const op = red['>>'] !== undefined ? '>>' : red['>'] !== undefined ? '>' : red['&>'] !== undefined ? '&>' : '';
    if (op && red[op] !== '/dev/null') { const m = this.write(red[op], '', op === '>>'); if (m) return fail(red[op], m); }
    const eop = red['2>>'] !== undefined ? '2>>' : red['2>'] !== undefined ? '2>' : '';
    if (eop && red[eop] !== '/dev/null') { const m = this.write(red[eop], '', eop === '2>>'); if (m) return fail(red[eop], m); }
    if (argv.length) {
      res.cmds.push(argv[0]); res.args.push(argv);
      this.code = this.exec(argv, { in: input, O, E, tty: last && !op, res }) || 0;
    }
    if (toErr) { err += out; out = ''; }
    if (both) { out += err; err = ''; }
    if (op) { const d = op === '&>' ? out + err : out; if (op === '&>') err = ''; if (red[op] !== '/dev/null') this.write(red[op], d, true); out = ''; }
    if (eop) { if (red[eop] !== '/dev/null') this.write(red[eop], err, true); err = ''; }
    if (err) err.replace(/\n$/, '').split('\n').forEach(s => res.out.push({ s, e: 1 }));
    if (last && out) out.replace(/\n$/, '').split('\n').forEach(s => res.out.push({ s }));
    return out;
  }
  exec(argv, x) {
    const [c, ...a] = argv, E = x.E;
    if (c.includes('/')) {
      const n = this.get(c);
      if (!n) { E(`bash: ${c}: No such file or directory`); return 127; }
      if (n.t === 'd') { E(`bash: ${c}: Is a directory`); return 126; }
      if (!this.can(n, 1)) { E(`bash: ${c}: Permission denied`); return 126; }
      x.res.ran = c; if (n.bin) return this.exec([n.bin, ...a], x); return this.script(n.d, argv, x);
    }
    if (a.includes('--help') && MAN[c]) { x.O(Shell.man(c, true)); return 0; }
    if (Object.hasOwn(this.T, c)) return this.T[c].call(this, a, x);
    if (REAL.includes(c)) { E(`${c}: not part of this lesson. You will meet it in the second half of the lab.`); return 1; }
    E(`bash: ${c}: command not found`); return 127;
  }
  script(d, argv, x) {
    this.depth = (this.depth || 0) + 1;
    if (this.depth < 6) for (const ln of d.split('\n')) { if (!ln.trim() || ln[0] === '#') continue; const r = this.run(ln, true); r.out.forEach(o => o.e ? x.E(o.s) : x.O(o.s + '\n')); }
    this.depth--; return this.code;
  }
  static man(c, help) {
    const [syn, d, o] = MAN[c], k = Object.keys(o);
    const opts = k.length ? '\n' + k.map(x => '  ' + x.padEnd(14) + o[x]).join('\n') + '\n' : '';
    return help ? `Usage: ${syn}\n${d[0].toUpperCase() + d.slice(1)}.\n${opts}` : `NAME\n  ${c} - ${d}\n\nSYNOPSIS\n  ${syn}\n${opts ? '\nOPTIONS' + opts : ''}\n(the real man opens a pager: q closes it, / searches)\n`;
  }
  complete(line) {
    const m = /(\S*)$/.exec(line), w = m[1], head = line.slice(0, line.length - w.length);
    let L, base = '';
    if (!head.trim() || /[|;&]\s*$/.test(head)) { if (!w.includes('/')) L = [...Object.keys(this.T)].filter(c => c.startsWith(w)).map(c => c + ' '); }
    if (!L) {
      const i = w.lastIndexOf('/') + 1, p = w.slice(0, i), n = this.get((p || '.').replace(/^~/, this.home)), f = w.slice(i); base = p;
      L = n && n.t === 'd' ? Object.keys(n.c).filter(k => k.startsWith(f) && (f[0] === '.' || k[0] !== '.')).map(k => k + ((this.get(p.replace(/^~/, this.home) + k) || {}).t === 'd' ? '/' : ' ')) : [];
    }
    L.sort(); if (!L.length) return { line, list: [] };
    let pre = L[0]; for (const x of L) while (!x.startsWith(pre)) pre = pre.slice(0, -1);
    return { line: head + base + (L.length === 1 ? L[0] : pre), list: L.length > 1 ? L.map(x => x.trim()) : [] };
  }
}
// ---- helpers for commands
const opts = (a, known, withVal = '') => {
  const o = {}, r = []; let end = false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (end || x[0] !== '-' || x === '-') { r.push(x); continue; }
    if (x === '--') { end = true; continue; }
    if (x.startsWith('--')) { const L = { '--all': 'a', '--recursive': 'r', '--parents': 'p', '--verbose': 'v', '--force': 'f', '--symbolic': 's', '--ignore-case': 'i', '--invert-match': 'v', '--count': 'c', '--lines': 'l', '--reverse': 'r', '--archive': 'a' }[x]; if (!L || !known.includes(L)) return { bad: x, long: 1 }; o[L] = 1; continue; }
    for (let j = 1; j < x.length; j++) {
      const c = x[j];
      if (withVal.includes(c)) { o[c] = x.slice(j + 1) || a[++i]; break; }
      if (!known.includes(c)) return { bad: c };
      o[c] = 1;
    }
  }
  return { o, r };
};
const badOpt = (c, p, x) => { x.E(p.long ? `${c}: unrecognized option '${p.bad}'` : `${c}: invalid option -- '${p.bad}'`); x.E(`Try '${c} --help' for more information.`); return 2; };
const rwx = n => { const t = n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-', m = n.t === 'l' ? 0o777 : n.m; let s = ''; for (let i = 8; i >= 0; i--) s += (m >> i) & 1 ? 'rwx'[(8 - i) % 3] : '-'; const sp = (i, b, c) => { if (n.t !== 'l' && n.m & b) s = s.slice(0, i) + (s[i] === 'x' ? c : c.toUpperCase()) + s.slice(i + 1); }; sp(2, 0o4000, 's'); sp(5, 0o2000, 's'); sp(8, 0o1000, 't'); return t + s + '.'; };
const size = n => n.t === 'd' ? 4096 : n.t === 'l' ? n.to.length : new TextEncoder().encode(n.d).length;
const human = b => b < 1024 ? '' + b : (b / 1024).toFixed(b < 10240 ? 1 : 0) + 'K';
const when = ts => { const d = new Date(ts); return `${d.toLocaleString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const lines = s => s === '' ? [] : s.replace(/\n$/, '').split('\n');
function readAll(sh, c, files, x) {
  if (!files.length) return x.in === null ? (x.E(`${c}: no file given (press Ctrl+C on a real terminal)`), { L: [], code: 1 }) : { L: [{ f: '', d: x.in }], code: 0 };
  const L = []; let code = 0;
  for (const f of files) {
    const n = sh.get(f); let m = '';
    if (!n) m = 'No such file or directory'; else if (n.t === 'd') m = 'Is a directory'; else if (!sh.can(n, 4)) m = 'Permission denied';
    if (m) { x.E(c === 'head' || c === 'tail' ? (m === 'Is a directory' ? `${c}: error reading '${f}': ${m}` : `${c}: cannot open '${f}' for reading: ${m}`) : `${c}: ${f}: ${m}`); code = 1; } else L.push({ f, d: n.d });
  }
  return { L, code };
}
const CMD = {
  whoami(a, x) { x.O('mo\n'); }, pwd(a, x) { x.O(this.cwd + '\n'); }, hostname(a, x) { x.O(this.host + '\n'); },
  true() { }, false() { return 1; }, clear(a, x) { x.res.clear = true; },
  date(a, x) { const d = new Date(), p = n => String(n).padStart(2, '0'); x.O((a[0] === '+%F' ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` : d.toString().replace(/ GMT.*/, '')) + '\n'); },
  id(a, x) { x.O(a[0] === '-u' ? '1000\n' : a[0] === '-un' ? 'mo\n' : 'uid=1000(mo) gid=1000(mo) groups=1000(mo)\n'); },
  history(a, x) { this.hist.forEach((h, i) => x.O(String(i + 1).padStart(5) + '  ' + h + '\n')); },
  echo(a, x) { let n = false; while (a[0] === '-n' || a[0] === '-e') { if (a[0] === '-n') n = true; a = a.slice(1); } x.O(a.join(' ') + (n ? '' : '\n')); },
  man(a, x) { if (!a.length) { x.E('What manual page do you want?'); return 1; } const c = a[a.length - 1]; if (!MAN[c]) { x.E(`No manual entry for ${c}`); return 16; } x.O(Shell.man(c)); },
  cd(a, x) {
    if (a.length > 1) { x.E('bash: cd: too many arguments'); return 1; }
    let p = a[0] ?? this.home; if (p === '-') { if (!this.old) { x.E('bash: cd: OLDPWD not set'); return 1; } p = this.old; x.O(p + '\n'); }
    const n = this.get(p);
    if (!n) { x.E(`bash: cd: ${p}: No such file or directory`); return 1; }
    if (n.t !== 'd') { x.E(`bash: cd: ${p}: Not a directory`); return 1; }
    if (!this.can(n, 1)) { x.E(`bash: cd: ${p}: Permission denied`); return 1; }
    this.old = this.cwd; this.cwd = this.abs(p);
  },
  ls(a, x) {
    const p = opts(a, 'alhdirRSt1AFZn'); if (p.bad) return badOpt('ls', p, x); const o = p.o; let code = 0;
    const show = (L, base) => {
      if (o.S) L.sort((A, B) => size(B[1]) - size(A[1]) || A[0].localeCompare(B[0])); else if (o.t) L.sort((A, B) => B[1].ts - A[1].ts);
      else L.sort((A, B) => A[0].replace(/^\.+/, '').localeCompare(B[0].replace(/^\.+/, '')) || A[0].localeCompare(B[0]));
      if (o.r) L.reverse();
      const pre = n => o.i ? n.i + ' ' : '', z = (k, n) => o.Z ? `${n.t === 'd' ? '' : ''}system_u:object_r:${this.label(base ? base + '/' + k : k, n) || '?'}:s0 ` : '';
      if (o.l) {
        const sz = n => o.h ? human(size(n)) : '' + size(n), w = Math.max(1, ...L.map(e => sz(e[1]).length)), uw = Math.max(1, ...L.map(e => e[1].o.length)), gw = Math.max(1, ...L.map(e => e[1].g.length));
        L.forEach(([k, n]) => x.O(`${pre(n)}${rwx(n)} ${n.t === 'd' ? 2 + Object.values(n.c).filter(q => q.t === 'd').length : n.n} ${n.o.padEnd(uw)} ${n.g.padEnd(gw)} ${z(k, n)}${sz(n).padStart(w)} ${when(n.ts)} ${k}${n.t === 'l' ? ' -> ' + n.to : ''}\n`));
      } else if (L.length) x.O(L.map(([k, n]) => pre(n) + z(k, n) + k).join(x.tty && !o[1] && !o.Z ? '  ' : '\n') + '\n');
    };
    const T = p.r.length ? p.r : ['.'], F = [], D = [];
    for (const f of T) {
      const n = this.get(f, !(o.l || o.d)); if (!n) { x.E(`ls: cannot access '${f}': No such file or directory`); code = 2; continue; }
      (n.t === 'd' && !o.d ? D : F).push([f, n]);
    }
    if (F.length) show(F);
    const folder = (f, n, title) => {
      if (!this.can(n, 4)) { x.E(`ls: cannot open directory '${f}': Permission denied`); code = 2; return; }
      if (title) x.O(`${f}:\n`);
      let L = Object.entries(n.c); if (!o.a && !o.A) L = L.filter(e => e[0][0] !== '.');
      if (o.l) x.O('total ' + L.reduce((s, e) => s + (e[1].t === 'l' ? 0 : Math.ceil(size(e[1]) / 4096) * 4), 0) + '\n');
      if (o.a) L.push(['.', n], ['..', this.get(f + '/..') || n]);
      show(L, f);
      if (o.R) L.filter(e => e[1].t === 'd' && !/^\.\.?$/.test(e[0])).forEach(e => { x.O('\n'); folder(f + '/' + e[0], e[1], true); });
    };
    D.forEach(([f, n], i) => { if (i || F.length) x.O('\n'); folder(f, n, T.length > 1 || o.R); });
    return code;
  },
  mkdir(a, x) {
    const p = opts(a, 'pv', 'm'); if (p.bad) return badOpt('mkdir', p, x); if (!p.r.length) { x.E('mkdir: missing operand'); return 1; } let code = 0;
    for (const f of p.r) {
      const mk = (g, last) => {
        const [pp, name] = this.split(g), par = this.get(pp), n = this.get(g);
        if (n) { if (last && !p.o.p || n.t !== 'd') { x.E(`mkdir: cannot create directory ‘${g}’: File exists`); return false; } return true; }
        if (!par) { x.E(`mkdir: cannot create directory ‘${g}’: No such file or directory`); return false; }
        if (par.t !== 'd') { x.E(`mkdir: cannot create directory ‘${g}’: Not a directory`); return false; }
        if (!this.can(par, 2)) { x.E(`mkdir: cannot create directory ‘${g}’: Permission denied`); return false; }
        par.c[name] = dir({}, { ts: Date.now(), ...this.own(par), m: p.o.m && last ? parseInt(p.o.m, 8) : 0o777 & ~this.um | par.m & 0o2000 }); if (p.o.v) x.O(`mkdir: created directory '${g}'\n`); return true;
      };
      const g = f.replace(/\/+$/, '') || '/';
      if (p.o.p) { const s = g.split('/'); let ok = true; for (let i = 1; i <= s.length && ok; i++) { const q = s.slice(0, i).join('/'); if (q && q !== '.' && q !== '..') ok = mk(q, i === s.length); } if (!ok) code = 1; } else if (!mk(g, true)) code = 1;
    }
    return code;
  },
  touch(a, x) { const p = opts(a, 'acm'); if (p.bad) return badOpt('touch', p, x); if (!p.r.length) { x.E('touch: missing file operand'); return 1; } let code = 0; for (const f of p.r) { const n = this.get(f); if (n && this.can(n, 2)) { n.ts = Date.now(); continue; } const m = n ? 'Permission denied' : this.write(f, ''); if (m) { x.E(`touch: cannot touch '${f}': ${m}`); code = 1; } } return code; },
  cp(a, x) { return move.call(this, 'cp', a, x); }, mv(a, x) { return move.call(this, 'mv', a, x); },
  rm(a, x) {
    const p = opts(a.map(s => s === '-R' ? '-r' : s), 'rRfvi'); if (p.bad) return badOpt('rm', p, x); if (!p.r.length) { if (p.o.f) return 0; x.E('rm: missing operand'); return 1; } let code = 0;
    for (const f of p.r) {
      const n = this.get(f, false), [pp, name] = this.split(f), par = this.get(pp);
      if (/(^|\/)\.\.?\/?$/.test(f)) { x.E(`rm: refusing to remove '.' or '..' directory: skipping '${f}'`); code = 1; continue; }
      if (this.abs(f) === '/') { x.E("rm: it is dangerous to operate recursively on '/'"); x.E('rm: use --no-preserve-root to override this failsafe'); code = 1; continue; }
      if (!n) { if (!p.o.f) { x.E(`rm: cannot remove '${f}': No such file or directory`); code = 1; } continue; }
      if (n.t === 'd' && !p.o.r && !p.o.R) { x.E(`rm: cannot remove '${f}': Is a directory`); code = 1; continue; }
      if (!this.can(par, 2) || !this.sticky(par, n)) { x.E(`rm: cannot remove '${f}': ${this.can(par, 2) ? 'Operation not permitted' : 'Permission denied'}`); code = 1; continue; }
      if (this.busy(f)) { x.E(`rm: cannot remove '${f}': Device or resource busy`); code = 1; continue; }
      if (n.t === 'f') n.n--; delete par.c[name]; if (p.o.v) x.O(`removed ${n.t === 'd' ? 'directory ' : ''}'${f}'\n`);
      if (!this.get(this.cwd)) this.cwd = this.home;
    }
    return code;
  },
  rmdir(a, x) { let code = 0; if (!a.length) { x.E('rmdir: missing operand'); return 1; } for (const f of a) { const n = this.get(f), [pp, name] = this.split(f); const m = !n ? 'No such file or directory' : n.t !== 'd' ? 'Not a directory' : Object.keys(n.c).length ? 'Directory not empty' : !this.can(this.get(pp), 2) ? 'Permission denied' : ''; if (m) { x.E(`rmdir: failed to remove '${f}': ${m}`); code = 1; } else delete this.get(pp).c[name]; } return code; },
  cat(a, x) { const p = opts(a, 'nA'); if (p.bad) return badOpt('cat', p, x); const r = readAll(this, 'cat', p.r, x); let k = 0; r.L.forEach(({ d }) => x.O(p.o.n ? lines(d).map(l => String(++k).padStart(6) + '  ' + l + '\n').join('') : d)); return r.code; },
  less(a, x) { return CMD.cat.call(this, a, x); }, more(a, x) { return CMD.cat.call(this, a, x); },
  head(a, x) { return ends.call(this, 'head', a, x); }, tail(a, x) { return ends.call(this, 'tail', a, x); },
  wc(a, x) {
    const p = opts(a, 'lwc'); if (p.bad) return badOpt('wc', p, x); const r = readAll(this, 'wc', p.r, x), all = !p.o.l && !p.o.w && !p.o.c, tot = [0, 0, 0];
    const pr = (v, f) => { const c = v.filter((_, i) => all || p.o['lwc'[i]]); x.O(c.map(q => c.length > 1 ? String(q).padStart(4) : q).join(' ') + (f ? ' ' + f : '') + '\n'); };
    r.L.forEach(({ f, d }) => { const v = [(d.match(/\n/g) || []).length, d.split(/\s+/).filter(Boolean).length, new TextEncoder().encode(d).length]; v.forEach((q, i) => tot[i] += q); pr(v, f); });
    if (r.L.length > 1) pr(tot, 'total'); return r.code;
  },
  grep(a, x) {
    const p = opts(a, 'ivcnrRlEwoqh', 'e'); if (p.bad) return badOpt('grep', p, x); const o = p.o; let pat = o.e ?? p.r.shift();
    if (pat === undefined) { x.E('Usage: grep [OPTION]... PATTERNS [FILE]...'); return 2; }
    if (!o.E) pat = pat.replace(/\\([+?{}()|])|([+?{}()|])/g, (_, e, c) => e ? e : '\\' + c);
    pat = pat.replace(/\[\[:digit:\]\]/g, '[0-9]').replace(/\[\[:space:\]\]/g, '\\s');
    let re; try { re = new RegExp(o.w ? `\\b(?:${pat})\\b` : pat, o.i ? 'i' : ''); } catch { x.E('grep: invalid pattern'); return 2; }
    let F = p.r; if (o.r || o.R) { const G = []; const go = (f, n) => n.t === 'd' ? Object.keys(n.c).sort().forEach(k => go(f + '/' + k, n.c[k])) : n.t === 'f' && G.push(f); (F.length ? F : ['.']).forEach(f => { const n = this.get(f); n ? go(f.replace(/\/$/, ''), n) : G.push(f); }); F = G; if (!F.length) return 1; }
    else { const ds = F.filter(f => (this.get(f) || {}).t === 'd'); ds.forEach(f => x.E(`grep: ${f}: Is a directory`)); F = F.filter(f => !ds.includes(f)); if (ds.length && !F.length) return 2; }
    const r = readAll(this, 'grep', F, x), nm = (F.length > 1 || o.r || o.R) && !o.h; let hit = false;
    r.L.forEach(({ f, d }) => {
      const M = lines(d).map((l, i) => [l, i + 1]).filter(([l]) => re.test(l) !== !!o.v); if (M.length) hit = true; if (o.q) return;
      if (o.l) { if (M.length) x.O(f + '\n'); } else if (o.c) x.O((nm ? f + ':' : '') + M.length + '\n'); else M.forEach(([l, i]) => (o.o ? l.match(new RegExp(re, o.i ? 'gi' : 'g')) || [] : [l]).forEach(q => x.O((nm ? f + ':' : '') + (o.n ? i + ':' : '') + q + '\n')));
    });
    return r.code ? 2 : hit ? 0 : 1;
  },
  sort(a, x) { const p = opts(a, 'nru'); if (p.bad) return badOpt('sort', p, x); const r = readAll(this, 'sort', p.r, x); let L = r.L.flatMap(q => lines(q.d)); L.sort(p.o.n ? (A, B) => (parseFloat(A) || 0) - (parseFloat(B) || 0) || A.localeCompare(B) : (A, B) => A.localeCompare(B)); if (p.o.r) L.reverse(); if (p.o.u) L = [...new Set(L)]; if (L.length) x.O(L.join('\n') + '\n'); return r.code; },
  uniq(a, x) { const p = opts(a, 'c'); if (p.bad) return badOpt('uniq', p, x); const r = readAll(this, 'uniq', p.r, x), G = []; r.L.flatMap(q => lines(q.d)).forEach(l => { const z = G[G.length - 1]; z && z[0] === l ? z[1]++ : G.push([l, 1]); }); G.forEach(([l, n]) => x.O((p.o.c ? String(n).padStart(7) + ' ' : '') + l + '\n')); return r.code; },
  find(a, x) {
    const P = []; while (a.length && a[0][0] !== '-') P.push(a.shift()); let name, type;
    for (let i = 0; i < a.length; i += 2) { if (a[i] === '-name' || a[i] === '-iname') name = new RegExp(Shell.glob(a[i + 1] || ''), a[i] === '-iname' ? 'i' : ''); else if (a[i] === '-type') type = a[i + 1]; else { x.E(`find: unknown predicate \`${a[i]}'`); return 1; } if (a[i + 1] === undefined) { x.E(`find: missing argument to \`${a[i]}'`); return 1; } }
    let code = 0; const go = (f, n) => { const b = f.split('/').pop() || f; if ((!name || name.test(b)) && (!type || n.t === type)) x.O(f + '\n'); if (n.t === 'd') { if (!this.can(n, 4)) { x.E(`find: ‘${f}’: Permission denied`); code = 1; return; } Object.keys(n.c).forEach(k => go((f === '/' ? '' : f) + '/' + k, n.c[k])); } };
    (P.length ? P : ['.']).forEach(f => { const n = this.get(f); if (!n) { x.E(`find: ‘${f}’: No such file or directory`); code = 1; } else go(f.length > 1 ? f.replace(/\/$/, '') : f, n); }); return code;
  },
  chmod(a, x) {
    let rec = false; if (a[0] === '-R') { rec = true; a = a.slice(1); } const [m, ...F] = a; if (!m) { x.E('chmod: missing operand'); return 1; } if (!F.length) { x.E(`chmod: missing operand after ‘${m}’`); return 1; }
    const num = /^[0-7]{1,4}$/.test(m); if (!num && !/^([ugoa]*[-+=][rwxXst]*)(,[ugoa]*[-+=][rwxXst]*)*$/.test(m)) { x.E(`chmod: invalid mode: ‘${m}’`); return 1; } let code = 0;
    const ap = n => {
      if (num) n.m = parseInt(m, 8) | (n.t === 'd' && m.length < 4 ? n.m & 0o6000 : 0); else for (const q of m.split(',')) { const [, w, op, b] = /^([ugoa]*)([-+=])(.*)$/.exec(q); let v = 0; for (const c of b) { v |= { r: 4, w: 2, x: 1, X: n.t === 'd' ? 1 : 0 }[c] || 0; const sb = c === 't' ? 0o1000 : c === 's' ? (/u/.test(w) || !w ? 0o4000 : 0) | (/g/.test(w) || !w ? 0o2000 : 0) : 0; if (sb) n.m = op === '-' ? n.m & ~sb : n.m | sb; } for (const c of (w || 'a').replace('a', 'ugo')) { const s = { u: 6, g: 3, o: 0 }[c]; n.m = op === '+' ? n.m | v << s : op === '-' ? n.m & ~(v << s) : n.m & ~(7 << s) | v << s; } }
      if (rec && n.t === 'd') Object.values(n.c).forEach(ap);
    };
    for (const f of F) { const n = this.get(f); if (!n) { x.E(`chmod: cannot access '${f}': No such file or directory`); code = 1; } else if (n.o !== this.user && this.user !== 'root') { x.E(`chmod: changing permissions of '${f}': Operation not permitted`); code = 1; } else ap(n); } return code;
  },
  ln(a, x) {
    const p = opts(a, 'sfv'); if (p.bad) return badOpt('ln', p, x); let [t, l] = p.r; if (!t) { x.E('ln: missing file operand'); return 1; } l = l || t.split('/').pop(); const dn = this.get(l); if (dn && dn.t === 'd') l = l.replace(/\/$/, '') + '/' + t.split('/').pop();
    const [pp, name] = this.split(l), par = this.get(pp), kind = p.o.s ? 'symbolic link' : 'hard link'; if (!par || par.t !== 'd') { x.E(`ln: failed to create ${kind} '${l}': No such file or directory`); return 1; } if (!this.can(par, 2)) { x.E(`ln: failed to create ${kind} '${l}': Permission denied`); return 1; }
    if (par.c[name]) { if (!p.o.f) { x.E(`ln: failed to create ${kind} '${l}': File exists`); return 1; } if (par.c[name].t === 'f') par.c[name].n--; delete par.c[name]; }
    if (p.o.s) { par.c[name] = { t: 'l', to: t, m: 0o777, ...this.own(par), ts: Date.now(), n: 1, i: ino++ }; return 0; }
    const n = this.get(t); if (!n) { x.E(`ln: failed to access '${t}': No such file or directory`); return 1; } if (n.t === 'd') { x.E(`ln: ${t}: hard link not allowed for directory`); return 1; } n.n++; par.c[name] = n;
  },
  readlink(a, x) { const n = this.get(a[a.length - 1] || '', false); if (!n || n.t !== 'l') return 1; x.O((a[0] === '-f' ? this.abs(this.split(a[1])[0] + '/' + n.to) : n.to) + '\n'); },
  file(a, x) { a.forEach(f => { const n = this.get(f, false); x.O(`${f}: ${!n ? `cannot open \`${f}' (No such file or directory)` : n.t === 'd' ? 'directory' : n.t === 'l' ? 'symbolic link to ' + n.to : n.arc ? (n.arc.z ? n.arc.z + ' compressed data' : 'POSIX tar archive (GNU)') : !n.d ? 'empty' : n.d.startsWith('#!') ? 'Bourne-Again shell script, ASCII text executable' : 'ASCII text'}\n`); }); },
  tar(a, x) {
    if (a[0] && a[0][0] !== '-') a = ['-' + a[0], ...a.slice(1)];
    const p = opts(a, 'cxtvzj', 'fC'); if (p.bad) return badOpt('tar', p, x); const o = p.o, E = s => x.E('tar: ' + s), n3 = (o.c ? 1 : 0) + (o.x ? 1 : 0) + (o.t ? 1 : 0);
    if (n3 !== 1) { E(n3 ? "You may not specify more than one '-Acdtrux' option" : "You must specify one of the '-Acdtrux' options"); return 2; } if (!o.f) { E('Refusing to use a terminal for archive: name it with -f'); return 2; }
    const show = (L) => L.forEach(e => x.O(e + '\n')), names = (b, n, L) => { L.push(n.t === 'd' ? b + '/' : b); if (n.t === 'd') Object.keys(n.c).forEach(k => names(b + '/' + k, n.c[k], L)); return L; };
    const base = o.C ? this.abs(o.C) : this.cwd; if (o.C && (this.get(o.C) || {}).t !== 'd') { E(`${o.C}: Cannot open: No such file or directory`); return 2; }
    if (o.c) {
      if (!p.r.length) { E('Cowardly refusing to create an empty archive'); return 2; } const I = [], L = []; let code = 0, w = false;
      for (const f0 of p.r) { const f = f0.replace(/\/+$/, ''), n = this.get(f[0] === '/' ? f : base + '/' + f, false); if (!n) { E(`${f0}: Cannot stat: No such file or directory`); code = 2; continue; } if (f[0] === '/' && !w) { E("Removing leading `/' from member names"); w = true; } const b = f.replace(/^\/+/, ''); I.push([b, this.clone(n, true)]); names(b, n, L); }
      const m = this.write(o.f, 'x'.repeat(120 + L.length * 90)); if (m) { E(`${o.f}: Cannot open: ${m}`); return 2; } this.get(o.f).arc = { I, L, z: o.z ? 'gzip' : o.j ? 'bzip2' : '' }; if (o.v) show(L); if (code) E('Exiting with failure status due to previous errors'); return code;
    }
    const n = this.get(o.f); if (!n) { E(`${o.f}: Cannot open: No such file or directory`); return 2; } if (!n.arc) { E('This does not look like a tar archive'); return 2; }
    if (o.z && n.arc.z !== 'gzip' || o.j && n.arc.z !== 'bzip2') { x.E(o.z ? 'gzip: stdin: not in gzip format' : 'bzip2: (stdin) is not a bzip2 file.'); return 2; }
    if (o.t) { show(n.arc.L); return 0; }
    if (!this.can(this.get(base), 2)) { E('Cannot open: Permission denied'); return 2; }
    const merge = (par, k, q) => { if (q.t === 'd' && par.c[k]?.t === 'd') Object.keys(q.c).forEach(z => merge(par.c[k], z, q.c[z])); else par.c[k] = this.clone(q, true); };
    n.arc.I.forEach(([b, q]) => { const s = b.split('/'), k = s.pop(); let par = this.get(base); s.forEach(d => { if (d === '.' || !d) return; par = par.c[d] = par.c[d] || dir(); }); if (k === '.') Object.keys(q.c).forEach(z => merge(par, z, q.c[z])); else merge(par, k, q); }); if (o.v) show(n.arc.L);
  },
};
function ends(c, a, x) {
  const m = a.findIndex(s => /^-\d+$/.test(s)); if (m >= 0) a = [...a.slice(0, m), '-n', a[m].slice(1), ...a.slice(m + 1)];
  const p = opts(a, 'qf', 'n'); if (p.bad) return badOpt(c, p, x); const s = String(p.o.n ?? 10), k = parseInt(s, 10); if (isNaN(k)) { x.E(`${c}: invalid number of lines: ‘${s}’`); return 1; }
  const r = readAll(this, c, p.r, x); r.L.forEach(({ f, d }, i) => { if (r.L.length > 1) x.O(`${i ? '\n' : ''}==> ${f} <==\n`); const L = lines(d); const q = c === 'head' ? L.slice(0, k < 0 ? k : k) : s[0] === '+' ? L.slice(k - 1) : k ? L.slice(-Math.abs(k)) : []; if (q.length) x.O(q.join('\n') + '\n'); }); return r.code;
}
function move(c, a, x) {
  const p = opts(a, c === 'cp' ? 'rRapvfi' : 'vnfi'); if (p.bad) return badOpt(c, p, x); const o = p.o, F = p.r;
  if (!F.length) { x.E(`${c}: missing file operand`); return 1; } if (F.length < 2) { x.E(`${c}: missing destination file operand after '${F[0]}'`); return 1; }
  const D = F.pop(), dn = this.get(D), into = dn && dn.t === 'd'; if (!into && (F.length > 1)) { x.E(`${c}: target '${D}': ${dn ? 'Not a directory' : 'No such file or directory'}`); return 1; } let code = 0; const bad = s => { x.E(`${c}: ${s}`); code = 1; };
  for (const f of F) {
    const n = this.get(f, c === 'cp' && !o.a), src = this.abs(f); if (!n) { bad(`cannot stat '${f}': No such file or directory`); continue; }
    if (c === 'cp' && n.t === 'd' && !o.r && !o.R && !o.a) { bad(`-r not specified; omitting directory '${f}'`); continue; }
    if (c === 'cp' && n.t === 'f' && !this.can(n, 4)) { bad(`cannot open '${f}' for reading: Permission denied`); continue; }
    const to = into ? D.replace(/\/+$/, '') + '/' + src.split('/').pop() : D, dst = this.abs(to), [pp, name] = this.split(to), par = this.get(pp), ex = this.get(to, false);
    if (!par || par.t !== 'd' || (/\/$/.test(D) && !into && n.t !== 'd')) { bad(`cannot ${c === 'cp' ? 'create regular file' : 'move \'' + f + '\' to'} '${to}': No such file or directory`); continue; }
    if (src === dst) { bad(`'${f}' and '${to}' are the same file`); continue; }
    if (n.t === 'd' && (dst + '/').startsWith(src + '/')) { bad(c === 'cp' ? `cannot copy a directory, '${f}', into itself, '${to}'` : `cannot move '${f}' to a subdirectory of itself, '${to}'`); continue; }
    if (!this.can(par, 2) || c === 'mv' && !this.can(this.get(this.split(f)[0]), 2)) { bad(`cannot ${c === 'cp' ? 'create regular file' : 'move \'' + f + '\' to'} '${to}': Permission denied`); continue; }
    if (ex && ex.t === 'd' && n.t !== 'd') { bad(`cannot overwrite directory '${to}' with non-directory`); continue; } if (ex && ex.t !== 'd' && n.t === 'd') { bad(`cannot overwrite non-directory '${to}' with directory '${f}'`); continue; }
    if (o.n && ex) continue;
    if (c === 'mv') { if (this.busy(f)) { bad(`cannot move '${f}': Device or resource busy`); continue; } n.ctx = n.ctx || this.label(src, n); const [sp, sn] = this.split(f); delete this.get(sp).c[sn]; par.c[name] = n; if (this.cwd === src || this.cwd.startsWith(src + '/')) this.cwd = dst + this.cwd.slice(src.length); if (o.v) x.O(`renamed '${f}' -> '${to}'\n`); }
    else {
      const put = (P, k, q) => { const e = P.c[k]; if (q.t === 'd' && e && e.t === 'd') Object.keys(q.c).forEach(z => put(e, z, q.c[z])); else if (q.t === 'f' && e && e.t === 'f') { e.d = q.d; e.arc = q.arc; e.ts = Date.now(); if (o.a || o.p) e.m = q.m; } else P.c[k] = this.clone(q, o.a || o.p, P); }; put(par, name, n); if (o.v) x.O(`'${f}' -> '${to}'\n`);
    }
  }
  return code;
}
G.KIT = { CMD, MAN, opts, badOpt, lines, size, when, rwx, human, readAll, next: () => ino++ };
G.Shell = Shell; G.dir = dir; G.file = file; G.MANPAGES = MAN;
})(typeof window === 'undefined' ? globalThis : window);
