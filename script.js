/* ═══════════════════════════════════════════
   NEXUS COMMAND PLANNER — SCRIPT
═══════════════════════════════════════════ */

// ── STATE ──────────────────────────────────
let tasks = JSON.parse(localStorage.getItem('nx_tasks') || '[]');
let goals = JSON.parse(localStorage.getItem('nx_goals') || '[]');
let habits = JSON.parse(localStorage.getItem('nx_habits') || '[]');
let timeSlots = JSON.parse(localStorage.getItem('nx_timeslots') || '{}');
let focusSessions = JSON.parse(localStorage.getItem('nx_focus') || '{"today":0,"total":0,"date":""}');
let editingTaskId = null;
let editingGoalId = null;
let currentView = 'dashboard';
let currentWeekOffset = 0;
let tlDate = new Date();
let taskLayout = 'list';
let focusInterval = null;
let focusRemaining = 0;
let focusTotal = 0;
let focusRunning = false;

// ── UTILS ──────────────────────────────────
const uid = () => '_' + Math.random().toString(36).substr(2,9);
const today = () => new Date().toISOString().split('T')[0];
const save = () => {
  localStorage.setItem('nx_tasks', JSON.stringify(tasks));
  localStorage.setItem('nx_goals', JSON.stringify(goals));
  localStorage.setItem('nx_habits', JSON.stringify(habits));
  localStorage.setItem('nx_timeslots', JSON.stringify(timeSlots));
  localStorage.setItem('nx_focus', JSON.stringify(focusSessions));
};
const fmt = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}) : '';
const fmtFull = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}) : '';
const isOverdue = t => t.dueDate && t.dueDate < today() && t.status !== 'completed';
const prioColor = p => p === 'high' ? 'var(--red)' : p === 'medium' ? 'var(--yellow)' : 'var(--cyan)';

function showToast(msg, type='') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast show' + (type ? ' '+type : '');
  setTimeout(() => t.className = 'toast', 2500);
}

// ── CLOCK ──────────────────────────────────
setInterval(() => {
  const now = new Date();
  document.getElementById('sidebarClock').textContent =
    now.toTimeString().slice(0,8);
}, 1000);

// ── NAVIGATION ─────────────────────────────
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentView = btn.dataset.view;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + currentView).classList.add('active');
    document.getElementById('topbarTitle').textContent = btn.querySelector('span:last-child').textContent.toUpperCase();
    renderView(currentView);
    if (window.innerWidth < 680) document.getElementById('sidebar').classList.remove('open');
  });
});
document.getElementById('hamburger').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});
function renderView(v) {
  if (v === 'dashboard') renderDashboard();
  else if (v === 'tasks') renderTasks();
  else if (v === 'weekly') renderWeekly();
  else if (v === 'timeline') renderTimeline();
  else if (v === 'goals') renderGoals();
  else if (v === 'habits') renderHabits();
  else if (v === 'focus') renderFocus();
}

// ── TASK MODAL ─────────────────────────────
document.getElementById('quickAddBtn').addEventListener('click', () => openTaskModal());
function openTaskModal(task = null) {
  editingTaskId = task ? task.id : null;
  document.getElementById('modalTitle').textContent = task ? 'EDIT TASK' : 'NEW TASK';
  document.getElementById('taskTitle').value = task ? task.title : '';
  document.getElementById('taskDesc').value = task ? (task.desc || '') : '';
  document.getElementById('taskPriority').value = task ? task.priority : 'medium';
  document.getElementById('taskStatus').value = task ? task.status : 'pending';
  document.getElementById('taskCategory').value = task ? (task.category || '') : '';
  document.getElementById('taskDue').value = task ? (task.dueDate || '') : '';
  document.getElementById('taskTime').value = task ? (task.dueTime || '') : '';
  document.getElementById('taskEstimate').value = task ? (task.estimate || '') : '';
  document.getElementById('taskTags').value = task ? (task.tags || []).join(', ') : '';
  renderSubtasks(task ? (task.subtasks || []) : []);
  updateCatList();
  document.getElementById('taskModal').classList.add('open');
  document.getElementById('taskTitle').focus();
}
document.getElementById('closeTaskModal').addEventListener('click', closeTaskModal);
document.getElementById('cancelTaskModal').addEventListener('click', closeTaskModal);
function closeTaskModal() { document.getElementById('taskModal').classList.remove('open'); editingTaskId = null; }

