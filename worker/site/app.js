/* منطق المنصة — بدون أي مكتبات خارجية */

const RATE = 6;           /* سعر الدقيقة بالجنيه لطلبة مصر */
const RATE_SAR = 1;       /* سعر الدقيقة بالريال لطلبة الخليج */
const HOUR_SAR = 60;      /* سعر الساعة بالريال لطلبة الخليج */
const STATE_KEY = 'okasha_platform_v1';

function $(sel, root){ return (root || document).querySelector(sel); }
function $all(sel, root){ return Array.from((root || document).querySelectorAll(sel)); }
function egp(n){ return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 1 }).format(n) + ' ج.م'; }
function arNum(x){ return String(x).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]); }

function loadState(){
  let s = { code:null, studentId:null, teacherLogged:false, session:null, done:[],
            students:[
              { id:'s1', name:'أدهم', code:'OK-1A', balance:54, minutes:0, active:true },
              { id:'s2', name:'مها', code:'OK-2B', balance:30, minutes:0, active:true },
              { id:'s3', name:'سارة', code:'OK-3A', balance:0, minutes:0, active:true }
            ],
            wallet:{ balance:54, teacher:0, minutes:0, log:[] } };
  try{
    const raw = localStorage.getItem(STATE_KEY);
    if(raw){ s = Object.assign(s, JSON.parse(raw)); }
  }catch(e){}
  if(!s.wallet) s.wallet = { balance:54, teacher:0, minutes:0, log:[] };
  if(!s.students) s.students = [];
  return s;
}
function saveState(s){
  try{ localStorage.setItem(STATE_KEY, JSON.stringify(s)); }catch(e){}
}
let STATE = loadState();

function levelById(id){ return LEVELS.find(l => l.id === id) || LEVELS[0]; }
function lessonById(id){ return LESSONS.find(l => l.id === id); }
function lessonsOf(levelId){ return LESSONS.filter(l => l.level === levelId); }
function isUnlocked(){ return !!STATE.code; }

/* ===== الهيدر: تحديد اللينك النشط ===== */
function markNav(){
  const path = location.pathname.split('/').pop() || 'index.html';
  $all('.nav a').forEach(a => {
    const href = a.getAttribute('href') || '';
    if(href.split('#')[0] === path) a.classList.add('active');
  });

  /* قائمة الموبايل */
  const head = $('.head-inner');
  const nav = $('.nav');
  if(head && nav && !$('#nav-toggle')){
    const btn = document.createElement('button');
    btn.id = 'nav-toggle';
    btn.className = 'nav-toggle';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'القائمة');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span></span><span></span><span></span>';
    btn.onclick = () => {
      const open = nav.classList.toggle('open');
      btn.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    nav.addEventListener('click', (e) => {
      if(e.target.tagName === 'A'){ nav.classList.remove('open'); btn.classList.remove('is-open'); btn.setAttribute('aria-expanded','false'); }
    });
    head.insertBefore(btn, head.firstChild);
  }
}

/* ===== الصفحة الرئيسية ===== */
function renderHomeLevels(){
  const box = $('#levels');
  if(!box) return;
  box.innerHTML = STAGES.map(st => {
    const cards = LEVELS.filter(l => l.stage === st.id).map(l => {
      const n = lessonsOf(l.id).length;
      return `<a class="level-card" href="lessons.html?level=${l.id}">
        <div class="ico">${l.icon}</div>
        <strong>${l.name}</strong>
        <span>${l.desc}</span>
        <div class="arrow">${n ? arNum(n) + ' دروس متاحة ←' : 'قريبًا ←'}</div>
      </a>`;
    }).join('');
    return `<div class="stage-block">
      <div class="stage-head"><span class="stage-ico">${st.icon}</span><h3>${st.name}</h3><span class="stage-desc">${st.desc}</span></div>
      <div class="level-grid">${cards}</div>
    </div>`;
  }).join('');
}

