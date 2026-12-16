/* منصة مصطفى عكاشة — Cloudflare Worker + D1
   الموقع الستاتيك + API الأرصدة والحصص والصلاحيات. */

const TOKEN_DAYS = 30;
const enc = new TextEncoder();

/* ---------- أدوات ---------- */
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });

function getCookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

async function pbkdf2(secret, saltHex, iterations = 10000) {
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map(h => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function randHex(bytes = 16) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function hashSecret(secret) {
  const salt = randHex(16);
  const hash = await pbkdf2(secret, salt);
  return `pbkdf2$${salt}$${hash}`;
}
async function verifySecret(secret, stored) {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'pbkdf2') return false;
  const calc = await pbkdf2(secret, salt);
  if (calc.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < calc.length; i++) diff |= calc.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

const egpStr = (p) => (Number(p) / 100).toFixed(2);
const nowMs = () => Date.now();

async function ensureSchema(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run().catch(() => {});
}

/* ---------- المستر ---------- */
async function ensureTeacher(env) {
  const db = env.okasha_db;
  let row = await db.prepare('SELECT id, pass_hash FROM teachers ORDER BY id LIMIT 1').first();
  if (row) return row;
  const pass = env.TEACHER_PASSWORD;
  if (!pass) return null;
  const hash = await hashSecret(pass);
  await db.prepare('INSERT INTO teachers (email, pass_hash, created_at) VALUES (?,?,?)')
    .bind(env.TEACHER_EMAIL || null, hash, nowMs()).run();
  row = await db.prepare('SELECT id, pass_hash FROM teachers ORDER BY id LIMIT 1').first();
  return row;
}

/* ---------- الجلسات ---------- */
async function issueToken(env, role, refId) {
  const token = randHex(32);
  await env.okasha_db.prepare('INSERT INTO auth_tokens (token, role, ref_id, expires_at) VALUES (?,?,?,?)')
    .bind(token, role, refId, nowMs() + TOKEN_DAYS * 86400000).run();
  return token;
}
const COOKIE_NAME = { teacher: 'sid_t', student: 'sid_s' };
async function authOf(env, req, prefer) {
  const order = prefer === 'student' ? ['student', 'teacher'] : ['teacher', 'student'];
  for (const role of order) {
    const token = getCookie(req, COOKIE_NAME[role]);
    if (!token) continue;
    const row = await env.okasha_db.prepare('SELECT * FROM auth_tokens WHERE token=?').bind(token).first();
    if (row && row.expires_at > nowMs() && row.role === role) {
      return { role: row.role, ref_id: row.ref_id, token };
    }
  }
  return null;
}
function cookieHeader(role, token, secure) {
  return `${COOKIE_NAME[role]}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${TOKEN_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

/* ---------- الحصص والعداد ---------- */
async function activeSession(env) {
  return env.okasha_db.prepare("SELECT * FROM sessions WHERE status='active' ORDER BY id DESC LIMIT 1").first();
}
async function endSession(env, id, why) {
  await env.okasha_db.prepare("UPDATE sessions SET status='ended', ended_at=? WHERE id=? AND status='active'")
    .bind(nowMs(), id).run();
  await env.okasha_db.prepare('INSERT INTO audit (actor, action, detail, created_at) VALUES (?,?,?,?)')
    .bind('teacher', 'session_end', JSON.stringify({ session: id, why }), nowMs()).run();
}
async function settle(env) {
  const db = env.okasha_db;
  const rate = Number(env.RATE_PIASTRES || 600);
  const s = await activeSession(env);
  if (!s) return null;
  const parts = (await db.prepare(`
    SELECT sp.student_id, sp.minutes_charged, sp.out_at, st.name, st.code, st.balance_piastres
    FROM session_participants sp JOIN students st ON st.id = sp.student_id
    WHERE sp.session_id = ?`).bind(s.id).all()).results || [];
  if (!parts.length) { await endSession(env, s.id, 'مفيش طلبة في الحصة'); return null; }

  const elapsedMin = Math.floor((nowMs() - s.started_at) / 60000);
  let wallet = await db.prepare("SELECT value FROM settings WHERE key='teacher_balance_piastres'").first();
  let teacherBal = Number(wallet ? wallet.value : 0);
  let tMinRow = await db.prepare("SELECT value FROM settings WHERE key='teacher_minutes'").first();
  let teacherMin = Number(tMinRow ? tMinRow.value : 0);
  let changed = false;

  for (const p of parts) {
    let due = elapsedMin - p.minutes_charged;
    let balance = p.balance_piastres;
    while (due > 0 && balance >= rate) {
      balance -= rate;
      await db.prepare('UPDATE students SET balance_piastres=? WHERE id=?').bind(balance, p.student_id).run();
      await db.prepare('UPDATE session_participants SET minutes_charged = minutes_charged + 1 WHERE session_id=? AND student_id=?')
        .bind(s.id, p.student_id).run();
      await db.prepare('INSERT INTO ledger (student_id, kind, amount_piastres, session_id, note, created_at) VALUES (?,?,?,?,?,?)')
        .bind(p.student_id, 'charge', -rate, s.id, 'دقيقة حصة', nowMs()).run();
      teacherBal += rate; teacherMin += 1;
      p.minutes_charged += 1;
      due--; changed = true;
    }
    if (balance < rate && !p.out_at) {
      await db.prepare('UPDATE session_participants SET out_at=? WHERE session_id=? AND student_id=?')
        .bind(nowMs(), s.id, p.student_id).run();
      p.out_at = nowMs();
    }
    p.balance_piastres = balance;
  }
  if (changed) {
    await db.prepare("INSERT INTO settings (key,value) VALUES ('teacher_balance_piastres',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .bind(String(teacherBal)).run();
    await db.prepare("INSERT INTO settings (key,value) VALUES ('teacher_minutes',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .bind(String(teacherMin)).run();
  }
  const alive = parts.filter(p => p.balance_piastres >= rate);
  if (!alive.length) { await endSession(env, s.id, 'رصيد الطلبة خلص'); return null; }
  return { session: s, participants: parts, elapsed_min: elapsedMin };
}

/* ---------- الطالب ---------- */
async function studentState(env, studentId) {
  const db = env.okasha_db;
  const rate = Number(env.RATE_PIASTRES || 600);
  await settle(env);
  const st = await db.prepare('SELECT id, name, code, balance_piastres, active FROM students WHERE id=?').bind(studentId).first();
  if (!st) return null;
  const s = await activeSession(env);
  let session = null;
  if (s) {
    const p = await db.prepare('SELECT minutes_charged FROM session_participants WHERE session_id=? AND student_id=?')
      .bind(s.id, studentId).first();
    if (p) session = {
      id: s.id, mode: s.mode, lesson_id: s.lesson_id,
      room_url: `https://meet.jit.si/${s.room}`,
      started_at: s.started_at, minutes_charged: p.minutes_charged
    };
  }
  const progress = (await db.prepare('SELECT lesson_id, score, done_at FROM progress WHERE student_id=? ORDER BY done_at DESC')
    .bind(studentId).all()).results || [];
  const ledger = (await db.prepare('SELECT kind, amount_piastres, note, created_at FROM ledger WHERE student_id=? ORDER BY id DESC LIMIT 20')
    .bind(studentId).all()).results || [];
  return {
    student: { name: st.name, code: st.code, active: !!st.active },
    balance_piastres: st.balance_piastres,
    balance_egp: egpStr(st.balance_piastres),
    minutes_left: Math.floor(st.balance_piastres / rate),
    rate_piastres: rate,
    now: nowMs(),
    session, progress, ledger
  };
}

