// 只使用随页面发布的线路拓扑。换乘与首末段的权重仅用于比较路径，不推算班次、耗时和票价。
const metroRoutePlanner = (() => {
  let cache;
  const clean = s => String(s || '').trim().replace(/\s+/g, '').replace(/^上海市/, '').replace(/^(?:地铁)?\d+号线/, '')
    .replace(/(?:地铁)?(?:\d+号线)?[（(]?地铁站[）)]?(?:\d+[A-Z]?号?口)?$/i, '')
    .replace(/(?:地铁)?站(?:\d+[A-Z]?号?口)?$/i, '');
  const label = s => s.endsWith('站') ? s : s + '站';
  function prepare(data) {
    const names = new Map(), edges = data.stations.map(() => []);
    data.stations.forEach(({name}, i) => {
      for (const k of new Set([clean(name), ...name.split('·').map(clean)])) {
        if (!k) continue;
        if (!names.has(k)) names.set(k, []);
        names.get(k).push(i);
      }
    });
    // 同名站可能分处不同地点。只按线路给出的站点编号相连，保留 4 号线首尾和不同支线。
    data.lines.forEach(({stops}, line) => {
      for (let j = 1; j < stops.length; j++) {
        const a = stops[j-1], b = stops[j];
        if (!edges[a] || !edges[b] || a === b) continue;
        edges[a].push({to:b, line});
        edges[b].push({to:a, line});
      }
    });
    return {data, names, edges};
  }
  function nearby(p, graph) {
    const x = Number(p?.lon), y = Number(p?.lat);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !x || !y) {
      return (graph.names.get(clean(p?.name)) || []).map(id => ({id, km:0}));
    }
    const scale = 111.32 * Math.cos(y * Math.PI / 180);
    const list = graph.data.stations.map((s,id) =>
      ({id, km: Math.hypot((s.lon - x) * scale, (s.lat - y) * 111.2)}))
      .filter(s => s.km <= 18 && graph.edges[s.id].length).sort((a,b) => a.km-b.km);
    // 已明确选中站点时固定该站。选中普通地点时，允许稍远但能少换车的备选车站。
    if (list.length < 2 || list[0].km < .1 || clean(p.name) === clean(graph.data.stations[list[0].id].name)) return list.slice(0,1);
    return list.filter((s,i) => !i || s.km < Math.min(1.2, list[0].km + .5)).slice(0,3);
  }
  function plan(graph, from, to) {
    const ends = new Map(to.map(a => [a.id, a.km]));
    const open = new Set(), best = new Map(), lines = graph.data.lines;
    let finish, cost = Infinity;
    // Dijkstra 状态同时区分车站和乘坐线路。这样可保留少换乘但多一两站的路径。
    function add(id, line, score, prev, access) {
      const k = id * (lines.length + 1) + line + 1;
      if (score >= cost || (best.has(k) && best.get(k).score <= score)) return;
      best.set(k, {id, line, score, prev, access});
      open.add(k);
    }
    for (const a of from) add(a.id, -1, 7*a.km, null, a.km);
    while (open.size) {
      let key, top = Infinity;
      for (const k of open) {
        const v = best.get(k).score;
        if (v < top) { key = k; top = v; }
      }
      if (top >= cost) break;
      open.delete(key);
      const s = best.get(key);
      if (ends.has(s.id) && top + 7*ends.get(s.id) < cost) {
        cost = top + 7*ends.get(s.id);
        finish = s;
      }
      for (const e of graph.edges[s.id]) {
        const change = s.line < 0 || s.line === e.line ? 0 : lines[s.line].name === lines[e.line].name ? 1.5 : 3.5;
        add(e.to, e.line, top + 1 + change, s, s.access);
      }
    }
    if (!finish) return null;
    const path = [];
    for (let p = finish; p; p = p.prev) path.push(p);
    return {path:path.reverse(), first:finish.access, last:ends.get(finish.id)};
  }
  const distance = km => '直线约 ' + (km < 1 ? Math.round(km*100)*10 + ' 米' : km.toFixed(1) + ' 公里');
  return function metroTrip(a,b) {
    if (!a || !b || typeof METRO === 'undefined' || !METRO?.stations?.length || !METRO.lines?.length) return null;
    if (cache?.data !== METRO) cache = prepare(METRO);
    const start = nearby(a,cache), end = nearby(b,cache);
    if (!start.length || !end.length) return null;
    const trip = plan(cache, start, end);
    if (!trip) return null;
    const {path, first, last} = trip;
    const station = i => label(METRO.stations[path[i].id].name);
    const initial = station(0), final = station(path.length-1);
    if (path.length === 1) {
      return {source:'metro', summary:'两端靠近同一站 · ' + initial, steps:[
        '两端对应的地铁站都是' + initial + '，建议直接查看步行或公交路线。',
        ...[first >= .1 && '出发地距车站' + distance(first) + '。', last >= .1 && '目的地距车站' + distance(last) + '。'].filter(Boolean)
      ]};
    }
    const steps = [first >= .1 ? (first > 1 ? '乘公交或打车接驳至' : '前往') + initial + '进站，距起点' + distance(first) + '。' : '从' + initial + '进站。'];
    const names = [];
    let branch = false;
    for (let i = 1; i < path.length;) {
      const line = path[i].line, name = METRO.lines[line].name;
      let j = i;
      while (j+1 < path.length && path[j+1].line === line) j++;
      let action = '乘坐';
      if (names.at(-1) === name) {
        branch = true;
        action = '在' + station(i-1) + '核对支线方向，按指引继续乘坐或换乘';
      } else {
        if (names.length) action = '在' + station(i-1) + '换乘';
        names.push(name);
      }
      // 用相邻站指示行车方向，避免将环线、支线和区间车说成固定终点。
      const via = j === i ? '' : '（下一站' + station(i) + '）';
      steps.push(action + name + via + '，坐 ' + (j-i+1) + ' 站到' + station(j) + '。');
      i = j+1;
    }
    steps.push('从' + final + '出站' + (last >= .1 ? '，距目的地' + distance(last) + (last > 1 ? '，建议公交或打车接驳' : '，按地图指引步行') : '') + '。');
    if (names.includes('市域机场线')) steps.push('市域机场线的班次和计费方式请单独核对。');
    const changes = names.length - 1;
    const description = changes ? '换乘 ' + changes + ' 次' : branch ? '注意支线方向' : '无需换乘';
    return {source:'metro', summary:names.join(' → ') + ' · ' + (path.length-1) + ' 站 · ' + description, steps};
  };
})();
function metroTrip(a,b) { return metroRoutePlanner(a,b); }