/* ===== صفحة الدروس ===== */
function renderLessonsPage(){
  const grid = $('#lesson-grid');
  if(!grid) return;
  const params = new URLSearchParams(location.search);
  let active = params.get('level') || 'all';

  const chips = $('#chips');
  let chipHtml = `<button class="chip ${active === 'all' ? 'active' : ''}" data-level="all">كل المستويات</button>`;
  STAGES.forEach(st => {
    chipHtml += `<span class="chip-label">${st.short}</span>`;
    LEVELS.filter(l => l.stage === st.id).forEach(l => {
      chipHtml += `<button class="chip ${active === l.id ? 'active' : ''}" data-level="${l.id}">${l.short}</button>`;
    });
  });
  chips.innerHTML = chipHtml;

  function draw(){
    const list = active === 'all' ? LESSONS : lessonsOf(active);
    grid.innerHTML = list.map(l => {
      const lv = levelById(l.level);
      const done = STATE.done.includes(l.id);
      return `<a class="lesson-card" href="lesson.html?id=${l.id}">
        <div class="lc-top">
          <span class="pill">${lv.name}</span>
          ${done ? '<span class="pill done-badge">خلصته ✓</span>' : (isUnlocked() ? '' : '<span class="pill accent">مقفول</span>')}
        </div>
        <h3>${l.title}</h3>
        <p>${l.summary}</p>
        <div class="lc-meta"><span>⏱ ${arNum(l.minutes)} دقيقة</span><span>🎯 ${arNum(l.quiz.length)} أسئلة تدريب</span></div>
        <div class="lc-go">افتح الدرس ←</div>
      </a>`;
    }).join('') || '<p class="muted">مفيش دروس في المستوى ده لسه.</p>';
  }

  chips.onclick = (e) => {
    const b = e.target.closest('.chip');
    if(!b) return;
    active = b.dataset.level;
    $all('.chip', chips).forEach(c => c.classList.toggle('active', c === b));
    draw();
    history.replaceState(null, '', active === 'all' ? 'lessons.html' : 'lessons.html?level=' + active);
  };
  draw();
}

