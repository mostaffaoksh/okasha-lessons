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

/* ===== المحفظة والحساب بالدقيقة ===== */
let timer = null, seconds = 0;

function currentStudent(){
  return (STATE.students || []).find(s => s.id === STATE.studentId) || null;
}
function walletView(){
  const st = currentStudent();
  if(st) return {
    get balance(){ return st.balance; },
    set balance(v){ st.balance = v; },
    get minutes(){ return st.minutes; },
    set minutes(v){ st.minutes = v; }
  };
  return {
    get balance(){ return STATE.wallet.balance; },
    set balance(v){ STATE.wallet.balance = v; },
    get minutes(){ return STATE.wallet.minutes; },
    set minutes(v){ STATE.wallet.minutes = v; }
  };
}
function pad2(n){ return String(n).padStart(2, '0'); }
function nowTime(){ return new Date().toLocaleTimeString('ar-EG', { hour:'2-digit', minute:'2-digit' }); }
function mmss(ms){ const t = Math.max(0, Math.floor(ms / 1000)); return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60); }

/* الحصص: غرفة للطالب في الحصة الفردية، وغرفة للدرس في حصة المجموعة */
function sessionStudents(s){
  if(!s) return [];
  const sts = STATE.students || [];
  if(s.mode === 'group') return (s.studentIds || []).map(id => sts.find(x => x.id === id)).filter(Boolean);
  const st = sts.find(x => x.id === s.studentId);
  return st ? [st] : [];
}
function roomFor(s){
  if(!s) return '';
  if(s.mode === 'group') return 'https://meet.jit.si/okasha-lesson-' + s.lessonId;
  const st = (STATE.students || []).find(x => x.id === s.studentId);
  return st ? 'https://meet.jit.si/okasha-live-' + st.code : '';
}
function sessionLabel(s){
  if(!s) return '';
  if(s.mode === 'group'){
    const l = lessonById(s.lessonId);
    return 'حصة مجموعة' + (l ? ' — ' + l.title : '');
  }
  const st = (STATE.students || []).find(x => x.id === s.studentId);
  return 'حصة فردية' + (st ? ' — ' + st.name : '');
}

/* الحصة بتبدأ من المستر، والوقت بيتحسب من لحظة البدء على رصيد كل طالب في الحصة */
function syncSession(){
  const s = STATE.session;
  if(!s || !s.active) return null;
  /* حصة سايبة مفتوحة أكتر من ٤ ساعات بتتقفل لوحدها بدل ما تفضل بتخصم */
  if(Date.now() - s.startedAt > 4 * 60 * 60 * 1000){
    s.active = false; s.endedAt = Date.now();
    STATE.wallet.log.unshift({ time: nowTime(), text: 'حصة قديمة اتقفلت لوحدها (أكتر من ٤ ساعات)' });
    saveState(STATE);
    return null;
  }
  if(!s.mode) s.mode = 'solo';
  if(!s.chargedBy){ s.chargedBy = {}; if(s.studentId && s.charged) s.chargedBy[s.studentId] = s.charged; }
  const list = sessionStudents(s);
  if(!list.length){ s.active = false; return null; }

  const elapsedMin = Math.floor((Date.now() - s.startedAt) / 60000);
  let changed = false;
  list.forEach(st => {
    let due = elapsedMin - (s.chargedBy[st.id] || 0);
    while(due > 0 && st.balance >= RATE){
      st.balance -= RATE;
      st.minutes += 1;
      STATE.wallet.teacher += RATE;
      STATE.wallet.minutes += 1;
      s.chargedBy[st.id] = (s.chargedBy[st.id] || 0) + 1;
      due--; changed = true;
    }
    if(st.balance < RATE && !(s.out && s.out[st.id])){
      s.out = s.out || {};
      s.out[st.id] = true;
      changed = true;
      STATE.wallet.log.unshift({ time: nowTime(), text: 'رصيد ' + st.name + ' خلص — خرج من الحصة' });
    }
  });
  const alive = list.filter(st => st.balance >= RATE);
  if(!alive.length){ s.active = false; s.endedAt = Date.now(); changed = true; }
  if(changed) saveState(STATE);
  const charged = Object.keys(s.chargedBy).reduce((a, k) => a + s.chargedBy[k], 0);
  return { students: list, session: s, elapsedMin: elapsedMin, charged: charged, active: s.active };
}