function renderSubtasks(subs) {
  const list = document.getElementById('subtaskList');
  list.innerHTML = subs.map((s, i) => `
    <div class="subtask-item">
      <input type="checkbox" ${s.done ? 'checked' : ''} onchange="toggleSubtask(${i})" />
      <span>${s.text}</span>
      <button onclick="removeSubtask(${i})">✕</button>
    </div>`).join('');
  list._data = subs;
}
document.getElementById('addSubtask').addEventListener('click', () => {
  const inp = document.getElementById('subtaskInput');
  if (!inp.value.trim()) return;
  const list = document.getElementById('subtaskList');
  const subs = list._data || [];
  subs.push({ text: inp.value.trim(), done: false });
  renderSubtasks(subs); inp.value = '';
});
document.getElementById('subtaskInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('addSubtask').click();
});
function toggleSubtask(i) {
  const list = document.getElementById('subtaskList');
  list._data[i].done = !list._data[i].done;
}
function removeSubtask(i) {
  const list = document.getElementById('subtaskList');
  list._data.splice(i, 1);
  renderSubtasks(list._data);
}

document.getElementById('saveTask').addEventListener('click', () => {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { showToast('Title is required', 'error'); return; }
  const subtasks = document.getElementById('subtaskList')._data || [];
  const task = {
    id: editingTaskId || uid(),
    title,
    desc: document.getElementById('taskDesc').value.trim(),
    priority: document.getElementById('taskPriority').value,
    status: document.getElementById('taskStatus').value,
    category: document.getElementById('taskCategory').value.trim(),
    dueDate: document.getElementById('taskDue').value,
    dueTime: document.getElementById('taskTime').value,
    estimate: document.getElementById('taskEstimate').value,
    tags: document.getElementById('taskTags').value.split(',').map(t => t.trim()).filter(Boolean),
    subtasks,
    created: editingTaskId ? (tasks.find(t => t.id === editingTaskId)?.created || new Date().toISOString()) : new Date().toISOString()
  };
  if (editingTaskId) {
    tasks = tasks.map(t => t.id === editingTaskId ? task : t);
    showToast('Task updated');
  } else {
    tasks.unshift(task);
    showToast('Task created');
  }
  save(); closeTaskModal(); renderView(currentView); renderDashboardStats();
});

function updateCatList() {
  const cats = [...new Set(tasks.map(t => t.category).filter(Boolean))];
  document.getElementById('catList').innerHTML = cats.map(c => `<option value="${c}">`).join('');
  const sel = document.getElementById('filterCategory');
  const cur = sel.value;
  sel.innerHTML = '<option value="all">All Categories</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
  sel.value = cats.includes(cur) ? cur : 'all';
}

// ── TASK RENDERING ─────────────────────────
function renderTasks() {
  updateCatList();
  const status = document.getElementById('filterStatus').value;
  const prio = document.getElementById('filterPriority').value;
  const cat = document.getElementById('filterCategory').value;
  const sort = document.getElementById('sortBy').value;
  let filtered = tasks.filter(t =>
    (status === 'all' || t.status === status) &&
    (prio === 'all' || t.priority === prio) &&
    (cat === 'all' || t.category === cat)
  );
  if (sort === 'dueDate') filtered.sort((a,b) => (a.dueDate||'zzz').localeCompare(b.dueDate||'zzz'));
  else if (sort === 'priority') {
    const p = { high:0, medium:1, low:2 };
    filtered.sort((a,b) => p[a.priority] - p[b.priority]);
  } else if (sort === 'title') filtered.sort((a,b) => a.title.localeCompare(b.title));

  if (taskLayout === 'list') {
    document.getElementById('taskListWrap').style.display = '';
    document.getElementById('kanbanWrap').style.display = 'none';
    document.getElementById('taskList').innerHTML = filtered.length
      ? filtered.map(taskCard).join('')
      : '<div class="empty-state" style="padding:40px 0">NO TASKS FOUND</div>';
  } else {
    document.getElementById('taskListWrap').style.display = 'none';
    document.getElementById('kanbanWrap').style.display = '';
    ['pending','in-progress','completed'].forEach(s => {
      document.getElementById('kc-' + s).innerHTML =
        filtered.filter(t => t.status === s).map(kanbanCard).join('') ||
        '<div class="empty-state">Empty</div>';
    });
  }
}