/* ===== صفحة الدرس ===== */
function renderLessonPage(){
  const root = $('#lesson-root');
  if(!root) return;
  const id = new URLSearchParams(location.search).get('id');
  const lesson = lessonById(id) || LESSONS[0];
  const lv = levelById(lesson.level);
  const idx = LESSONS.indexOf(lesson);
  const prev = LESSONS[idx - 1], next = LESSONS[idx + 1];

  document.title = lesson.title + ' | مصطفى عكاشة';

  const videoBlock = lesson.video
    ? (lesson.video.includes('youtu')
        ? `<iframe src="https://www.youtube.com/embed/${youtubeId(lesson.video)}" title="${lesson.title}" allowfullscreen></iframe>`
        : `<video controls style="width:100%;height:100%"><source src="${lesson.video}"></video>`)
    : `<div class="video-empty">
         <div class="play-dot"><span></span></div>
         <b>فيديو الشرح هيتحط هنا</b>
         <small>المستر بيرفع اللينك من لوحة التحكم — يوتيوب (غير مدرج) أو ملف فيديو.</small>
       </div>`;

  const body = `
    <div class="crumbs"><a href="index.html">الرئيسية</a> ‹ <a href="lessons.html?level=${lesson.level}">${lv.name}</a> ‹ <span>${lesson.title}</span></div>
    <div class="lesson-head">
      <span class="pill">${lv.name}</span>
      <h1>${lesson.title}</h1>
      <p class="muted">${lesson.summary}</p>
    </div>
    <div class="lesson-layout">
      <div>
        <div class="video-shell">${videoBlock}</div>
        <div class="card" style="margin-top:18px">
          <h2>ملاحظات الدرس</h2>
          <ul class="notes">${lesson.notes.map(n => `<li>${n}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <h2>تدريب سريع</h2>
          <div id="quiz"></div>
          <div class="quiz-result" id="quiz-result"></div>
        </div>
      </div>
      <aside>
        <div class="card side-card">
          <h2>تفاصيل الدرس</h2>
          <ul class="side-list">
            <li><span>المستوى</span><b>${lv.name}</b></li>
            <li><span>مدة الفيديو</span><b>${arNum(lesson.minutes)} دقيقة</b></li>
            <li><span>سعر الدقيقة</span><b>${egp(RATE)}</b></li>
            <li><span>تكلفة الحصة</span><b>${egp(lesson.minutes * RATE)}</b></li>
          </ul>
          <a class="btn btn-primary" style="width:100%;margin-top:16px" href="wallet.html">ابدأ حصة بالدقيقة</a>
          <p class="small muted" style="margin:12px 0 0">الحصة بتتحسب بالدقيقة من رصيد المحفظة، والمعلم بيستلم نفس الدقايق في رصيده.</p>
        </div>
        <div class="card" style="margin-top:18px">
          <h2>دروس تانية</h2>
          <ul class="side-list">
            ${prev ? `<li><a href="lesson.html?id=${prev.id}">→ ${prev.title}</a></li>` : ''}
            ${next ? `<li><a href="lesson.html?id=${next.id}">← ${next.title}</a></li>` : ''}
            <li><a href="lessons.html">كل الدروس</a></li>
          </ul>
        </div>
      </aside>
    </div>`;

  root.innerHTML = body;

  /* لو في حصة مجموعة شغالة على الدرس ده، الطالب يقدر ينضم من هنا */
  const gs = STATE.session;
  if(gs && gs.active && gs.mode === 'group' && gs.lessonId === lesson.id){
    const side = $('.side-card', root);
    if(side){
      const box = document.createElement('div');
      box.className = 'live-banner';
      box.innerHTML = `<b>🔴 حصة مجموعة شغالة على الدرس ده</b>
        <div class="small">المستر فتح غرفة الدرس — تقدر تنضم دلوقتي.</div>
        <a class="btn btn-accent btn-sm" href="${roomFor(gs)}" target="_blank" rel="noopener">انضم لغرفة الدرس</a>`;
      side.insertBefore(box, side.firstChild);
    }
  }

  /* الكويز */
  const quizBox = $('#quiz');
  let answered = 0, correct = 0;
  quizBox.innerHTML = lesson.quiz.map((q, qi) => `
    <div class="quiz-q" data-q="${qi}">
      <b>${qi + 1}. ${q.q}</b>
      <div class="opts">
        ${q.options.map((o, oi) => `<button class="opt" data-q="${qi}" data-o="${oi}">${o}</button>`).join('')}
      </div>
    </div>`).join('');

  quizBox.onclick = (e) => {
    const btn = e.target.closest('.opt');
    if(!btn || btn.disabled) return;
    const qi = +btn.dataset.q, oi = +btn.dataset.o;
    const q = lesson.quiz[qi];
    $all('.opt', btn.closest('.quiz-q')).forEach(b => { b.disabled = true; });
    if(oi === q.answer){ btn.classList.add('ok'); correct++; }
    else {
      btn.classList.add('no');
      $all('.opt', btn.closest('.quiz-q'))[q.answer].classList.add('ok');
    }
    answered++;
    const res = $('#quiz-result');
    res.textContent = `جاوبت ${answered} من ${lesson.quiz.length} — صح ${correct}`;
    res.classList.toggle('bad', correct < answered);
    if(answered === lesson.quiz.length && !STATE.done.includes(lesson.id)){
      STATE.done.push(lesson.id); saveState(STATE);
      const score = Math.round((correct / lesson.quiz.length) * 100);
      if(STATE.code){ api('/student/progress', { method:'POST', body: JSON.stringify({ lesson_id: lesson.id, score: score }) }); }
      res.textContent += ' — الدرس اتسجل في تقدمك ✓';
    }
  };

  /* القفل */
  if(!isUnlocked()) showLock(lesson);
}

function youtubeId(url){
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/)([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : '';
}

function showLock(lesson){
  const shell = $('.video-shell');
  const notes = $all('.card')[0];
  const quiz = $all('.card')[1];
  [shell, notes, quiz].forEach(n => { if(n) n.style.display = 'none'; });
  const lock = document.createElement('div');
  lock.className = 'lock';
  lock.style.marginTop = '18px';
  lock.innerHTML = `
    <div class="lock-ico">🔒</div>
    <h2>افتح الدرس بكود الطالب</h2>
    <p>الشرح والملاحظات والتدريب بيفتحوا بكود بسيط بتاخده من المستر — من غير إيميل ولا بيانات.</p>
    <form class="code-form" id="lesson-code-form">
      <input type="text" id="lesson-code" placeholder="اكتب الكود" autocomplete="off">
      <button class="btn btn-primary" type="submit">افتح الدرس</button>
    </form>
    <div class="form-msg" id="lesson-code-msg"></div>
    <div class="hint">للتجربة: <b>DEMO123</b></div>`;
  shell.parentNode.insertBefore(lock, shell);
  $('#lesson-code-form').onsubmit = (e) => {
    e.preventDefault();
    const code = ($('#lesson-code').value || '').trim().toUpperCase();
    if(CODES[code]){
      STATE.code = code; saveState(STATE);
      location.reload();
    } else {
      const msg = $('#lesson-code-msg');
      msg.textContent = 'الكود مش صح — راجع المستر.';
      msg.classList.add('err');
    }
  };
}

/* ===== تسجيل الدخول ===== */
function initLogin(){
  const form = $('#login-form');
  if(!form) return;
  form.onsubmit = (e) => {
    e.preventDefault();
    const code = ($('#code').value || '').trim().toUpperCase();
    const msg = $('#login-msg');
    const st = (STATE.students || []).find(x => x.code === code);
    if(st && !st.active){
      msg.textContent = 'الكود ده موقوف — كلّم المستر.';
      msg.classList.add('err');
      return;
    }
    if(st){ STATE.studentId = st.id; }
    if(CODES[code] || st){
      STATE.code = code; saveState(STATE);
      msg.textContent = 'تمام — الكود اشتغل، جاري التحويل…';
      setTimeout(() => location.href = 'lessons.html', 600);
    } else {
      msg.textContent = 'الكود مش موجود. كلّم المستر يبعتلك كودك.';
      msg.classList.add('err');
    }
  };
  if(isUnlocked()){
    $('#session-note').innerHTML = `انت داخل بكود <b>${STATE.code}</b> — <a href="#" id="logout">خروج</a>`;
    $('#logout').onclick = (e) => { e.preventDefault(); STATE.code = null; saveState(STATE); location.reload(); };
  }
}

/* ===== الاتصال بالسيرفر ===== */
async function api(path, opts){
  const o = Object.assign({ credentials: 'same-origin', headers: { 'content-type': 'application/json' } }, opts || {});
  let res;
  try {
    res = await fetch('/api' + path, o);
  } catch(e){
    return { ok: false, status: 0, data: { error: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.' } };
  }
  let data = {};
  try { data = await res.json(); } catch(e){}
  if(!res.ok && !data.error) data.error = 'حصلت مشكلة في السيرفر — جرّب تاني بعد شوية.';
  return { ok: res.ok, status: res.status, data: data || {} };
}
const CLOCK = { offset: 0 };
function serverNow(){ return Date.now() + CLOCK.offset; }
function syncClock(serverMs){ if(serverMs) CLOCK.offset = serverMs - Date.now(); }
function pad2(n){ return String(n).padStart(2, '0'); }
function mmss(ms){ const t = Math.max(0, Math.floor(ms / 1000)); return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60); }
function hhmm(ts){ try { return new Date(ts).toLocaleTimeString('ar-EG', { hour:'2-digit', minute:'2-digit' }); } catch(e){ return ''; } }

async function bootAuth(){
  try{
    const r = await api('/me?role=student');
    if(r.ok && r.data.role === 'student' && r.data.state){
      STATE.code = r.data.state.student.code;
      STATE.studentName = r.data.state.student.name;
      syncClock(r.data.state.now);
    }
  }catch(e){}
}

/* ===== دخول الطالب ===== */
function initLogin(){
  const form = $('#login-form');
  if(!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const code = ($('#code').value || '').trim().toUpperCase();
    const msg = $('#login-msg');
    msg.classList.remove('err');
    if(!code){ msg.textContent = 'اكتب الكود الأول.'; msg.classList.add('err'); return; }
    msg.textContent = 'بنتأكد من الكود…';
    const r = await api('/student/login', { method:'POST', body: JSON.stringify({ code: code }) });
    if(r.ok){
      msg.textContent = 'تمام — جاري التحويل…';
      setTimeout(() => { location.href = 'wallet.html'; }, 500);
    } else {
      msg.textContent = r.data.error || 'الكود مش صح.';
      msg.classList.add('err');
    }
  };
}

/* ===== المحفظة (أرصدة على السيرفر) ===== */
function initWallet(){
  const box = $('#wallet');
  if(!box) return;
  let state = null;

  function render(){
    const who = $('#wallet-who');
    if(!state){
      $('#student-balance').textContent = '—';
      $('#student-mins').textContent = '';
      if(who) who.innerHTML = 'انت مش داخل بكود — <a href="login.html" style="color:var(--brand);font-weight:700">ادخل بكودك</a>';
      const p = $('#session-panel');
      if(p) p.innerHTML = '<div class="live-off"><b>ادخل بكودك الأول</b><div class="small muted">المستر بيديك كود، والكود بيفتح محفظتك وحصصك.</div></div>';
      const l = $('#log'); if(l) l.innerHTML = '';
      return;
    }
    $('#student-balance').textContent = state.balance_egp + ' ج.م';
    $('#student-mins').textContent = arNum(state.minutes_left) + ' دقيقة متبقية';
    if(who) who.innerHTML = 'محفظة ' + state.student.name + ' — ' + state.student.code + ' · <a href="#" id="logout-link" style="color:var(--brand);font-weight:700">خروج</a>';
    const out = $('#logout-link');
    if(out) out.onclick = async (e) => { e.preventDefault(); await api('/logout', { method:'POST' }); location.href = 'index.html'; };

    const s = state.session;
    const panel = $('#session-panel');
    if(panel){
      if(s){
        panel.innerHTML = `
          <div class="live-on">
            <div class="live-dot"></div>
            <div>
              <b>${s.mode === 'group' ? 'حصة مجموعة' : 'حصة فردية'} شغالة</b>
              <div class="small">الوقت بيتحسب على السيرفر من لحظة بدء المستر — بيتخصم من رصيدك بالدقيقة.</div>
            </div>
          </div>
          <div class="live-row">
            <div class="timer-box" id="live-timer">${mmss(serverNow() - s.started_at)}</div>
            <a class="btn btn-primary" href="${s.room_url}" target="_blank" rel="noopener">انضمام للحصة</a>
          </div>
          <p class="small muted" style="margin:10px 0 0">لو الغرفة مفتحتش، المستر يفتحها الأول. باقي لك ${arNum(state.minutes_left)} دقيقة.</p>`;
      } else {
        panel.innerHTML = '<div class="live-off"><b>مفيش حصة شغالة دلوقتي</b><div class="small muted">المستر هو اللي بيبدأ الحصة، وأول ما تبدأ هتلاقي هنا زرار «انضمام للحصة».</div></div>';
      }
    }
    const log = $('#log');
    if(log){
      log.innerHTML = (state.ledger && state.ledger.length)
        ? state.ledger.map(l => {
            const amount = (l.amount_piastres / 100);
            const sign = amount > 0 ? '+' : '';
            return `<li><span>${hhmm(l.created_at)}</span><b>${l.note || l.kind} ${sign}${amount} ج.م</b></li>`;
          }).join('')
        : '<li><span>—</span><b class="muted">مفيش عمليات لسه</b></li>';
    }
  }

  async function refresh(){
    const r = await api('/me?role=student');
    if(r.ok && r.data.role === 'student' && r.data.state){
      state = r.data.state;
      syncClock(state.now);
      render();
    } else if(state !== null || !$('#session-panel').innerHTML){
      state = null; render();
    }
  }

  setInterval(() => {
    const t = $('#live-timer');
    if(t && state && state.session) t.textContent = mmss(serverNow() - state.session.started_at);
  }, 1000);
  setInterval(refresh, 10000);
  refresh();
}

/* ===== لوحة المستر ===== */
function initTeacher(){
  const app = $('#teacher-app');
  if(!app) return;
  const loginBox = $('#teacher-login');
  const msg = $('#student-msg');
  var mode = 'solo';
  let data = null;
  let pollTimer = null;

  function show(){ loginBox.style.display = 'none'; app.style.display = 'block'; refresh(); }
  async function boot(){ const r = await api('/me?role=teacher'); if(r.ok && r.data.role === 'teacher') show(); }
  boot();

  $('#teacher-form').onsubmit = async (e) => {
    e.preventDefault();
    const pass = ($('#teacher-pass').value || '');
    const m = $('#teacher-msg');
    m.classList.remove('err');
    m.textContent = 'بنتأكد…';
    const r = await api('/teacher/login', { method:'POST', body: JSON.stringify({ password: pass }) });
    if(r.ok){ m.textContent = ''; show(); }
    else { m.textContent = r.data.error || 'الباسورد مش صح.'; m.classList.add('err'); }
  };

  function drawTable(){
    const sts = data.students || [];
    $('#stat-students').textContent = arNum(sts.length);
    $('#stat-minutes').textContent = arNum(data.teacher.minutes);
    $('#stat-balance').textContent = data.teacher.balance_egp + ' ج.م';
    $('#stat-lessons').textContent = arNum(LESSONS.length);
    $('#students-table').innerHTML = `
      <thead><tr><th>الطالب</th><th>الكود</th><th>الرصيد</th><th>الدقايق</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${sts.map(s => `<tr>
        <td data-label="الطالب"><b>${s.name}</b></td>
        <td data-label="الكود"><code>${s.code}</code></td>
        <td data-label="الرصيد">${s.balance_egp} ج.م</td>
        <td data-label="الدقايق">${arNum(s.minutes)}</td>
        <td data-label="الحالة">${s.active ? 'نشط' : 'موقوف'}</td>
        <td data-label="" class="row-actions">
          <button class="mini" data-topup-student="${s.id}">+٣٠</button>
          <button class="mini" data-copy="${s.code}">نسخ</button>
          <button class="mini" data-toggle="${s.id}">${s.active ? 'إيقاف' : 'تشغيل'}</button>
          <button class="mini" data-del="${s.id}" data-name="${s.name}">حذف</button>
        </td></tr>`).join('') || '<tr><td colspan="6" class="muted">مفيش طلبة لسه — ضيف أول طالب.</td></tr>'}</tbody>`;

    const sel = $('#session-student');
    if(sel){
      const cur = sel.value;
      sel.innerHTML = sts.map(s => `<option value="${s.id}">${s.name} — ${s.code}</option>`).join('');
      if(cur) sel.value = cur;
    }
    const selL = $('#session-lesson');
    if(selL && !selL.options.length){
      selL.innerHTML = LESSONS.map(l => `<option value="${l.id}">${levelById(l.level).short} — ${l.title}</option>`).join('');
    }
    const gbox = $('#group-students');
    if(gbox){
      const checked = $all('input', gbox).filter(i => i.checked).map(i => i.value);
      gbox.innerHTML = sts.length
        ? sts.map(x => `<label><input type="checkbox" value="${x.id}" ${checked.includes(x.id) ? 'checked' : ''}> ${x.name} — ${x.code}</label>`).join('')
        : '<span class="small muted">مفيش طلبة لسه.</span>';
    }
    const tl = $('#teacher-log');
    if(tl){
      tl.innerHTML = (data.log && data.log.length)
        ? data.log.slice(0, 10).map(l => `<li><span>${hhmm(l.at)}</span><b>${l.note || l.kind}${l.student ? ' — ' + l.student : ''}</b></li>`).join('')
        : '<li><span>—</span><b class="muted">مفيش عمليات لسه</b></li>';
    }
  }

  function roomBox(s, chargedTotal){
    const list = s.participants || [];
    const share = 'https://wa.me/?text=' + encodeURIComponent('غرفة الحصة: ' + s.room_url);
    const rest = list.map(x => x.name + ': ' + arNum(x.minutes_left) + ' دقيقة باقية').join(' · ');
    return `
      <div class="room-box">
        <b>غرفة ${s.mode === 'group' ? 'الدرس (مجموعة)' : 'الطالب (فردي)'}</b>
        <a class="room-link" href="${s.room_url}" target="_blank" rel="noopener">${s.room_url.replace('https://','')}</a>
        <div class="room-actions">
          <button class="mini" data-copy-room="${s.room_url}">انسخ اللينك</button>
          <a class="mini" href="${share}" target="_blank" rel="noopener">ابعته واتساب</a>
          <a class="mini" href="${s.room_url}" target="_blank" rel="noopener">افتح الغرفة</a>
        </div>
      </div>
      <div class="small muted" style="margin-top:8px">${chargedTotal != null ? 'اتحسب ' + arNum(chargedTotal) + ' دقيقة إجمالي — ' : ''}${rest}</div>`;
  }

  function drawLive(){
    const s = data.session;
    const startBtn = $('#session-start'), stopBtn = $('#session-stop');
    if(!startBtn) return;
    const sum = $('#session-summary');
    if(s){
      startBtn.disabled = true; stopBtn.disabled = false;
      const total = (s.participants || []).reduce((a, x) => a + x.minutes_charged, 0);
      $('#session-note').textContent = (s.mode === 'group' ? 'حصة مجموعة' : 'حصة فردية') + ' شغالة — العداد على السيرفر من لحظة البدء.';
      if(sum) sum.innerHTML = roomBox(s, total);
    } else {
      const none = !(data.students && data.students.length);
      startBtn.disabled = none; stopBtn.disabled = true;
      if(sum) sum.innerHTML = '';
      if(none){
        const note = $('#session-note');
        if(note) note.innerHTML = 'لسه مفيش طلبة. <b>ضيف طالب الأول</b> من كارت «الطلبة والأكواد» تحت، واشحن رصيده، وبعدين ابدأ الحصة.';
      } else {
        setModeNote();
      }
    }
  }

  function setModeNote(){
    const note = $('#session-note');
    if(!note || (data && data.session)) return;
    note.textContent = mode === 'solo'
      ? 'اختار طالب واضغط «ابدأ الحصة». كل دقيقة بتتخصم من رصيده وتتسجل في رصيدك.'
      : 'اختار الدرس والطلبة اللي في المجموعة، واضغط «ابدأ الحصة». كل طالب في المجموعة بيتحسب بالدقيقة.';
  }
  function setMode(m){
    mode = m;
    $all('#mode-seg .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    const sf = $('#solo-fields'), gf = $('#group-fields');
    if(sf) sf.style.display = m === 'solo' ? '' : 'none';
    if(gf) gf.style.display = m === 'group' ? '' : 'none';
    setModeNote();
  }
  $all('#mode-seg .seg-btn').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });

  let lastSessionId = null;
  async function refresh(){
    const r = await api('/teacher/overview');
    if(!r.ok){ if(r.status === 403){ loginBox.style.display='block'; app.style.display='none'; } return; }
    const hadSession = lastSessionId;
    data = r.data;
    if(data.session) lastSessionId = data.session.id;
    else if(hadSession){
      lastSessionId = null;
      const note = $('#session-note');
      if(note) note.textContent = 'الحصة اتقفلت — يا إما المستر قفلها، يا إما رصيد الطالب خلص.';
    }
    syncClock(data.now);
    drawTable();
    drawLive();
    if(data.session){
      if(!pollTimer) pollTimer = setInterval(refresh, 8000);
    } else if(pollTimer){ clearInterval(pollTimer); pollTimer = null; }
  }

  setInterval(() => {
    const t = $('#session-timer');
    if(t && data && data.session) t.textContent = mmss(serverNow() - data.session.started_at);
  }, 1000);

  document.addEventListener('click', async (e) => {
    const copyRoom = e.target.closest('[data-copy-room]');
    if(copyRoom){
      if(navigator.clipboard) navigator.clipboard.writeText(copyRoom.dataset.copyRoom);
      const old = copyRoom.textContent;
      copyRoom.textContent = 'اتنسخ ✓';
      setTimeout(() => { copyRoom.textContent = old; }, 1800);
    }
  });

  $('#add-student').onclick = async () => {
    const name = ($('#new-name').value || '').trim();
    msg.classList.remove('err');
    if(!name){ msg.textContent = 'اكتب اسم الطالب الأول.'; msg.classList.add('err'); return; }
    const r = await api('/teacher/students', { method:'POST', body: JSON.stringify({ name: name }) });
    if(r.ok){ $('#new-name').value = ''; msg.textContent = 'تم — كود ' + r.data.name + ': ' + r.data.code; refresh(); }
    else { msg.textContent = r.data.error || 'حصلت مشكلة.'; msg.classList.add('err'); }
  };

  $('#students-table').onclick = async (e) => {
    const t = e.target;
    if(t.dataset.topupStudent){
      const r = await api('/teacher/students/' + t.dataset.topupStudent + '/topup', { method:'POST', body: JSON.stringify({ amount_egp: 30 }) });
      msg.classList.toggle('err', !r.ok);
      msg.textContent = r.ok ? 'اتشحن ٣٠ ج.م' : (r.data.error || 'مشكلة في الشحن');
      refresh();
    } else if(t.dataset.toggle){
      const r = await api('/teacher/students/' + t.dataset.toggle + '/toggle', { method:'POST' });
      if(r.ok) refresh();
    } else if(t.dataset.del){
      if(!confirm('تحذف الطالب ' + t.dataset.name + '؟ رصيده وسجله هيتمسحوا.')) return;
      const r = await api('/teacher/students/' + t.dataset.del, { method:'DELETE' });
      msg.classList.toggle('err', !r.ok);
      msg.textContent = r.ok ? 'الطالب اتمسح.' : (r.data.error || 'مش قادر أمسح.');
      refresh();
    } else if(t.dataset.copy){
      if(navigator.clipboard) navigator.clipboard.writeText(t.dataset.copy);
      msg.classList.remove('err'); msg.textContent = 'الكود: ' + t.dataset.copy;
    }
  };

  $('#session-start').onclick = async () => {
    const note = $('#session-note');
    let body;
    if(mode === 'group'){
      const lessonId = $('#session-lesson').value;
      const ids = $all('#group-students input[type=checkbox]').filter(i => i.checked).map(i => Number(i.value));
      if(!ids.length){ note.textContent = 'اختار طالب واحد على الأقل للمجموعة.'; return; }
      body = { mode: 'group', lesson_id: lessonId, student_ids: ids };
    } else {
      const sid = $('#session-student').value;
      if(!sid){ note.textContent = 'مفيش طالب مختار — ضيف طالب من كارت «الطلبة والأكواد» الأول.'; return; }
      const st = (data.students || []).find(x => String(x.id) === String(sid));
      if(st && st.minutes < 1){
        note.innerHTML = 'رصيد <b>' + st.name + '</b> مش كفاية لدقيقة (' + st.balance_egp + ' ج.م). اضغط <b>+٣٠</b> جنبه في كارت الطلبة، وبعدين ابدأ الحصة.';
        return;
      }
      body = { mode: 'solo', student_id: Number(sid) };
    }
    note.textContent = 'بجهز الحصة…';
    const r = await api('/teacher/session/start', { method:'POST', body: JSON.stringify(body) });
    if(!r.ok){ note.textContent = r.data.error || 'مش قادر أبدأ الحصة — جرّب تاني.'; return; }
    refresh();
  };

  $('#session-stop').onclick = async () => {
    const r = await api('/teacher/session/stop', { method:'POST' });
    if(r.ok){ $('#session-note').textContent = 'الحصة اتقفلت. الدقايق الكاملة بس هي اللي اتحسبت.'; refresh(); }
    else $('#session-note').textContent = r.data.error || 'مشكلة في القفل.';
  };
}

/* ===== تشغيل ===== */
document.addEventListener('DOMContentLoaded', async () => {
  markNav();
  await bootAuth();
  renderHomeLevels();
  renderLessonsPage();
  renderLessonPage();
  initLogin();
  initWallet();
  initTeacher();
});