function initWallet(){
  const box = $('#wallet');
  if(!box) return;

  function draw(){
    const view = walletView();
    const st = currentStudent();
    $('#student-balance').textContent = egp(view.balance);
    $('#student-mins').textContent = arNum(Math.floor(view.balance / RATE)) + ' دقيقة متبقية';
    $('#rate').textContent = egp(RATE);

    const who = $('#wallet-who');
    if(who) who.textContent = st ? ('محفظة ' + st.name + ' — ' + st.code) : 'محفظة تجريبية (مفيش طالب داخل)';

    const log = $('#log');
    if(log) log.innerHTML = STATE.wallet.log.length
      ? STATE.wallet.log.slice(0, 8).map(l => `<li><span>${l.time}</span><b>${l.text}</b></li>`).join('')
      : '<li><span>—</span><b class="muted">مفيش عمليات لسه</b></li>';

    const panel = $('#session-panel');
    if(panel){
      const live = STATE.session && STATE.session.active && st && sessionStudents(STATE.session).some(x => x.id === st.id);
      if(live){
        syncSession();
        const room = roomFor(STATE.session);
        panel.innerHTML = `
          <div class="live-on">
            <div class="live-dot"></div>
            <div>
              <b>${sessionLabel(STATE.session)} شغالة</b>
              <div class="small">الوقت بيتحسب من لحظة بدء المستر — بيتخصم من رصيدك بالدقيقة.</div>
            </div>
          </div>
          <div class="live-row">
            <div class="timer-box" id="live-timer">${mmss(Date.now() - STATE.session.startedAt)}</div>
            <a class="btn btn-primary" href="${room}" target="_blank" rel="noopener">انضمام للحصة</a>
          </div>
          <p class="small muted" style="margin:10px 0 0">لو الغرفة مفتحتش، المستر يفتحها الأول. باقي لك ${arNum(Math.floor(st.balance / RATE))} دقيقة.</p>`;
      } else {
        panel.innerHTML = `
          <div class="live-off">
            <b>مفيش حصة شغالة دلوقتي</b>
            <div class="small muted">المستر هو اللي بيبدأ الحصة، وأول ما تبدأ هتلاقي هنا زرار «انضمام للحصة».</div>
          </div>`;
      }
    }
  }

  function loop(){
    const st = currentStudent();
    const live = STATE.session && STATE.session.active && st && sessionStudents(STATE.session).some(x => x.id === st.id);
    if(live){
      const info = syncSession();
      const t = $('#live-timer');
      if(t) t.textContent = mmss(Date.now() - STATE.session.startedAt);
      if(info && !STATE.session.active){ draw(); }
      else if(info && info.charged !== (loop.last || 0)){ loop.last = info.charged; draw(); }
    }
  }
  setInterval(loop, 1000);

  $all('[data-topup]').forEach(b => {
    b.onclick = () => {
      const amount = +b.dataset.topup;
      walletView().balance = walletView().balance + amount;
      STATE.wallet.log.unshift({ time: nowTime(), text: 'شحن تجريبي +' + egp(amount) });
      saveState(STATE); draw();
      const n = $('#topup-note');
      if(n) n.textContent = 'الشحن هنا تجريبي للعرض — مفيش أي مبلغ حقيقي اتدفع.';
    };
  });

  draw();
}

/* ===== لوحة المستر ===== */
const TEACHER_PASS = 'OKASHA';