function taskCard(t) {
  const subsDone = (t.subtasks||[]).filter(s=>s.done).length;
  const subsTotal = (t.subtasks||[]).length;
  const overdueClass = isOverdue(t) ? ' overdue' : '';
  return `<div class="task-item priority-${t.priority} status-${t.status}" onclick="openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">
    <div class="task-check ${t.status==='completed'?'checked':''}" onclick="event.stopPropagation();toggleTaskDone('${t.id}')">
      ${t.status==='completed'?'✓':''}
    </div>
    <div class="task-body">
      <div class="task-title">${t.title}</div>
      ${t.desc ? `<div style="font-size:.72rem;color:var(--text2);margin-top:2px">${t.desc.slice(0,80)}${t.desc.length>80?'…':''}</div>` : ''}
      <div class="task-meta">
        ${t.dueDate ? `<span class="task-due${overdueClass}">📅 ${fmt(t.dueDate)}${t.dueTime?' '+t.dueTime:''}</span>` : ''}
        ${t.category ? `<span class="task-cat">🏷 ${t.category}</span>` : ''}
        ${t.estimate ? `<span class="task-estimate">⏱ ${t.estimate}m</span>` : ''}
        ${(t.tags||[]).map(tag => `<span class="tag">${tag}</span>`).join('')}
      </div>
      ${subsTotal ? `<div class="subtask-progress"><div class="sub-label">${subsDone}/${subsTotal} subtasks</div><div class="sub-bar-wrap"><div class="sub-bar-fill" style="width:${Math.round(subsDone/subsTotal*100)}%"></div></div></div>` : ''}
    </div>
    <div class="task-actions">
      <button class="task-btn" onclick="event.stopPropagation();openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">✎</button>
      <button class="task-btn del" onclick="event.stopPropagation();deleteTask('${t.id}')">✕</button>
    </div>
  </div>`;
}

function kanbanCard(t) {
  return `<div class="kanban-card" onclick="openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">
    <div class="kc-title">${t.title}</div>
    <div class="kc-meta">
      <span style="font-size:.65rem;color:${prioColor(t.priority)}">${t.priority.toUpperCase()}</span>
      ${t.dueDate ? `<span style="font-size:.65rem;color:var(--text3);margin-left:auto">📅 ${fmt(t.dueDate)}</span>` : ''}
    </div>
  </div>`;
}

window.getTasks = () => tasks;
window.toggleTaskDone = (id) => {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  t.status = t.status === 'completed' ? 'pending' : 'completed';
  save(); renderTasks(); renderDashboardStats();
};
window.deleteTask = (id) => {
  if (!confirm('Delete this task?')) return;
  tasks = tasks.filter(t => t.id !== id);
  save(); renderView(currentView); renderDashboardStats(); showToast('Task deleted');
};

