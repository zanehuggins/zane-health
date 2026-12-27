(() => {
  const root = document.getElementById('activityDashboard');
  const body = document.getElementById('dashboardBody');
  const feature = document.getElementById('dashboardFeature');
  if (!root || !body || !feature) return;

  const colors = ['#0797ce', '#25a84e', '#f4b400', '#e3364e', '#7b69c6', '#76b8cb', '#6c7b88'];
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const viewNames = { overview: 'Overview', week: 'Week', month: 'Month', year: 'Year' };
  let view = 'overview';
  let focus = latestDate();
  let charts = [];

  const period = () => range(view === 'overview' ? 'week' : view, focus);
  const rowsFor = r => inRange(r, 'all');
  const number = (value, digits = 0) => n(value, digits);
  const countBadge = (current, previous) => {
    if (!previous) return '<span class="dashboard-badge neutral">Recorded activity</span>';
    const delta = Math.round((current - previous) / previous * 100);
    return `<span class="dashboard-badge ${delta < 0 ? 'neutral' : ''}">${delta > 0 ? '+' : ''}${delta}% vs prior</span>`;
  };
  const card = (title, subtitle, content, { badge = '', wide = false } = {}) =>
    `<div class="dashboard-card ${wide ? 'wide' : ''}"><div class="dashboard-card-head"><div><h4>${title}</h4>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${badge}</div>${content}</div>`;
  const statCards = s => card('At a glance', 'Recorded sessions in this view',
    `<div class="dashboard-stats">
      <div class="dashboard-stat"><span class="symbol">↗</span><strong>${number(s.count)}</strong><span>Workouts</span></div>
      <div class="dashboard-stat"><span class="symbol">◷</span><strong>${dur(s.duration)}</strong><span>Training time</span></div>
      <div class="dashboard-stat"><span class="symbol">⌁</span><strong>${number(s.runDistance, 1)}</strong><span>Running miles</span></div>
      <div class="dashboard-stat"><span class="symbol">▦</span><strong>${number(s.days)}</strong><span>Active days</span></div>
    </div>`, { wide: true });
  const chartCard = (title, subtitle, id, badge = '') => card(title, subtitle,
    `<div class="dashboard-chart" id="${id}" role="img" aria-label="${title}"></div>`, { badge });
  const mixCard = rows => {
    const counts = new Map();
    rows.forEach(w => counts.set(w.activity, (counts.get(w.activity) || 0) + 1));
    const entries = [...counts].sort((a, b) => b[1] - a[1]);
    const legend = entries.slice(0, 5).map(([activity, count], i) =>
      `<li><i style="background:${colors[i % colors.length]}"></i>${esc(label(activity))} · ${count}</li>`).join('');
    return card('Workout mix', 'Sessions by activity', entries.length
      ? `<div class="dashboard-chart short" id="dashboardMix" role="img" aria-label="Workout mix chart"></div><ul class="dashboard-legend">${legend}</ul>`
      : '<div class="dashboard-empty">No recorded workouts in this period.</div>');
  };
  const recentCard = rows => {
    const recent = [...rows].sort((a, b) => b.date.localeCompare(a.date) || String(b.start).localeCompare(String(a.start))).slice(0, 5);
    return card('Recent workouts', 'Open a day in the detailed records', recent.length
      ? `<div class="dashboard-list">${recent.map(w => `<button type="button" data-open-day="${w.date}"><span><strong>${esc(label(w.activity))}</strong><small>${esc(full(w.date))}${w.note ? ' · Has notes' : ''}</small></span><span class="right">${dur(w.duration)} ›</span></button>`).join('')}</div>`
      : '<div class="dashboard-empty">No recorded workouts in this period.</div>');
  };
  const calendarCard = r => {
    const start = r.start;
    const offset = date(start).getUTCDay();
    const length = (date(r.end) - date(start)) / 86400000;
    const counts = new Map(rowsFor(r).reduce((items, w) => items.set(w.date, (items.get(w.date) || 0) + 1), new Map()));
    const cells = [...Array(offset)].map(() => '<button type="button" disabled aria-hidden="true"></button>');
    for (let i = 0; i < length; i++) {
      const day = add(start, i), count = counts.get(day) || 0;
      const intensity = count >= 3 ? 3 : count >= 2 ? 2 : count >= 1 ? 1 : 0;
      cells.push(`<button type="button" data-open-day="${day}" data-intensity="${intensity}" class="${day === latestDate() ? 'today' : ''}" ${day > latestDate() ? 'disabled' : ''} aria-label="${esc(full(day))}: ${count} ${count === 1 ? 'workout' : 'workouts'}">${i + 1}</button>`);
    }
    return card('Calendar', 'Select a day to see its workouts', `<div class="dashboard-calendar">${days.map(day => `<span class="weekday">${day}</span>`).join('')}${cells.join('')}</div>`);
  };

  const featureCard = (title, subtitle, content, badge = '', extraClass = '') =>
    `<div class="dashboard-feature-card ${extraClass}"><div class="dashboard-feature-head"><div><h4>${title}</h4>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${badge}</div>${content}</div>`;
  const share = (value, total) => total > 0 ? Math.min(100, Math.round(value / total * 100)) : 0;
  const ring = (percent, color, className = '') => `<span class="dashboard-ring ${className}" style="--p:${percent}%;--ring:${color}"><strong>${percent}%</strong></span>`;
  const metricRows = (dayRows, weekRows) => {
    const daily = stats(dayRows), weekly = stats(weekRows);
    return [
      { name: 'Workouts', value: daily.count, total: weekly.count, display: `${daily.count} / ${weekly.count} this week`, color: '#e3364e', get: () => 1 },
      { name: 'Training time', value: daily.duration, total: weekly.duration, display: `${dur(daily.duration)} / ${dur(weekly.duration)} this week`, color: '#25a84e', get: w => w.excludeDuration ? 0 : w.duration / 60 },
      { name: 'Running miles', value: daily.runDistance, total: weekly.runDistance, display: `${number(daily.runDistance, 1)} / ${number(weekly.runDistance, 1)} mi this week`, color: '#0797ce', get: w => w.activity === 'running' ? (w.distance || 0) / mile : 0 }
    ].map(item => ({ ...item, percent: share(item.value, item.total), timeline: timeline(dayRows, item.get) }));
  };
  const timeline = (rows, amount) => {
    const buckets = Array(48).fill(0);
    rows.forEach(w => {
      const time = String(w.start || '').slice(11, 16);
      if (!/^\d\d:\d\d$/.test(time)) return;
      const index = Math.min(47, Number(time.slice(0, 2)) * 2 + Math.floor(Number(time.slice(3, 5)) / 30));
      buckets[index] += amount(w);
    });
    const max = Math.max(1, ...buckets);
    return `<div class="dashboard-timeline" aria-hidden="true">${buckets.map(value => `<i style="height:${value ? Math.max(7, Math.round(value / max * 30)) : 2}px"></i>`).join('')}</div><div class="dashboard-time-labels"><span>12 am</span><span>6 am</span><span>12 pm</span><span>6 pm</span></div>`;
  };
  const featureProgress = (rows, latest, weekRows) => {
    const metrics = metricRows(rows, weekRows);
    const rings = `<div class="dashboard-rings" role="img" aria-label="Latest day as a share of this week: ${metrics.map(m => `${m.name} ${m.percent}%`).join(', ')}">${metrics.map((m, i) => `<span class="dashboard-rings-layer layer-${i + 1}" style="--p:${m.percent}%;--ring:${m.color}"></span>`).join('')}</div>`;
    const details = metrics.map(m => `<div class="dashboard-progress-line"><i style="background:${m.color}"></i><span>${m.name}</span><strong>${m.percent}%</strong><small>${m.display}</small></div>`).join('');
    return featureCard('Latest day’s progress', full(latest) + ' · share of this week', `<div class="dashboard-progress">${rings}<div class="dashboard-progress-details">${details}</div></div>`, '<span class="dashboard-badge neutral">Recorded activity</span>');
  };
  const featureDay = (rows, latest, weekRows, title = 'Latest day’s activities') => {
    const metrics = metricRows(rows, weekRows);
    return featureCard(title, full(latest) + ' · share of this week', `<div class="dashboard-metric-list">${metrics.map(m => `<div class="dashboard-metric" style="--metric:${m.color}"><div class="dashboard-metric-top">${ring(m.percent, m.color)}<div><span>${m.name}</span><strong>${m.display}</strong></div></div>${m.timeline}</div>`).join('')}</div>`, '', 'detail-card');
  };
  const featureChart = (title, subtitle, id, badge = '') => featureCard(title, subtitle, `<div class="dashboard-chart" id="${id}" role="img" aria-label="${title}"></div>`, badge);

  function barChart(id, periods, metric, onClick) {
    const element = document.getElementById(id);
    if (!element) return;
    if (!window.echarts) {
      element.classList.add('empty');
      element.textContent = periods.map(r => `${rname(r)}: ${number(stats(rowsFor(r))[metric])}`).join(' · ');
      return;
    }
    const chart = echarts.init(element, null, { renderer: 'svg' });
    const values = periods.map(r => stats(rowsFor(r))[metric]);
    chart.setOption({
      animation: false,
      aria: { show: true },
      grid: { left: 38, right: 12, top: 16, bottom: 38 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: params => `${esc(rname(periods[params[0].dataIndex]))}<br><b>${number(params[0].value, metric === 'duration' ? 1 : 0)} ${metric === 'duration' ? 'hours' : 'workouts'}</b>` },
      xAxis: { type: 'category', data: periods.map(r => r.level === 'year' ? r.start.slice(0, 4) : r.level === 'month' ? fmtDate(r.start, { month: 'short' }) : periods.length > 20 ? String(Number(r.start.slice(8, 10))) : fmtDate(r.start, { weekday: 'short' })), axisTick: { show: false }, axisLine: { lineStyle: { color: '#dce5eb' } }, axisLabel: { color: '#70818e', fontSize: 10, interval: periods.length > 20 ? 4 : 0 } },
      yAxis: { type: 'value', minInterval: metric === 'count' ? 1 : undefined, splitLine: { lineStyle: { color: '#edf1f4' } }, axisLabel: { color: '#8b9ba6', fontSize: 10 }, axisLine: { show: false } },
      series: [{ type: 'bar', data: values.map((value, i) => ({ value, itemStyle: { color: periods[i].start === range(periods[i].level, latestDate()).start ? '#27a84e' : '#0797ce', borderRadius: [4, 4, 0, 0] } })), barMaxWidth: periods.length > 20 ? 16 : 34 }]
    });
    chart.on('click', event => onClick(periods[event.dataIndex]));
    charts.push(chart);
  }
  function mixChart(rows) {
    const element = document.getElementById('dashboardMix');
    if (!element || !window.echarts) return;
    const counts = new Map();
    rows.forEach(w => counts.set(w.activity, (counts.get(w.activity) || 0) + 1));
    const chart = echarts.init(element, null, { renderer: 'svg' });
    chart.setOption({ animation: false, aria: { show: true }, color: colors, tooltip: { trigger: 'item', formatter: '{b}: {c} workouts ({d}%)' }, graphic: [{ type: 'text', left: 'center', top: '45%', style: { text: `${rows.length}\nworkouts`, fill: '#172b3c', fontSize: 15, fontWeight: 'bold', align: 'center', lineHeight: 22 } }], series: [{ type: 'pie', radius: ['62%', '82%'], center: ['50%', '48%'], label: { show: false }, data: [...counts].sort((a, b) => b[1] - a[1]).map(([activity, value]) => ({ name: label(activity), value })) }] });
    charts.push(chart);
  }
  const openDay = day => {
    jump('day', day);
    document.getElementById('historyExplorer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  function renderFeature(r, latest) {
    const week = range('week', latest);
    const weekRows = rowsFor(week);
    const dayRows = rowsFor(range('day', latest));
    const weekDays = [...Array(7)].map((_, i) => range('day', add(week.start, i)));
    const weeklyBadge = countBadge(weekRows.length, rowsFor(prev(week)).length);
    if (view === 'overview') {
      feature.innerHTML = featureProgress(dayRows, latest, weekRows) +
        featureChart('This week', 'Recorded workouts · Monday–Sunday', 'dashboardFeatureChart', weeklyBadge) +
        featureDay(dayRows, latest, weekRows);
      barChart('dashboardFeatureChart', weekDays, 'count', item => openDay(item.start));
    } else if (view === 'week') {
      const weekDate = rowsFor(r).map(w => w.date).sort().at(-1) || add(r.end, -1);
      feature.innerHTML = featureChart('This week', rname(r) + ' · recorded workouts', 'dashboardFeatureChart', countBadge(rowsFor(r).length, rowsFor(prev(r)).length)) +
        featureDay(rowsFor(range('day', weekDate)), weekDate, rowsFor(r), 'Day in this week');
      barChart('dashboardFeatureChart', [...Array(7)].map((_, i) => range('day', add(r.start, i))), 'count', item => openDay(item.start));
    } else if (view === 'month') {
      const length = (date(r.end) - date(r.start)) / 86400000;
      feature.innerHTML = featureChart('This month', rname(r) + ' · recorded workouts by day', 'dashboardFeatureChart', countBadge(rowsFor(r).length, rowsFor(prev(r)).length)) +
        calendarCard(r);
      barChart('dashboardFeatureChart', [...Array(length)].map((_, i) => range('day', add(r.start, i))), 'count', item => openDay(item.start));
    } else {
      const years = [];
      for (let year = Number(firstDate().slice(0, 4)); year <= Number(latest.slice(0, 4)); year++) years.push(range('year', `${year}-01-01`));
      const months = [...Array(12)].map((_, i) => range('month', `${r.start.slice(0, 4)}-${String(i + 1).padStart(2, '0')}-01`));
      feature.innerHTML = featureChart('Annual activity', 'Recorded workouts by year', 'dashboardFeatureChart') +
        featureChart('Monthly activity', `${r.start.slice(0, 4)} · recorded workouts`, 'dashboardFeatureSecond', countBadge(rowsFor(r).length, rowsFor(prev(r)).length));
      barChart('dashboardFeatureChart', years, 'count', item => { focus = item.start; renderDashboard(); });
      barChart('dashboardFeatureSecond', months, 'count', item => { view = 'month'; focus = item.start; renderDashboard(); });
    }
  }
  function renderDashboard() {
    if (!archive.workouts.length) return;
    charts.forEach(chart => chart.dispose());
    charts = [];
    const r = period();
    const latest = latestDate();
    const active = view === 'overview' ? all() : rowsFor(r);
    const s = stats(active);
    const previous = stats(rowsFor(prev(r)));
    const title = view === 'overview' ? 'All your activity' : rname(r);
    document.getElementById('dashboardKicker').textContent = viewNames[view].toUpperCase();
    document.getElementById('dashboardPeriod').textContent = title;
    root.querySelectorAll('[data-view]').forEach(button => {
      const selected = button.dataset.view === view;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
    });
    const controls = root.querySelector('.dashboard-period-controls');
    controls.hidden = view === 'overview';
    document.getElementById('dashboardNext').disabled = r.end > latest;
    let bars = [];
    let chartTitle = '';
    let subtitle = '';
    let metric = 'count';
    let clickBar = item => openDay(item.start);
    if (view === 'overview' || view === 'week') {
      bars = [...Array(7)].map((_, i) => range('day', add(weekStart(view === 'overview' ? latest : focus), i)));
      chartTitle = view === 'overview' ? 'This week' : 'Daily workouts';
      subtitle = 'Recorded workouts, Monday–Sunday';
    } else if (view === 'month') {
      const length = (date(r.end) - date(r.start)) / 86400000;
      bars = [...Array(length)].map((_, i) => range('day', add(r.start, i)));
      chartTitle = 'Daily activity';
      subtitle = 'Recorded workouts by day';
    } else {
      bars = [...Array(12)].map((_, i) => range('month', `${r.start.slice(0, 4)}-${String(i + 1).padStart(2, '0')}-01`));
      chartTitle = 'Annual activity';
      subtitle = 'Recorded workouts by month';
      clickBar = item => { view = 'month'; focus = item.start; renderDashboard(); };
    }
    body.innerHTML = statCards(s) + chartCard(chartTitle, subtitle, 'dashboardMainChart', view === 'overview' ? '' : countBadge(s.count, previous.count)) +
      (view === 'month' ? calendarCard(r) : mixCard(active)) +
      (view === 'month' ? mixCard(active) : recentCard(view === 'overview' ? all() : active));
    renderFeature(r, latest);
    barChart('dashboardMainChart', bars, metric, clickBar);
    mixChart(active);
  }

  root.querySelector('.dashboard-tablist').addEventListener('click', event => {
    const button = event.target.closest('[data-view]');
    if (!button) return;
    view = button.dataset.view;
    focus = latestDate();
    renderDashboard();
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-open-day]');
    if (button) openDay(button.dataset.openDay);
  });
  document.getElementById('dashboardPrevious').addEventListener('click', () => {
    focus = prev(period()).start;
    renderDashboard();
  });
  document.getElementById('dashboardNext').addEventListener('click', () => {
    const r = period();
    focus = r.end;
    if (focus > latestDate()) focus = latestDate();
    renderDashboard();
  });
  document.getElementById('dashboardToday').addEventListener('click', () => {
    focus = latestDate();
    renderDashboard();
  });
  const originalRender = render;
  render = function (...args) { originalRender(...args); renderDashboard(); };
  window.addEventListener('resize', () => charts.forEach(chart => chart.resize()));
  Promise.resolve(window.activityLocalReady).then(renderDashboard);
})();
