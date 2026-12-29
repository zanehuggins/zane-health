(() => {
  const root = document.getElementById('activityDashboard');
  if (!root) return;
  const feature = document.getElementById('dashboardFeature');
  const body = document.getElementById('dashboardBody');
  const types = [
    { key: 'move', name: 'Move', unit: 'CAL', color: '#e93349' },
    { key: 'exercise', name: 'Exercise', unit: 'MIN', color: '#25a84e' },
    { key: 'stand', name: 'Stand', unit: 'HRS', color: '#0797ce' }
  ];
  const mixColors = ['#e93349', '#25a84e', '#0797ce', '#f5b400', '#19a6b8', '#7778b8'];
  const viewNames = ['overview', 'today', 'week', 'month', 'year'];
  const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };
  let view = viewNames.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  let focus = today();
  let charts = [];
  const summary = day => archive.activitySummaries?.[day] || null;
  const percent = metric => Number.isFinite(metric?.value) && Number.isFinite(metric?.goal) && metric.goal > 0 ? Math.round(metric.value / metric.goal * 100) : null;
  const valueText = (metric, type) => metric && Number.isFinite(metric.value) && Number.isFinite(metric.goal) ? `${n(metric.value)} / ${n(metric.goal)} ${metric.unit || type.unit}` : 'No data';
  const badge = (label, good = true) => `<span class="dashboard-metric-status ${good ? 'met' : 'missing'}">${label}</span>`;
  const heading = title => `<h4>${title} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></h4>`;
  const card = (title, content, trailing = '', classes = '') => `<section class="dashboard-feature-card ${classes}"><div class="dashboard-feature-head">${heading(title)}${trailing}</div>${content}</section>`;
  const progress = day => {
    const entries = types.map(type => ({ ...type, metric: summary(day)?.[type.key], p: percent(summary(day)?.[type.key]) }));
    const complete = entries.every(entry => entry.p != null && entry.p >= 100);
    const available = entries.some(entry => entry.p != null);
    const rings = entries.map((entry, i) => {
      const radius = [52, 38, 24][i];
      return `<circle cx="64" cy="64" r="${radius}" fill="none" stroke="#e6ebef" stroke-width="9"/><circle cx="64" cy="64" r="${radius}" fill="none" stroke="${entry.color}" stroke-width="9" stroke-linecap="round" pathLength="100" stroke-dasharray="${Math.max(0, Math.min(100, entry.p || 0))} 100" transform="rotate(-90 64 64)"/>`;
    }).join('');
    const details = entries.map(entry => `<div class="dashboard-progress-line"><i style="background:${entry.color}"></i><span>${entry.name}</span><strong>${entry.p == null ? '—' : `${entry.p}%`}</strong><b></b><small>${valueText(entry.metric, entry)}</small></div>`).join('');
    return card('Today’s Progress', `<div class="dashboard-progress"><div class="dashboard-rings"><svg class="dashboard-rings-svg" viewBox="0 0 128 128" role="img" aria-label="Activity rings for ${full(day)}">${rings}</svg></div><div class="dashboard-progress-details">${details}</div></div>`, badge(available ? complete ? 'Goals met' : 'On Track' : 'No data', available), 'progress-card');
  };
  const ring = (p, color) => `<span class="dashboard-ring" style="--p:${Math.min(100, p || 0)}%;--ring:${color}"><strong>${p == null ? '—' : `${p}%`}</strong></span>`;
  const timeline = (values, color) => {
    if (!Array.isArray(values) || values.length !== 48) return '<p class="dashboard-timeline-unavailable">Hourly detail is unavailable for this day.</p>';
    const maximum = Math.max(1, ...values.filter(Number.isFinite));
    return `<div class="dashboard-timeline" style="--metric:${color}" role="img" aria-label="Activity by half hour">${values.map(v => `<i style="height:${Number.isFinite(v) && v > 0 ? Math.max(5, Math.round(v / maximum * 30)) : 2}px"></i>`).join('')}</div><div class="dashboard-time-labels"><span>12:00</span><span>6:00</span><span>12:00</span><span>6:00</span></div>`;
  };
  const activities = day => {
    const daySummary = summary(day);
    const content = `<div class="dashboard-metric-list">${types.map(type => {
      const metric = daySummary?.[type.key];
      const p = percent(metric);
      const status = p == null ? 'No data' : p >= 100 ? 'Goal met' : 'On Track';
      return `<div class="dashboard-metric" style="--metric:${type.color}"><div class="dashboard-metric-top">${ring(p, type.color)}<div class="dashboard-metric-copy"><span>${type.name}</span><strong>${valueText(metric, type)}</strong></div>${badge(status, p != null)}</div>${timeline(daySummary?.hourly?.[type.key], type.color)}</div>`;
    }).join('')}</div>`;
    const edit = day === today() ? '<button type="button" class="dashboard-edit-today" data-edit-today>Edit today <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></button>' : '';
    return card('Today’s Activities', content, edit, 'today-card');
  };
  const metricCell = (day, type) => {
    const p = percent(summary(day)?.[type.key]);
    const clamped = Math.min(100, p || 0);
    return `<button type="button" data-open-day="${day}" class="dashboard-heat-cell ${p == null ? 'empty' : p >= 100 ? 'complete' : 'partial'}" style="--cell-color:${type.color};--cell-fill:${clamped}%" aria-label="${full(day)} ${type.name}: ${p == null ? 'no data' : `${p}%`}" title="${full(day)} · ${type.name} ${p == null ? 'no data' : `${p}%`}">${p == null ? '—' : `${p}%`}</button>`;
  };
  const heatmap = start => {
    const dates = Array.from({ length: 7 }, (_, i) => add(start, i));
    return card('This Week', `<div class="dashboard-heatmap">${types.slice().sort((a,b) => ['exercise','move','stand'].indexOf(a.key) - ['exercise','move','stand'].indexOf(b.key)).map(type => `<span class="dashboard-heat-label">${type.name}</span>${dates.map(day => metricCell(day, type)).join('')}`).join('')}<span></span>${dates.map(day => `<small>${fmtDate(day,{weekday:'short'})}</small>`).join('')}</div>`, '', 'heat-card');
  };
  const mix = rows => {
    const counts = new Map();
    rows.forEach(row => counts.set(row.activity, (counts.get(row.activity) || 0) + 1));
    const entries = [...counts].sort((a, b) => b[1] - a[1]);
    if (!entries.length) return card('Workout Mix', '<p class="dashboard-empty">No recorded workouts in this period.</p>');
    const total = rows.length;
    const legend = entries.slice(0, 6).map(([activity, count], i) => `<li><i style="background:${mixColors[i]}"></i><span>${esc(label(activity))}<small><strong>${Math.round(count / total * 100)}%</strong> &nbsp;|&nbsp; ${count} ${count === 1 ? 'session' : 'sessions'}</small></span></li>`).join('');
    return card('Workout Mix', `<div class="dashboard-mix-layout"><div id="dashboardMix" class="dashboard-mix-chart" role="img" aria-label="Workout mix chart"></div><ul class="dashboard-mix-legend">${legend}</ul></div>`);
  };
  const calendar = month => {
    const start = monthStart(month);
    const first = date(start).getUTCDay();
    const count = (date(nextMonth(start)) - date(start)) / 86400000;
    const cells = Array.from({ length: first }, (_, i) => `<span class="calendar-outside"></span>`);
    for (let i = 0; i < count; i++) {
      const day = add(start, i);
      const dots = types.map(type => `<i class="${summary(day)?.[type.key] ? '' : 'empty'}" style="--dot:${type.color}"></i>`).join('');
      cells.push(`<button type="button" data-open-day="${day}" class="${day === today() ? 'today' : ''}" aria-label="${full(day)}"><span>${i + 1}</span><span class="calendar-dots">${dots}</span></button>`);
    }
    return card('Calendar', `<div class="dashboard-calendar">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => `<strong>${day}</strong>`).join('')}${cells.join('')}</div>`, '<strong class="dashboard-card-period">' + esc(fmtDate(start,{month:'long',year:'numeric'})) + '</strong>', 'calendar-card');
  };
  const workoutsToday = day => {
    const rows = all().filter(row => row.date === day);
    return card('Today’s Workouts', rows.length ? `<div class="dashboard-workout-list">${rows.map(row => `<button type="button" data-open-day="${day}"><span class="dashboard-workout-icon"><i class="fa-solid ${row.activity === 'running' ? 'fa-person-running' : 'fa-dumbbell'}" aria-hidden="true"></i></span><strong>${esc(label(row.activity))}</strong><span>${dur(row.duration)}${Number.isFinite(row.distance) ? ` · ${n(row.distance / mile, 2)} mi` : ''}</span></button>`).join('')}</div>` : '<p class="dashboard-empty">No workouts recorded for this day.</p>');
  };
  const chartCard = (title, id, badgeText = '') => card(title, `<div id="${id}" class="dashboard-chart" role="img" aria-label="${title}"></div>`, badgeText ? badge(badgeText) : '');
  const addChart = (id, options) => {
    const el = document.getElementById(id);
    if (!el || !window.echarts) return;
    const chart = echarts.init(el, null, { renderer: 'svg' });
    chart.setOption({ animation: false, aria: { show: true }, ...options });
    charts.push(chart);
    return chart;
  };
  const barChart = (id, dates, values, color = '#0797ce') => addChart(id, {
    grid: { left: 30, right: 8, top: 12, bottom: 26 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: dates, axisTick: { show: false }, axisLine: { lineStyle: { color: '#d8e2eb' } }, axisLabel: { color: '#6d7786', fontSize: 10 } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#edf1f4' } }, axisLabel: { color: '#6d7786', fontSize: 10 } },
    series: [{ type: 'bar', data: values, barMaxWidth: 22, itemStyle: { color, borderRadius: [4,4,0,0] } }]
  });
  const lineChart = (id, months, values) => addChart(id, {
    grid: { left: 30, right: 8, top: 12, bottom: 26 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: months, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: '#d8e2eb' } }, axisLabel: { color: '#6d7786', fontSize: 10 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#edf1f4' } }, axisLabel: { color: '#6d7786', fontSize: 10 } },
    series: values.map((row, i) => ({ name: types[i].name, type: 'line', showSymbol: false, data: row, lineStyle: { color: types[i].color, width: 2 }, itemStyle: { color: types[i].color } }))
  });
  const drawMix = rows => {
    const el = document.getElementById('dashboardMix');
    if (!el || !window.echarts) return;
    const counts = new Map();
    rows.forEach(row => counts.set(row.activity, (counts.get(row.activity) || 0) + 1));
    addChart('dashboardMix', { color: mixColors, tooltip: { trigger: 'item' }, graphic: [{ type: 'text', left: 'center', top: '42%', style: { text: `${rows.length}\nWorkouts`, fill: '#111', fontSize: 15, fontWeight: 'bold', align: 'center', lineHeight: 18 } }], series: [{ type: 'pie', radius: ['58%','82%'], center: ['50%','50%'], label: { show: false }, data: [...counts].sort((a,b) => b[1] - a[1]).map(([name,value]) => ({ name: label(name), value })) }] });
  };
  const yearChart = (id, field) => {
    const start = Math.min(Number(firstDate().slice(0,4)), Number(focus.slice(0,4)) - 4);
    const end = Math.max(Number(latestDate().slice(0,4)), Number(focus.slice(0,4)));
    const years = Array.from({length: end - start + 1}, (_,i) => start + i);
    const values = years.map(year => {
      const rows = all().filter(row => row.date.startsWith(String(year)));
      return field === 'count' ? rows.length : Math.round(rows.filter(row => row.activity !== 'walking').reduce((total,row) => total + (row.excludeDuration ? 0 : row.duration),0) / 3600);
    });
    barChart(id, years.map(String), values, field === 'count' ? '#0797ce' : '#25a84e');
  };
  const openDay = day => { jump('day', day); document.getElementById('historyExplorer').scrollIntoView({ behavior: 'smooth' }); };
  const period = () => range(view === 'overview' ? 'week' : view === 'today' ? 'day' : view, focus);
  const renderDashboard = () => {
    charts.forEach(chart => chart.dispose());
    charts = [];
    document.title = `${view === 'overview' ? 'Overview' : 'Activity · ' + view.charAt(0).toUpperCase() + view.slice(1)} | Health`;
    root.dataset.activeView = view;
    root.querySelectorAll('[data-view]').forEach(button => {
      const active = button.dataset.view === view;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    const r = period();
    const controls = document.getElementById('dashboardDateControls');
    controls.hidden = view === 'overview' || view === 'year';
    document.getElementById('dashboardPeriod').textContent = view === 'today' ? full(focus) : rname(r);
    document.getElementById('dashboardNext').disabled = r.end > today();
    body.innerHTML = '';
    if (view === 'overview') {
      const week = weekStart(today());
      feature.innerHTML = progress(today()) + activities(today()) + heatmap(week) + chartCard('Annual Exercise', 'dashboardYearExercise');
      yearChart('dashboardYearExercise', 'exercise');
    } else if (view === 'today') {
      feature.innerHTML = progress(focus) + activities(focus) + workoutsToday(focus);
    } else if (view === 'week') {
      const rows = all().filter(row => row.date >= r.start && row.date < r.end);
      feature.innerHTML = heatmap(r.start) + mix(rows);
      drawMix(rows);
    } else if (view === 'month') {
      const rows = all().filter(row => row.date >= r.start && row.date < r.end);
      feature.innerHTML = calendar(r.start) + chartCard('Monthly', 'dashboardMonthChart') + mix(rows);
      const uniqueMonths = Array.from({length: 7}, (_,i) => {
        const d = date(r.start); d.setUTCMonth(d.getUTCMonth() - 6 + i); return iso(d).slice(0,7);
      });
      const lines = types.map(type => uniqueMonths.map(month => {
        const points = Object.entries(archive.activitySummaries || {}).filter(([day]) => day.startsWith(month)).map(([,entry]) => percent(entry[type.key])).filter(Number.isFinite);
        return points.length ? Math.round(points.reduce((a,b) => a + b,0) / points.length) : null;
      }));
      lineChart('dashboardMonthChart', uniqueMonths.map(month => fmtDate(month + '-01',{month:'short'})), lines);
      drawMix(rows);
    } else {
      feature.innerHTML = chartCard('Annual Activity', 'dashboardYearCount') + chartCard('Annual Exercise', 'dashboardYearHours');
      yearChart('dashboardYearCount', 'count');
      yearChart('dashboardYearHours', 'exercise');
    }
  };
  const editor = document.getElementById('activitySummaryEditor');
  const form = document.getElementById('activitySummaryForm');
  const openEditor = () => {
    const day = today();
    const current = summary(day);
    document.getElementById('activitySummaryDate').textContent = full(day);
    types.forEach(type => {
      form.elements[`${type.key}Value`].value = current?.[type.key]?.value ?? '';
      form.elements[`${type.key}Goal`].value = current?.[type.key]?.goal ?? '';
    });
    editor.showModal();
  };
  document.getElementById('cancelActivitySummary').addEventListener('click', () => editor.close());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const day = today();
    const next = { ...(summary(day) || {}), source: 'manual', updatedAt: new Date().toISOString() };
    types.forEach(type => { next[type.key] = { value: Number(form.elements[`${type.key}Value`].value), goal: Number(form.elements[`${type.key}Goal`].value), unit: type.unit }; });
    archive.activitySummaries ||= {};
    archive.activitySummaries[day] = next;
    editor.close();
    await saveArchive();
    document.getElementById('message').textContent = `Today’s activity saved for ${full(day)}.`;
    renderDashboard();
  });
  root.addEventListener('click', event => {
    const tab = event.target.closest('[data-view]');
    if (tab) { location.hash = tab.dataset.view; return; }
    if (event.target.closest('[data-edit-today]')) { openEditor(); return; }
    const day = event.target.closest('[data-open-day]');
    if (day) openDay(day.dataset.openDay);
  });
  const move = delta => {
    const r = period();
    focus = view === 'today' ? add(focus, delta) : view === 'week' ? add(focus, delta * 7) : view === 'month' ? (delta < 0 ? prevMonth(focus) : nextMonth(focus)) : add(focus, delta * 365);
    if (focus > today()) focus = today();
    renderDashboard();
  };
  document.getElementById('dashboardPrevious').addEventListener('click', () => move(-1));
  document.getElementById('dashboardNext').addEventListener('click', () => move(1));
  addEventListener('hashchange', () => {
    if (viewNames.includes(location.hash.slice(1))) {
      view = location.hash.slice(1);
      if (view === 'today' || view === 'overview') focus = today();
      renderDashboard();
      scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
  const originalRender = render;
  render = function (...args) { originalRender(...args); renderDashboard(); };
  addEventListener('resize', () => charts.forEach(chart => chart.resize()));
  Promise.resolve(window.activityLocalReady).then(renderDashboard);
})();