/* ---------- تسجيل الدخول ---------- */
async function tooManyAttempts(env, ip) {
  const row = await env.okasha_db.prepare('SELECT COUNT(*) AS c FROM login_attempts WHERE ip=? AND ts>?')
    .bind(ip, nowMs() - 60000).first();
  return (row ? row.c : 0) > 10;
}
async function noteFailure(env, ip) {
  await env.okasha_db.prepare('INSERT INTO login_attempts (ip, ts) VALUES (?,?)').bind(ip, nowMs()).run();
}

/* ---------- الـAPI ---------- */
async function api(req, env, url) {
  const db = env.okasha_db;
  const p = url.pathname;
  const m = req.method;
  const me = await authOf(env, req);
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const secure = url.protocol === 'https:';

  if (p === '/api/health') return json({ ok: true, time: nowMs() });

  if (p === '/api/teacher/login' && m === 'POST') {
    if (await tooManyAttempts(env, ip)) return json({ error: 'محاولات كتير، استنى دقيقة' }, 429);
    const body = await req.json().catch(() => ({}));
    const row = await ensureTeacher(env);
    if (!row) return json({ error: 'حساب المستر مش متظبط' }, 500);
    if (!(await verifySecret(String(body.password || ''), row.pass_hash))) {
      await noteFailure(env, ip);
      return json({ error: 'الباسورد مش صح' }, 401);
    }
    const token = await issueToken(env, 'teacher', row.id);
    return json({ ok: true, role: 'teacher' }, 200, { 'set-cookie': cookieHeader('teacher', token, secure) });
  }

  if (p === '/api/student/login' && m === 'POST') {
    if (await tooManyAttempts(env, ip)) return json({ error: 'محاولات كتير، استنى دقيقة' }, 429);
    const body = await req.json().catch(() => ({}));
    const code = String(body.code || '').trim().toUpperCase();
    const st = await db.prepare('SELECT id, active, pin_hash FROM students WHERE code=?').bind(code).first();
    if (!st || !st.active) { await noteFailure(env, ip); return json({ error: 'الكود مش صح أو موقوف' }, 401); }
    if (st.pin_hash && !(await verifySecret(String(body.pin || ''), st.pin_hash))) {
      await noteFailure(env, ip);
      return json({ error: 'الـPIN مش صح' }, 401);
    }
    const token = await issueToken(env, 'student', st.id);
    return json({ ok: true, role: 'student' }, 200, { 'set-cookie': cookieHeader('student', token, secure) });
  }

  if (p === '/api/logout' && m === 'POST') {
    if (me) await db.prepare('DELETE FROM auth_tokens WHERE token=?').bind(me.token).run();
    const clear = [COOKIE_NAME.teacher, COOKIE_NAME.student].map(n => `${n}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
    return json({ ok: true }, 200, { 'set-cookie': clear.join(', ') });
  }

  if (p === '/api/me') {
    const prefer = url.searchParams.get('role');
    const mePref = prefer ? await authOf(env, req, prefer) : me;
    if (!mePref) return json({ role: null });
    if (mePref.role === 'student') return json({ role: 'student', state: await studentState(env, mePref.ref_id) });
    return json({ role: 'teacher' });
  }

  if (p.startsWith('/api/teacher/')) {
    if (!me || me.role !== 'teacher') return json({ error: 'محتاج دخول المستر' }, 403);
    const rate = Number(env.RATE_PIASTRES || 600);

    if (p === '/api/teacher/overview' && m === 'GET') {
      const live = await settle(env);
      const students = (await db.prepare('SELECT id, name, code, balance_piastres, active FROM students ORDER BY id').all()).results || [];
      const bal = await db.prepare("SELECT value FROM settings WHERE key='teacher_balance_piastres'").first();
      const mins = await db.prepare("SELECT value FROM settings WHERE key='teacher_minutes'").first();
      const log = (await db.prepare(`SELECT l.kind, l.amount_piastres, l.note, l.created_at, s.name
                                     FROM ledger l LEFT JOIN students s ON s.id=l.student_id ORDER BY l.id DESC LIMIT 20`).all()).results || [];
      return json({
        students: students.map(s => ({
          id: s.id, name: s.name, code: s.code, active: !!s.active,
          balance_piastres: s.balance_piastres, balance_egp: egpStr(s.balance_piastres),
          minutes: Math.floor(s.balance_piastres / rate)
        })),
        teacher: {
          balance_piastres: Number(bal ? bal.value : 0),
          balance_egp: egpStr(bal ? bal.value : 0),
          minutes: Number(mins ? mins.value : 0)
        },
        rate_piastres: rate,
        now: nowMs(),
        session: live ? {
          id: live.session.id, mode: live.session.mode, lesson_id: live.session.lesson_id,
          room_url: `https://meet.jit.si/${live.session.room}`,
          started_at: live.session.started_at, elapsed_min: live.elapsed_min,
          participants: live.participants.map(x => ({
            id: x.student_id, name: x.name, minutes_charged: x.minutes_charged,
            minutes_left: Math.floor(x.balance_piastres / rate)
          }))
        } : null,
        log: log.map(l => ({ kind: l.kind, amount_piastres: l.amount_piastres, note: l.note, at: l.created_at, student: l.name }))
      });
    }

    if (p === '/api/teacher/students' && m === 'GET') {
      const rows = (await db.prepare('SELECT id, name, code, balance_piastres, active FROM students ORDER BY id').all()).results || [];
      return json({ students: rows });
    }

    if (p === '/api/teacher/students' && m === 'POST') {
      const body = await req.json().catch(() => ({}));
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) return json({ error: 'اكتب اسم الطالب' }, 400);
      const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      let code = null;
      for (let i = 0; i < 50; i++) {
        let c = 'OK-';
        for (let k = 0; k < 4; k++) c += alphabet[crypto.getRandomValues(new Uint8Array(1))[0] % alphabet.length];
        const clash = await db.prepare('SELECT 1 FROM students WHERE code=?').bind(c).first();
        if (!clash) { code = c; break; }
      }
      if (!code) return json({ error: 'مش قادر أولد كود' }, 500);
      const ins = await db.prepare('INSERT INTO students (name, code, balance_piastres, active, created_at) VALUES (?,?,0,1,?)')
        .bind(name, code, nowMs()).run();
      await db.prepare('INSERT INTO audit (actor, action, detail, created_at) VALUES (?,?,?,?)')
        .bind('teacher', 'student_add', JSON.stringify({ name, code }), nowMs()).run();
      return json({ id: ins.meta.last_row_id, name, code });
    }

    const toggle = p.match(/^\/api\/teacher\/students\/(\d+)\/toggle$/);
    if (toggle && m === 'POST') {
      const st = await db.prepare('SELECT id, active FROM students WHERE id=?').bind(Number(toggle[1])).first();
      if (!st) return json({ error: 'مفيش الطالب ده' }, 404);
      await db.prepare('UPDATE students SET active=? WHERE id=?').bind(st.active ? 0 : 1, st.id).run();
      return json({ ok: true, active: !st.active });
    }

    const del = p.match(/^\/api\/teacher\/students\/(\d+)$/);
    if (del && m === 'DELETE') {
      const st = await db.prepare('SELECT id, name FROM students WHERE id=?').bind(Number(del[1])).first();
      if (!st) return json({ error: 'مفيش الطالب ده' }, 404);
      const live = await db.prepare("SELECT 1 FROM session_participants WHERE student_id=? AND session_id IN (SELECT id FROM sessions WHERE status='active')").bind(st.id).first();
      if (live) return json({ error: 'الطالب في حصة شغالة — اقفل الحصة الأول' }, 409);
      await db.prepare('DELETE FROM ledger WHERE student_id=?').bind(st.id).run();
      await db.prepare('DELETE FROM progress WHERE student_id=?').bind(st.id).run();
      await db.prepare('DELETE FROM session_participants WHERE student_id=?').bind(st.id).run();
      await db.prepare('DELETE FROM students WHERE id=?').bind(st.id).run();
      await db.prepare('INSERT INTO audit (actor, action, detail, created_at) VALUES (?,?,?,?)')
        .bind('teacher', 'student_delete', JSON.stringify({ name: st.name }), nowMs()).run();
      return json({ ok: true });
    }

    const topup = p.match(/^\/api\/teacher\/students\/(\d+)\/topup$/);
    if (topup && m === 'POST') {
      const body = await req.json().catch(() => ({}));
      const amount = Math.round(Number(body.amount_egp) * 100);
      if (!(amount > 0) || amount > 1000000) return json({ error: 'مبلغ غير صالح' }, 400);
      const st = await db.prepare('SELECT id, name FROM students WHERE id=?').bind(Number(topup[1])).first();
      if (!st) return json({ error: 'مفيش الطالب ده' }, 404);
      await db.prepare('UPDATE students SET balance_piastres = balance_piastres + ? WHERE id=?').bind(amount, st.id).run();
      await db.prepare('INSERT INTO ledger (student_id, kind, amount_piastres, session_id, note, created_at) VALUES (?,?,?,?,?,?)')
        .bind(st.id, 'topup', amount, null, 'شحن يدوي من المستر', nowMs()).run();
      return json({ ok: true });
    }

    if (p === '/api/teacher/session/start' && m === 'POST') {
      const rate = Number(env.RATE_PIASTRES || 600);
      if (await activeSession(env)) return json({ error: 'في حصة شغالة بالفعل' }, 409);
      const body = await req.json().catch(() => ({}));
      const mode = body.mode === 'group' ? 'group' : 'solo';
      let ids = [];
      let lessonId = null;
      if (mode === 'solo') {
        const st = await db.prepare('SELECT id, name, balance_piastres FROM students WHERE id=? AND active=1').bind(Number(body.student_id)).first();
        if (!st) return json({ error: 'اختار طالب مفعّل' }, 400);
        if (st.balance_piastres < rate) {
          return json({ error: 'رصيد ' + st.name + ' مش كفاية لدقيقة (' + egpStr(st.balance_piastres) + ' ج.م). اشحنه الأول من زرار +٣٠.' }, 400);
        }
        ids = [st.id];
      } else {
        lessonId = String(body.lesson_id || '').slice(0, 60);
        if (!lessonId) return json({ error: 'اختار الدرس' }, 400);
        const wanted = (Array.isArray(body.student_ids) ? body.student_ids : []).map(Number);
        const noCredit = [];
        for (const id of wanted) {
          const st = await db.prepare('SELECT id, name, balance_piastres FROM students WHERE id=? AND active=1').bind(id).first();
          if (!st) continue;
          if (st.balance_piastres < rate) { noCredit.push(st.name); continue; }
          ids.push(st.id);
        }
        if (!ids.length) {
          return json({ error: noCredit.length
            ? 'مفيش طالب في المجموعة عنده رصيد كفاية لدقيقة (' + noCredit.join('، ') + '). اشحن رصيدهم الأول.'
            : 'اختار طالب واحد على الأقل' }, 400);
        }
      }
      let room;
      if (mode === 'group') room = `okasha-lesson-${lessonId}`;
      else {
        const st = await db.prepare('SELECT code FROM students WHERE id=?').bind(ids[0]).first();
        room = `okasha-live-${st.code}`;
      }
      const info = await db.prepare("INSERT INTO sessions (mode, lesson_id, room, started_at, status) VALUES (?,?,?,?,'active')")
        .bind(mode, lessonId, room, nowMs()).run();
      const sid = info.meta.last_row_id;
      for (const id of ids) {
        await db.prepare('INSERT INTO session_participants (session_id, student_id) VALUES (?,?)').bind(sid, id).run();
      }
      return json({ ok: true, id: sid, room_url: `https://meet.jit.si/${room}` });
    }

    if (p === '/api/teacher/session/stop' && m === 'POST') {
      const s = await activeSession(env);
      if (!s) return json({ error: 'مفيش حصة شغالة' }, 400);
      await settle(env);
      await endSession(env, s.id, 'المستر قفل الحصة');
      return json({ ok: true });
    }

    return json({ error: 'مفيش المسار ده' }, 404);
  }

  if (p.startsWith('/api/student/')) {
    if (!me || me.role !== 'student') return json({ error: 'محتاج دخول الطالب' }, 403);
    if (p === '/api/student/state' && m === 'GET') {
      const st = await studentState(env, me.ref_id);
      if (!st) return json({ error: 'مفيش الطالب' }, 404);
      return json(st);
    }
    if (p === '/api/student/progress' && m === 'POST') {
      const body = await req.json().catch(() => ({}));
      const lessonId = String(body.lesson_id || '').slice(0, 60);
      if (!lessonId) return json({ error: 'مفيش الدرس' }, 400);
      const score = Number.isFinite(+body.score) ? Math.max(0, Math.min(100, Math.round(+body.score))) : null;
      await db.prepare(`INSERT INTO progress (student_id, lesson_id, score, done_at) VALUES (?,?,?,?)
                        ON CONFLICT(student_id, lesson_id) DO UPDATE SET score=excluded.score, done_at=excluded.done_at`)
        .bind(me.ref_id, lessonId, score, nowMs()).run();
      return json({ ok: true });
    }
    return json({ error: 'مفيش المسار ده' }, 404);
  }

  return json({ error: 'مفيش المسار ده' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await api(request, env, url);
      } catch (e) {
        return json({ error: 'خطأ في السيرفر', detail: String(e && e.message || e) }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(settle(env).catch(() => null));
  }
};