function initTeacher(){
  const app = $('#teacher-app');
  if(!app) return;
  const loginBox = $('#teacher-login');
  const msg = $('#student-msg');
  var mode = STATE.teacherMode || 'solo';
  if(STATE.session && STATE.session.active) syncSession();

  function show(){
    loginBox.style.display = 'none';
    app.style.display = 'block';
    draw();
  }

  if(STATE.teacherLogged) show();

  $('#teacher-form').onsubmit = (e) => {
    e.preventDefault();
    const v = ($('#teacher-pass').value || '').trim().toUpperCase();
    const m = $('#teacher-msg');
    if(v === TEACHER_PASS){ STATE.teacherLogged = true; saveState(STATE); show(); }
    else { m.textContent = 'الباسورد مش صح.'; m.classList.add('err'); }
  };

  function genCode(){
    let c;
    do { c = 'OK-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
    while ((STATE.students || []).some(s => s.code === c));
    return c;
  }

  function draw(){
    const sts = STATE.students || [];
    $('#stat-students').textContent = arNum(sts.length);
    $('#stat-minutes').textContent = arNum(STATE.wallet.minutes);
    $('#stat-balance').textContent = egp(STATE.wallet.teacher);
    $('#stat-lessons').textContent = arNum(LESSONS.length);

    $('#students-table').innerHTML = `
      <thead><tr><th>الطالب</th><th>الكود</th><th>الرصيد</th><th>الدقايق</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${sts.map(s => `<tr>
        <td>${s.name}</td>
        <td><code>${s.code}</code></td>
        <td>${egp(s.balance)}</td>
        <td>${arNum(s.minutes)}</td>
        <td>${s.active ? 'نشط' : 'موقوف'}</td>
        <td class="row-actions">
          <button class="mini" data-topup-student="${s.id}">+٣٠</button>
          <button class="mini" data-copy="${s.code}">نسخ</button>
          <button class="mini" data-toggle="${s.id}">${s.active ? 'إيقاف' : 'تشغيل'}</button>
        </td></tr>`).join('')}</tbody>`;

    const sel = $('#session-student');
    if(sel){
      const cur = sel.value;
      sel.innerHTML = sts.map(s => `<option value="${s.id}">${s.name} — ${s.code}</option>`).join('');
      if(cur) sel.value = cur;
    }

    const selL = $('#session-lesson');
    if(selL){
      const curL = selL.value;
      selL.innerHTML = LESSONS.map(l => `<option value="${l.id}">${levelById(l.level).short} — ${l.title}</option>`).join('');
      if(curL) selL.value = curL;
    }
    const gbox = $('#group-students');
    if(gbox){
      const checked = $all('input', gbox).filter(i => i.checked).map(i => i.value);
      gbox.innerHTML = sts.length
        ? sts.map(x => `<label><input type="checkbox" value="${x.id}" ${checked.includes(x.id) ? 'checked' : ''}> ${x.name} — ${x.code}</label>`).join('')
        : '<span class="small muted">مفيش طلبة لسه.</span>';
    }

    const tl = $('#teacher-log');
    if(tl) tl.innerHTML = STATE.wallet.log.length
      ? STATE.wallet.log.slice(0, 10).map(l => `<li><span>${l.time}</span><b>${l.text}</b></li>`).join('')
      : '<li><span>—</span><b class="muted">مفيش عمليات لسه</b></li>';

    drawLive();
  }

  function roomBoxHtml(s, chargedTotal){
    const room = roomFor(s);
    const share = 'https://wa.me/?text=' + encodeURIComponent('غرفة الحصة: ' + room);
    const list = sessionStudents(s);
    const rest = list.map(x => x.name + ': ' + arNum(Math.floor(x.balance / RATE)) + ' دقيقة باقية').join(' · ');
    return `
      <div class="room-box">
        <b>غرفة ${s.mode === 'group' ? 'الدرس (مجموعة)' : 'الطالب (فردي)'}</b>
        <a class="room-link" href="${room}" target="_blank" rel="noopener">${room.replace('https://','')}</a>
        <div class="room-actions">
          <button class="mini" data-copy-room="${room}">انسخ اللينك</button>
          <a class="mini" href="${share}" target="_blank" rel="noopener">ابعته واتساب</a>
          <a class="mini" href="${room}" target="_blank" rel="noopener">افتح الغرفة</a>
        </div>
      </div>
      <div class="small muted" style="margin-top:8px">${chargedTotal != null ? 'اتحسب ' + arNum(chargedTotal) + ' دقيقة إجمالي — ' : ''}${rest}</div>`;
  }

  function drawLive(){
    const s = STATE.session;
    const startBtn = $('#session-start'), stopBtn = $('#session-stop');
    if(!startBtn) return;
    const sum = $('#session-summary');
    if(s && s.active){
      startBtn.disabled = true; stopBtn.disabled = false;
      $('#session-note').textContent = sessionLabel(s) + ' شغالة — العداد بيعد من لحظة البدء على رصيد الطلبة.';
      if(sum) sum.innerHTML = roomBoxHtml(s);
    } else {
      startBtn.disabled = false; stopBtn.disabled = true;
      if(sum) sum.innerHTML = '';
      if(!$('#session-note').textContent) setModeNote();
    }
  }

  function setModeNote(){
    const note = $('#session-note');
    if(!note || (STATE.session && STATE.session.active)) return;
    note.textContent = mode === 'solo'
      ? 'اختار طالب واضغط «ابدأ الحصة». كل دقيقة بتتخصم من رصيده وتتسجل في رصيدك.'
      : 'اختار الدرس والطلبة اللي في المجموعة، واضغط «ابدأ الحصة». كل طالب في المجموعة بيتحسب بالدقيقة.';
  }
  function setMode(m){
    mode = m; STATE.teacherMode = m; saveState(STATE);
    $all('#mode-seg .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    const sf = $('#solo-fields'), gf = $('#group-fields');
    if(sf) sf.style.display = m === 'solo' ? '' : 'none';
    if(gf) gf.style.display = m === 'group' ? '' : 'none';
    setModeNote();
  }
  $all('#mode-seg .seg-btn').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
  setMode(mode);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy-room]');
    if(!b) return;
    if(navigator.clipboard) navigator.clipboard.writeText(b.dataset.copyRoom);
    const old = b.textContent;
    b.textContent = 'اتنسخ ✓';
    setTimeout(() => { b.textContent = old; }, 1800);
  });

  $('#add-student').onclick = () => {
    const name = ($('#new-name').value || '').trim();
    msg.classList.remove('err');
    if(!name){ msg.textContent = 'اكتب اسم الطالب الأول.'; msg.classList.add('err'); return; }
    const code = genCode();
    STATE.students.push({ id:'s' + Date.now(), name:name, code:code, balance:0, minutes:0, active:true });
    saveState(STATE);
    $('#new-name').value = '';
    msg.textContent = 'تم — كود ' + name + ': ' + code;
    draw();
  };

  $('#students-table').onclick = (e) => {
    const t = e.target;
    if(t.dataset.topupStudent){
      const s = STATE.students.find(x => x.id === t.dataset.topupStudent);
      if(s){ s.balance += 30; saveState(STATE); msg.classList.remove('err'); msg.textContent = 'شحن ٣٠ ج.م لـ ' + s.name; draw(); }
    } else if(t.dataset.toggle){
      const s = STATE.students.find(x => x.id === t.dataset.toggle);
      if(s){ s.active = !s.active; saveState(STATE); draw(); }
    } else if(t.dataset.copy){
      const c = t.dataset.copy;
      if(navigator.clipboard){ navigator.clipboard.writeText(c); }
      msg.classList.remove('err'); msg.textContent = 'الكود: ' + c;
    }
  };

  $('#session-start').onclick = () => {
    const note = $('#session-note');
    if(mode === 'group'){
      const lessonId = $('#session-lesson').value;
      const ids = $all('#group-students input[type=checkbox]').filter(i => i.checked).map(i => i.value);
      if(!ids.length){ note.textContent = 'اختار طالب واحد على الأقل للمجموعة.'; return; }
      const ok = ids.map(id => STATE.students.find(x => x.id === id)).filter(x => x && x.active && x.balance >= RATE);
      if(!ok.length){ note.textContent = 'مفيش طالب في المجموعة عنده رصيد كفاية لدقيقة.'; return; }
      STATE.session = { mode:'group', lessonId: lessonId, studentIds: ok.map(x => x.id), startedAt: Date.now(), active: true, chargedBy:{} };
    } else {
      const s = STATE.students.find(x => x.id === $('#session-student').value);
      if(!s){ note.textContent = 'مفيش طالب مختار.'; return; }
      if(!s.active){ note.textContent = 'حساب الطالب موقوف.'; return; }
      if(s.balance < RATE){ note.textContent = 'رصيد ' + s.name + ' مش كفاية لدقيقة.'; return; }
      STATE.session = { mode:'solo', studentId: s.id, startedAt: Date.now(), active: true, chargedBy:{} };
    }
    saveState(STATE);
    draw();
  };

  $('#session-stop').onclick = () => {
    if(STATE.session){ syncSession(); STATE.session.active = false; STATE.session.endedAt = Date.now(); saveState(STATE); }
    $('#session-note').textContent = 'الحصة اتقفلت. الدقايق الكاملة بس هي اللي اتحسبت.';
    draw();
  };

  let lastCharged = -1;
  setInterval(() => {
    if(!(STATE.session && STATE.session.active)) return;
    const info = syncSession();
    const t = $('#session-timer');
    if(t) t.textContent = mmss(Date.now() - STATE.session.startedAt);
    if(!STATE.session.active){
      $('#session-note').textContent = 'رصيد الطالب خلص — الحصة وقفت.';
      draw();
      return;
    }
    if(info && info.charged !== lastCharged){
      lastCharged = info.charged;
      draw();
      const sum = $('#session-summary');
      if(sum) sum.innerHTML = roomBoxHtml(STATE.session, info.charged);
    }
  }, 1000);
}

/* ===== تشغيل ===== */
document.addEventListener('DOMContentLoaded', () => {
  markNav();
  renderHomeLevels();
  renderLessonsPage();
  renderLessonPage();
  initLogin();
  initWallet();
  initTeacher();
});