// ── FILTERS ────────────────────────────────
['filterStatus','filterPriority','filterCategory','sortBy'].forEach(id => {
  document.getElementById(id).addEventListener('change', renderTasks);
});
document.querySelectorAll('.vtbtn').forEach(btn => {
  btn.addEventListener('click', () => {
    taskLayout = btn.dataset.layout;
    document.querySelectorAll('.vtbtn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderTasks();
  });
});

// ── DASHBOARD ──────────────────────────────
function renderDashboard() {
  renderDashboardStats();
  renderAgenda();
  renderUpcoming();
  document.getElementById('dashDate').textContent = new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
}
function renderDashboardStats() {
  const total = tasks.length;
  const done = tasks.filter(t => t.status === 'completed').length;
  const overdue = tasks.filter(t => isOverdue(t)).length;
  const todayTasks = tasks.filter(t => t.dueDate === today() && t.status !== 'completed').length;
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statDone').textContent = done;
  document.getElementById('statOverdue').textContent = overdue;
  document.getElementById('statToday').textContent = todayTasks;
  const pct = total ? Math.round(done/total*100) : 0;
  document.getElementById('ringPct').textContent = pct + '%';
  const circ = 408.4;
  document.getElementById('ringFg').style.strokeDashoffset = circ - (circ * pct / 100);
  const high = tasks.filter(t => t.priority==='high').length;
  const med = tasks.filter(t => t.priority==='medium').length;
  const low = tasks.filter(t => t.priority==='low').length;
  const maxP = Math.max(high, med, low, 1);
  document.getElementById('pbHigh').style.width = (high/maxP*100) + '%';
  document.getElementById('pbMed').style.width = (med/maxP*100) + '%';
  document.getElementById('pbLow').style.width = (low/maxP*100) + '%';
  document.getElementById('pcHigh').textContent = high;
  document.getElementById('pcMed').textContent = med;
  document.getElementById('pcLow').textContent = low;
  // stat bars
  const maxT = Math.max(total, 1);
  document.getElementById('sfTotal').style.width = '100%';
  document.getElementById('sfDone').style.width = (done/maxT*100) + '%';
  document.getElementById('sfOverdue').style.width = (overdue/maxT*100) + '%';
  document.getElementById('sfToday').style.width = (todayTasks/maxT*100) + '%';
}
function renderAgenda() {
  const list = document.getElementById('agendaList');
  const todayT = tasks.filter(t => t.dueDate === today()).sort((a,b) => (a.dueTime||'').localeCompare(b.dueTime||''));
  list.innerHTML = todayT.length ? todayT.map(t => `
    <div class="agenda-item" onclick="openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">
      <div class="agenda-dot" style="background:${prioColor(t.priority)}"></div>
      <div class="agenda-title">${t.title}</div>
      <div class="agenda-time">${t.dueTime || ''} ${t.status === 'completed' ? '✓' : ''}</div>
    </div>`).join('') : '<div class="empty-state">No tasks for today</div>';
}
function renderUpcoming() {
  const list = document.getElementById('upcomingList');
  const upcoming = tasks
    .filter(t => t.dueDate > today() && t.status !== 'completed')
    .sort((a,b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0,6);
  list.innerHTML = upcoming.length ? upcoming.map(t => `
    <div class="upcoming-item" onclick="openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">
      <div class="agenda-dot" style="background:${prioColor(t.priority)}"></div>
      <div class="agenda-title">${t.title}</div>
      <div class="agenda-time">${fmt(t.dueDate)}</div>
    </div>`).join('') : '<div class="empty-state">Nothing upcoming</div>';
}

// ── WEEKLY PLANNER ─────────────────────────
function renderWeekly() {
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay() + currentWeekOffset * 7);
  const days = Array.from({length:7}, (_,i) => {
    const d = new Date(startOfWeek); d.setDate(startOfWeek.getDate() + i); return d;
  });
  const fmt2 = d => d.toISOString().split('T')[0];
  document.getElementById('wkRange').textContent =
    `${days[0].toLocaleDateString('en-US',{month:'short',day:'numeric'})} — ${days[6].toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}`;
  const dayNames = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const todayStr = today();
  document.getElementById('weeklyGrid').innerHTML = days.map((d,i) => {
    const ds = fmt2(d);
    const dayTasks = tasks.filter(t => t.dueDate === ds);
    return `<div class="wday-col ${ds===todayStr?'today':''}">
      <div class="wday-header">${dayNames[i]}<div class="wday-num">${d.getDate()}</div></div>
      <div class="wday-tasks">
        ${dayTasks.map(t => `<div class="wday-task ${t.priority}" title="${t.title}" onclick="openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">${t.status==='completed'?'✓ ':''}${t.title}</div>`).join('') || '<div style="font-size:.6rem;color:var(--text3);padding:6px;text-align:center">—</div>'}
      </div>
      <div class="wday-add"><button onclick="openTaskModalForDate('${ds}')">+ Add</button></div>
    </div>`;
  }).join('');
}
window.openTaskModalForDate = (date) => {
  openTaskModal();
  setTimeout(() => document.getElementById('taskDue').value = date, 10);
};
document.getElementById('prevWeek').addEventListener('click', () => { currentWeekOffset--; renderWeekly(); });
document.getElementById('nextWeek').addEventListener('click', () => { currentWeekOffset++; renderWeekly(); });

// ── TIMELINE ───────────────────────────────
function renderTimeline() {
  const ds = tlDate.toISOString().split('T')[0];
  document.getElementById('tlDate').textContent = tlDate.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const slots = timeSlots[ds] || [];
  const tasksForDay = tasks.filter(t => t.dueDate === ds && t.dueTime);
  const now = new Date();
  const currentHour = now.getHours();
  let html = '';
  for (let h = 0; h < 24; h++) {
    const hourStr = h.toString().padStart(2,'0') + ':00';
    const hSlots = slots.filter(s => s.start && parseInt(s.start.split(':')[0]) === h);
    const hTasks = tasksForDay.filter(t => parseInt(t.dueTime.split(':')[0]) === h);
    const nowClass = (ds === today() && h === currentHour) ? ' hour-now' : '';
    html += `<div class="hour-row${nowClass}">
      <div class="hour-label">${hourStr}</div>
      <div class="hour-content">
        ${hSlots.map(s => `<div class="time-block" style="background:${s.color}22;border-left-color:${s.color};color:${s.color}">
          ${s.label} <span style="font-size:.6rem;opacity:.7">${s.start}–${s.end}</span>
          <button class="tb-del" onclick="deleteSlot('${ds}','${s.id}')">✕</button>
        </div>`).join('')}
        ${hTasks.map(t => `<div class="time-block task-time-chip" onclick="openTaskModal(getTasks().find(x=>x.id==='${t.id}'))">
          ${t.title} <span style="font-size:.6rem;opacity:.7">${t.dueTime}</span>
        </div>`).join('')}
      </div>
    </div>`;
  }
  document.getElementById('timelineWrap').innerHTML = html;
  // scroll to current hour
  if (ds === today()) {
    setTimeout(() => {
      const rows = document.querySelectorAll('.hour-row');
      if (rows[currentHour]) rows[currentHour].scrollIntoView({behavior:'smooth',block:'center'});
    }, 100);
  }
}
document.getElementById('tlPrevDay').addEventListener('click', () => { tlDate.setDate(tlDate.getDate()-1); renderTimeline(); });
document.getElementById('tlNextDay').addEventListener('click', () => { tlDate.setDate(tlDate.getDate()+1); renderTimeline(); });

// TIME SLOT MODAL
let slotDateCtx = null;
document.getElementById('addTimeSlot').addEventListener('click', () => {
  slotDateCtx = tlDate.toISOString().split('T')[0];
  document.getElementById('slotModal').classList.add('open');
});
document.getElementById('closeSlotModal').addEventListener('click', () => document.getElementById('slotModal').classList.remove('open'));
document.getElementById('cancelSlotModal').addEventListener('click', () => document.getElementById('slotModal').classList.remove('open'));
document.getElementById('saveSlot').addEventListener('click', () => {
  const start = document.getElementById('slotStart').value;
  const end = document.getElementById('slotEnd').value;
  const label = document.getElementById('slotLabel').value.trim() || 'Block';
  const color = document.getElementById('slotColor').value;
  if (!start || !end) { showToast('Set start & end time', 'error'); return; }
  if (!timeSlots[slotDateCtx]) timeSlots[slotDateCtx] = [];
  timeSlots[slotDateCtx].push({ id: uid(), start, end, label, color });
  save(); document.getElementById('slotModal').classList.remove('open');
  renderTimeline(); showToast('Time block added');
});
window.deleteSlot = (date, id) => {
  timeSlots[date] = (timeSlots[date]||[]).filter(s => s.id !== id);
  save(); renderTimeline();
};

// ── GOALS ──────────────────────────────────
function renderGoals() {
  const grid = document.getElementById('goalsGrid');
  grid.innerHTML = goals.length ? goals.map(g => {
    const daysLeft = g.targetDate ? Math.ceil((new Date(g.targetDate+' 12:00') - new Date()) / 86400000) : null;
    return `<div class="goal-card">
      <div class="goal-title">${g.title}</div>
      <div class="goal-desc">${g.desc || 'No description'}</div>
      <div class="goal-meta">
        ${g.category ? `<span class="goal-cat">${g.category}</span>` : ''}
        ${g.targetDate ? `<span class="goal-date">🎯 ${fmtFull(g.targetDate)} ${daysLeft !== null ? `(${daysLeft}d left)` : ''}</span>` : ''}
      </div>
      <div class="goal-prog-wrap">
        <div class="goal-prog-label"><span>PROGRESS</span><span>${g.progress}%</span></div>
        <div class="goal-prog-bar"><div class="goal-prog-fill" style="width:${g.progress}%"></div></div>
      </div>
      <div class="goal-actions">
        <button class="btn-secondary" style="font-size:.65rem;padding:5px 10px" onclick="editGoal('${g.id}')">✎ EDIT</button>
        <button class="btn-secondary" style="font-size:.65rem;padding:5px 10px" onclick="deleteGoal('${g.id}')">✕ DELETE</button>
      </div>
    </div>`;
  }).join('') : '<div class="empty-state" style="padding:60px 0;grid-column:1/-1">NO GOALS YET — SET YOUR FIRST TARGET</div>';
}
document.getElementById('addGoalBtn').addEventListener('click', () => { editingGoalId = null; clearGoalForm(); document.getElementById('goalModal').classList.add('open'); });
document.getElementById('closeGoalModal').addEventListener('click', () => document.getElementById('goalModal').classList.remove('open'));
document.getElementById('cancelGoalModal').addEventListener('click', () => document.getElementById('goalModal').classList.remove('open'));
document.getElementById('goalProgress').addEventListener('input', function() {
  document.getElementById('goalProgressVal').textContent = this.value + '%';
});
function clearGoalForm() {
  document.getElementById('goalTitle').value = '';
  document.getElementById('goalDesc').value = '';
  document.getElementById('goalDate').value = '';
  document.getElementById('goalCat').value = '';
  document.getElementById('goalProgress').value = 0;
  document.getElementById('goalProgressVal').textContent = '0%';
}
window.editGoal = id => {
  const g = goals.find(x => x.id === id);
  if (!g) return;
  editingGoalId = id;
  document.getElementById('goalTitle').value = g.title;
  document.getElementById('goalDesc').value = g.desc || '';
  document.getElementById('goalDate').value = g.targetDate || '';
  document.getElementById('goalCat').value = g.category || '';
  document.getElementById('goalProgress').value = g.progress;
  document.getElementById('goalProgressVal').textContent = g.progress + '%';
  document.getElementById('goalModal').classList.add('open');
};
window.deleteGoal = id => {
  if (!confirm('Delete this goal?')) return;
  goals = goals.filter(g => g.id !== id);
  save(); renderGoals(); showToast('Goal deleted');
};
document.getElementById('saveGoal').addEventListener('click', () => {
  const title = document.getElementById('goalTitle').value.trim();
  if (!title) { showToast('Goal title required', 'error'); return; }
  const g = {
    id: editingGoalId || uid(),
    title,
    desc: document.getElementById('goalDesc').value.trim(),
    targetDate: document.getElementById('goalDate').value,
    category: document.getElementById('goalCat').value.trim(),
    progress: parseInt(document.getElementById('goalProgress').value)
  };
  if (editingGoalId) { goals = goals.map(x => x.id === editingGoalId ? g : x); showToast('Goal updated'); }
  else { goals.push(g); showToast('Goal added'); }
  save(); document.getElementById('goalModal').classList.remove('open'); renderGoals();
});

// ── HABITS ─────────────────────────────────
function renderHabits() {
  const days = Array.from({length:7}, (_,i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i);
    return { date: d.toISOString().split('T')[0], label: d.toLocaleDateString('en-US',{weekday:'short',month:'numeric',day:'numeric'}) };
  });
  const hRow = document.getElementById('habitHeaderRow');
  hRow.innerHTML = '<th>HABIT</th>' + days.map(d => `<th>${d.label}</th>`).join('') + '<th>STREAK</th><th></th>';
  const tbody = document.getElementById('habitBody');
  tbody.innerHTML = habits.map(h => {
    const streak = calcStreak(h);
    return `<tr>
      <td class="habit-name-cell">${h.icon||'🔆'} ${h.name}</td>
      ${days.map(d => {
        const done = (h.completions||{})[d.date];
        return `<td class="habit-check-cell ${done?'done':''}" onclick="toggleHabit('${h.id}','${d.date}')">${done?'✓':'·'}</td>`;
      }).join('')}
      <td class="habit-streak">${streak}🔥</td>
      <td><button class="habit-del-btn" onclick="deleteHabit('${h.id}')">✕</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="${days.length+3}" class="empty-state" style="padding:30px">No habits tracked yet</td></tr>`;
}
function calcStreak(h) {
  let streak = 0; const d = new Date();
  while (true) {
    const ds = d.toISOString().split('T')[0];
    if (!(h.completions||{})[ds]) break;
    streak++; d.setDate(d.getDate()-1);
  }
  return streak;
}
window.toggleHabit = (id, date) => {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  if (!h.completions) h.completions = {};
  h.completions[date] = !h.completions[date];
  save(); renderHabits();
};
window.deleteHabit = id => {
  if (!confirm('Delete this habit?')) return;
  habits = habits.filter(h => h.id !== id);
  save(); renderHabits(); showToast('Habit deleted');
};
document.getElementById('addHabitBtn').addEventListener('click', () => document.getElementById('habitModal').classList.add('open'));
document.getElementById('closeHabitModal').addEventListener('click', () => document.getElementById('habitModal').classList.remove('open'));
document.getElementById('cancelHabitModal').addEventListener('click', () => document.getElementById('habitModal').classList.remove('open'));
document.getElementById('saveHabit').addEventListener('click', () => {
  const name = document.getElementById('habitName').value.trim();
  if (!name) { showToast('Habit name required', 'error'); return; }
  habits.push({ id: uid(), name, icon: document.getElementById('habitIcon').value || '🔆', color: document.getElementById('habitColor').value, completions: {} });
  save(); document.getElementById('habitModal').classList.remove('open'); renderHabits(); showToast('Habit added');
});

// ── FOCUS TIMER ────────────────────────────
function renderFocus() {
  updateFocusTaskSelect();
  const d = today();
  if (focusSessions.date !== d) { focusSessions.today = 0; focusSessions.date = d; save(); }
  document.getElementById('sessionsToday').textContent = focusSessions.today;
  document.getElementById('totalFocusTime').textContent = focusSessions.total + ' min';
}
function updateFocusTaskSelect() {
  const sel = document.getElementById('focusTaskSelect');
  const current = sel.value;
  sel.innerHTML = '<option value="">— Select a task —</option>' +
    tasks.filter(t => t.status !== 'completed').map(t => `<option value="${t.id}">${t.title}</option>`).join('');
  sel.value = current;
}

let activeMode = 25;
document.querySelectorAll('.focus-tab').forEach(tab => {
  tab.addEventListener('click', function() {
    if (focusRunning) return;
    document.querySelectorAll('.focus-tab').forEach(t => t.classList.remove('active'));
    this.classList.add('active');
    const m = this.dataset.mode;
    document.getElementById('customInputWrap').style.display = m === 'custom' ? '' : 'none';
    if (m !== 'custom') { activeMode = parseInt(m); setFocusTime(activeMode); }
  });
});
document.getElementById('customMin').addEventListener('input', function() {
  if (this.value) { activeMode = parseInt(this.value); setFocusTime(activeMode); }
});
function setFocusTime(mins) {
  focusTotal = mins * 60; focusRemaining = focusTotal;
  updateFocusDisplay();
  const circ = 722.6;
  document.getElementById('focusRingFg').style.strokeDashoffset = 0;
  document.getElementById('focusLabel').textContent = 'READY';
}
function updateFocusDisplay() {
  const m = Math.floor(focusRemaining / 60).toString().padStart(2,'0');
  const s = (focusRemaining % 60).toString().padStart(2,'0');
  document.getElementById('focusTime').textContent = `${m}:${s}`;
  const circ = 722.6;
  const progress = focusTotal > 0 ? (focusTotal - focusRemaining) / focusTotal : 0;
  document.getElementById('focusRingFg').style.strokeDashoffset = circ * progress;
}
document.getElementById('focusStart').addEventListener('click', () => {
  if (focusRemaining === 0) setFocusTime(activeMode);
  focusRunning = true;
  document.getElementById('focusStart').disabled = true;
  document.getElementById('focusPause').disabled = false;
  document.getElementById('focusLabel').textContent = 'FOCUSING…';
  focusInterval = setInterval(() => {
    focusRemaining--;
    updateFocusDisplay();
    if (focusRemaining <= 0) {
      clearInterval(focusInterval); focusRunning = false;
      document.getElementById('focusStart').disabled = false;
      document.getElementById('focusPause').disabled = true;
      document.getElementById('focusLabel').textContent = 'COMPLETE!';
      focusSessions.today++; focusSessions.total += activeMode;
      focusSessions.date = today(); save();
      document.getElementById('sessionsToday').textContent = focusSessions.today;
      document.getElementById('totalFocusTime').textContent = focusSessions.total + ' min';
      showToast(`✓ Session complete! ${activeMode} min focused.`);
      try { new Audio('data:audio/wav;base64,UklGRl9vT19XQVZFZm10IBAAAA...').play(); } catch(e) {}
    }
  }, 1000);
});
document.getElementById('focusPause').addEventListener('click', () => {
  if (focusRunning) {
    clearInterval(focusInterval); focusRunning = false;
    document.getElementById('focusStart').disabled = false;
    document.getElementById('focusPause').disabled = true;
    document.getElementById('focusLabel').textContent = 'PAUSED';
  }
});
document.getElementById('focusReset').addEventListener('click', () => {
  clearInterval(focusInterval); focusRunning = false;
  document.getElementById('focusStart').disabled = false;
  document.getElementById('focusPause').disabled = true;
  setFocusTime(activeMode);
});
setFocusTime(25);

// ── SEARCH ─────────────────────────────────
const searchInput = document.getElementById('globalSearch');
const searchOverlay = document.getElementById('searchOverlay');
searchInput.addEventListener('input', function() {
  const q = this.value.toLowerCase().trim();
  if (!q) { searchOverlay.classList.remove('open'); return; }
  const results = tasks.filter(t =>
    t.title.toLowerCase().includes(q) ||
    (t.desc||'').toLowerCase().includes(q) ||
    (t.category||'').toLowerCase().includes(q) ||
    (t.tags||[]).some(tag => tag.toLowerCase().includes(q))
  ).slice(0,8);
  searchOverlay.innerHTML = results.length
    ? results.map(t => `<div class="search-result-item" onclick="goToTask('${t.id}')">
        <div class="sr-title">${t.title}</div>
        <div class="sr-meta">${t.category || ''} ${t.dueDate ? '· ' + fmt(t.dueDate) : ''} · ${t.priority}</div>
      </div>`).join('')
    : '<div class="empty-state" style="padding:20px">No results</div>';
  searchOverlay.classList.add('open');
});
document.addEventListener('click', e => {
  if (!searchInput.contains(e.target) && !searchOverlay.contains(e.target))
    searchOverlay.classList.remove('open');
});
window.goToTask = id => {
  searchOverlay.classList.remove('open');
  searchInput.value = '';
  document.querySelector('[data-view="tasks"]').click();
  setTimeout(() => {
    const t = tasks.find(x => x.id === id);
    if (t) openTaskModal(t);
  }, 100);
};

// ── THEME ───────────────────────────────────
const themeToggle = document.getElementById('themeToggle');
let isLight = localStorage.getItem('nx_theme') === 'light';
if (isLight) { document.body.classList.add('light'); themeToggle.textContent = '☾ DARK MODE'; }
themeToggle.addEventListener('click', () => {
  isLight = !isLight;
  document.body.classList.toggle('light', isLight);
  themeToggle.textContent = isLight ? '☾ DARK MODE' : '☀ LIGHT MODE';
  localStorage.setItem('nx_theme', isLight ? 'light' : 'dark');
});

// ── KEYBOARD SHORTCUTS ─────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
    searchOverlay.classList.remove('open');
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); searchInput.focus(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'n') { e.preventDefault(); openTaskModal(); }
});

// ── INIT ────────────────────────────────────
renderDashboard();
