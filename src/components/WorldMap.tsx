import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AlphaFilter, Application, Circle, Container, Graphics, Text } from 'pixi.js';
import type { City, World } from '../api';
import { useI18n } from '../i18n';
import { hexToNumber, multiplierPercent, NEUTRAL_COLOR } from '../theme';
import { UiIcon } from '../art/icons';

const MAP_W = 1600;
const MAP_H = 1000;
const INK = 0x2e261c;
const PAPER = 0xf3e9d2;
const BRASS = 0xb8862f;
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Noto Serif TC", "Songti TC", "PMingLiU", serif';

interface Props {
  world: World;
  colors: Map<string, string>;
  selectedId: string | null;
  myCityIds: Set<string>;
  onSelect: (id: string | null) => void;
  focus: { id: string; n: number } | null;
}

interface CityNode {
  city: City;
  node: Container;
  label: Text;
  radius: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function cityRadius(city: City) {
  return city.multiplier >= 3 ? 8 : city.multiplier >= 1.5 ? 6 : 4.6;
}

/** Programmatic parchment terrain: frame, rivers, mountains and woods kept clear of cities/routes. */
function drawTerrain(layer: Container, world: World) {
  const rand = mulberry32(20261010);
  const g = new Graphics();
  g.rect(0, 0, MAP_W, MAP_H).fill({ color: 0xf1e5c8 });
  for (let i = 0; i < 420; i++) {
    g.circle(rand() * MAP_W, rand() * MAP_H, 0.6 + rand() * 1.4).fill({ color: 0xbfa77a, alpha: 0.18 });
  }
  for (let x = 100; x < MAP_W; x += 100) g.moveTo(x, 0).lineTo(x, MAP_H);
  for (let y = 100; y < MAP_H; y += 100) g.moveTo(0, y).lineTo(MAP_W, y);
  g.stroke({ width: 0.6, color: 0x9c8458, alpha: 0.12 });
  layer.addChild(g);

  // Rivers
  const rivers = new Graphics();
  const riverPaths: [number, number][][] = [];
  const makeRiver = (sx: number, sy: number, ex: number, ey: number, amp: number, freq: number, phase: number) => {
    const path: [number, number][] = [];
    const steps = 48;
    const nx = -(ey - sy);
    const ny = ex - sx;
    const nl = Math.hypot(nx, ny);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = Math.sin(t * Math.PI * freq + phase) * amp + Math.sin(t * Math.PI * freq * 2.7 + phase) * amp * 0.35;
      path.push([sx + (ex - sx) * t + (nx / nl) * w, sy + (ey - sy) * t + (ny / nl) * w]);
    }
    riverPaths.push(path);
  };
  makeRiver(560, -10, 930, 1010, 46, 3.2, 0.6);
  makeRiver(-10, 640, 720, 560, 30, 2.4, 1.9);
  makeRiver(1610, 330, 1080, 470, 26, 2.1, 0.2);
  for (const [w, color, alpha] of [
    [9, 0x7fa1b0, 0.42],
    [3, 0xd5e3e2, 0.75],
  ] as const) {
    for (const path of riverPaths) {
      rivers.moveTo(path[0][0], path[0][1]);
      for (const [x, y] of path.slice(1)) rivers.lineTo(x, y);
    }
    rivers.stroke({ width: w, color, alpha, cap: 'round', join: 'round' });
  }
  layer.addChild(rivers);

  const cityPts = world.cities.map((c) => [c.x, c.y] as const);
  const byId = new Map(world.cities.map((c) => [c.id, c]));
  const segs = world.routes
    .map((r) => [byId.get(r.from), byId.get(r.to)] as const)
    .filter((s): s is readonly [City, City] => !!s[0] && !!s[1]);
  const clear = (x: number, y: number, cityGap: number, routeGap: number) => {
    for (const [cx, cy] of cityPts) if (Math.hypot(cx - x, cy - y) < cityGap) return false;
    for (const [a, b] of segs) if (distToSegment(x, y, a.x, a.y, b.x, b.y) < routeGap) return false;
    for (const path of riverPaths)
      for (let i = 0; i < path.length - 1; i += 2) if (Math.hypot(path[i][0] - x, path[i][1] - y) < 18) return false;
    return true;
  };

  // Mountains: clustered ridges of ink-stroked peaks.
  const mountains = new Graphics();
  const shadows = new Graphics();
  let placed = 0;
  for (let i = 0; i < 2600 && placed < 190; i++) {
    const x = 30 + rand() * (MAP_W - 60);
    const y = 30 + rand() * (MAP_H - 60);
    if (!clear(x, y, 34, 14)) continue;
    placed++;
    const s = 7 + rand() * 9;
    const h = s * (1.1 + rand() * 0.6);
    mountains.poly([x - s, y, x, y - h, x + s, y]).fill({ color: 0xe6d8b6 });
    shadows.poly([x, y - h, x + s, y, x + s * 0.15, y]).fill({ color: 0x9c8a68, alpha: 0.45 });
    mountains.moveTo(x - s, y).lineTo(x, y - h).lineTo(x + s, y);
  }
  mountains.stroke({ width: 1.1, color: 0x6b5d45, alpha: 0.75, join: 'round' });
  layer.addChild(mountains, shadows);

  // Woods: small clusters of round canopies.
  const woods = new Graphics();
  let clumps = 0;
  for (let i = 0; i < 2000 && clumps < 80; i++) {
    const x = 30 + rand() * (MAP_W - 60);
    const y = 30 + rand() * (MAP_H - 60);
    if (!clear(x, y, 26, 10)) continue;
    clumps++;
    for (let k = 0; k < 4; k++) {
      woods.circle(x + (rand() - 0.5) * 16, y + (rand() - 0.5) * 9, 2.6 + rand() * 1.8);
    }
  }
  woods.fill({ color: 0x7e9b6a, alpha: 0.55 });
  layer.addChild(woods);

  const frame = new Graphics();
  frame.rect(6, 6, MAP_W - 12, MAP_H - 12).stroke({ width: 2, color: 0x8a7148, alpha: 0.7 });
  frame.rect(13, 13, MAP_W - 26, MAP_H - 26).stroke({ width: 0.8, color: 0x8a7148, alpha: 0.5 });
  layer.addChild(frame);
}

export function WorldMap({ world, colors, selectedId, myCityIds, onSelect, focus }: Props) {
  const { t, cityName, countryName } = useI18n();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const vpRef = useRef<Container | null>(null);
  const layers = useRef<{ terrain: Container; territory: Container; routes: Container; highlight: Graphics; cities: Container } | null>(null);
  const nodes = useRef(new Map<string, CityNode>());
  const decorations = useRef<Graphics[]>([]);
  const fitScale = useRef(1);
  const userMoved = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number; vx: number; vy: number; moved: number } | null>(null);
  const lastDragDistance = useRef(0);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const myCityIdsRef = useRef(myCityIds);
  myCityIdsRef.current = myCityIds;
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState(false);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);

  const zoom = () => (vpRef.current ? vpRef.current.scale.x / fitScale.current : 1);

  const updateScaleDependent = useCallback(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const z = zoom();
    const k = Math.pow(z, 0.35) / vp.scale.x;
    const sel = selectedRef.current;
    const mine = myCityIdsRef.current;
    const screenK = Math.pow(z, 0.35);
    // Greedy label placement by priority so names never pile on top of each other.
    const priority = (c: City) =>
      c.id === sel ? 0 : mine.has(c.id) ? 1 : c.multiplier >= 3 ? 2 : c.initial ? 3 : c.multiplier >= 1.5 ? 4 : 5;
    const ranked = [...nodes.current.values()].sort((a, b) => priority(a.city) - priority(b.city));
    const taken: [number, number, number, number][] = [];
    for (const n of ranked) {
      n.node.scale.set(k);
      const c = n.city;
      const p = priority(c);
      const eligible = p <= 1 || p === 3 || (p === 2 && z >= 1.5) || (p === 4 && z >= 1.8) || z >= 2.4;
      if (!eligible) {
        n.label.visible = false;
        continue;
      }
      const sx = c.x * vp.scale.x + vp.x;
      const sy = c.y * vp.scale.y + vp.y + (n.radius + 3) * screenK;
      const w = n.label.width * screenK;
      const h = n.label.height * screenK;
      const box: [number, number, number, number] = [sx - w / 2 - 2, sy, sx + w / 2 + 2, sy + h];
      const coversCity = ranked.some((other) => {
        if (other.city.id === c.id) return false;
        const x = other.city.x * vp.scale.x + vp.x;
        const y = other.city.y * vp.scale.y + vp.y;
        const radius = (other.radius + 5) * screenK;
        return box[0] < x + radius && box[2] > x - radius && box[1] < y + radius && box[3] > y - radius;
      });
      const clash = p > 0 && (coversCity || taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]));
      n.label.visible = !clash;
      if (!clash) taken.push(box);
    }
  }, []);

  const clamp = useCallback(() => {
    const app = appRef.current;
    const vp = vpRef.current;
    if (!app || !vp) return;
    const w = app.screen.width;
    const h = app.screen.height;
    const mw = MAP_W * vp.scale.x;
    const mh = MAP_H * vp.scale.y;
    const margin = 60;
    vp.x = mw + margin * 2 < w ? (w - mw) / 2 : Math.min(margin, Math.max(w - mw - margin, vp.x));
    vp.y = mh + margin * 2 < h ? (h - mh) / 2 : Math.min(margin, Math.max(h - mh - margin, vp.y));
  }, []);

  const setScaleAt = useCallback(
    (scale: number, sx: number, sy: number) => {
      const vp = vpRef.current;
      if (!vp) return;
      const min = fitScale.current * 0.85;
      const max = fitScale.current * 6;
      const next = Math.max(min, Math.min(max, scale));
      const wx = (sx - vp.x) / vp.scale.x;
      const wy = (sy - vp.y) / vp.scale.y;
      vp.scale.set(next);
      vp.x = sx - wx * next;
      vp.y = sy - wy * next;
      clamp();
      updateScaleDependent();
    },
    [clamp, updateScaleDependent],
  );

  const fit = useCallback(() => {
    const app = appRef.current;
    const vp = vpRef.current;
    if (!app || !vp) return;
    const w = app.screen.width;
    const h = app.screen.height;
    fitScale.current = Math.max(0.05, Math.min(w / MAP_W, h / MAP_H) * 0.96);
    vp.scale.set(fitScale.current);
    vp.x = (w - MAP_W * fitScale.current) / 2;
    vp.y = (h - MAP_H * fitScale.current) / 2;
    userMoved.current = false;
    updateScaleDependent();
  }, [updateScaleDependent]);

  const zoomBy = useCallback(
    (factor: number) => {
      const app = appRef.current;
      const vp = vpRef.current;
      if (!app || !vp) return;
      userMoved.current = true;
      const w = app.screen.width;
      const h = app.screen.height;
      setScaleAt(vp.scale.x * factor, w / 2, h / 2);
    },
    [setScaleAt],
  );

  // Create the Pixi application once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let initialised = false;
    const app = new Application();
    const observer = new ResizeObserver(() => {
      if (!initialised) return;
      app.renderer.resize(host.clientWidth, host.clientHeight);
      if (!userMoved.current) fit();
      else {
        clamp();
      }
    });
    app
      .init({
        width: Math.max(1, host.clientWidth),
        height: Math.max(1, host.clientHeight),
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        preference: 'webgl',
      })
      .then(() => {
        if (cancelled) {
          app.destroy(true, { children: true });
          return;
        }
        initialised = true;
        appRef.current = app;
        app.canvas.classList.add('world-canvas');
        app.canvas.setAttribute('aria-hidden', 'true');
        host.appendChild(app.canvas);
        const vp = new Container();
        const terrain = new Container();
        const territory = new Container();
        territory.filters = [new AlphaFilter({ alpha: 0.2 })];
        const routes = new Container();
        const highlight = new Graphics();
        const cities = new Container();
        vp.addChild(terrain, territory, routes, highlight, cities);
        app.stage.addChild(vp);
        vpRef.current = vp;
        layers.current = { terrain, territory, routes, highlight, cities };
        observer.observe(host);
        fit();
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setInitError(true);
      });
    return () => {
      cancelled = true;
      observer.disconnect();
      if (initialised) {
        app.destroy(true, { children: true });
      }
      appRef.current = null;
      vpRef.current = null;
      layers.current = null;
      nodes.current.clear();
      setReady(false);
    };
  }, [fit, clamp]);

  // Pan with pointer drag, zoom with the wheel (DOM events on the host).
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !ready) return;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const vp = vpRef.current;
      if (!vp) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: vp.x, vy: vp.y, moved: 0 };
      lastDragDistance.current = 0;
    };
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      const vp = vpRef.current;
      if (!d || !vp || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.moved = Math.max(d.moved, Math.hypot(dx, dy));
      if (d.moved > 4) {
        if (!host.hasPointerCapture(e.pointerId)) host.setPointerCapture(e.pointerId);
        host.classList.add('dragging');
        vp.x = d.vx + dx;
        vp.y = d.vy + dy;
        userMoved.current = true;
        clamp();
        setHover(null);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (drag.current && drag.current.id === e.pointerId) {
        lastDragDistance.current = drag.current.moved;
        drag.current = null;
        host.classList.remove('dragging');
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const vp = vpRef.current;
      if (!vp) return;
      const rect = host.getBoundingClientRect();
      userMoved.current = true;
      setScaleAt(vp.scale.x * Math.exp(-e.deltaY * 0.0016), e.clientX - rect.left, e.clientY - rect.top);
      setHover(null);
    };
    host.addEventListener('pointerdown', onDown);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerup', onUp);
    host.addEventListener('pointercancel', onUp);
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onUp);
      host.removeEventListener('wheel', onWheel);
    };
  }, [ready, clamp, setScaleAt]);

  // Build the scene whenever the public world or ownership changes.
  useEffect(() => {
    const L = layers.current;
    if (!ready || !L) return;
    for (const layer of [L.terrain, L.territory, L.routes, L.cities]) {
      for (const child of layer.removeChildren()) child.destroy({ children: true });
    }
    nodes.current.clear();
    decorations.current = [];
    drawTerrain(L.terrain, world);

    const colorOf = (c: City) => hexToNumber(c.countryId ? colors.get(c.countryId) ?? NEUTRAL_COLOR : NEUTRAL_COLOR);

    // Territory washes
    const byCountry = new Map<string, Graphics>();
    for (const c of world.cities) {
      if (!c.countryId) continue;
      let g = byCountry.get(c.countryId);
      if (!g) {
        g = new Graphics();
        byCountry.set(c.countryId, g);
        L.territory.addChild(g);
      }
      g.circle(c.x, c.y, 52);
    }
    for (const [id, g] of byCountry) g.fill({ color: hexToNumber(colors.get(id) ?? NEUTRAL_COLOR) });

    // Routes
    const byId = new Map(world.cities.map((c) => [c.id, c]));
    const routes = new Graphics();
    for (const r of world.routes) {
      const a = byId.get(r.from);
      const b = byId.get(r.to);
      if (!a || !b) continue;
      routes.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    routes.stroke({ width: 1.3, color: 0x6e5c40, alpha: 0.5 });
    L.routes.addChild(routes);

    // Cities, drawn small-first so prime cities sit on top
    const sorted = [...world.cities].sort((a, b) => a.multiplier - b.multiplier);
    for (const c of sorted) {
      const node = new Container();
      node.position.set(c.x, c.y);
      const r = cityRadius(c);
      const g = new Graphics();
      const color = colorOf(c);
      if (c.multiplier >= 3) {
        g.circle(0, 0, r + 4.5).fill({ color: PAPER, alpha: 0.9 }).stroke({ width: 1.6, color: BRASS });
      }
      if (c.initial) {
        g.moveTo(0, -r).lineTo(0, -r - 12).stroke({ width: 1.3, color: INK });
        g.poly([0, -r - 12, 9, -r - 10, 0, -r - 6.5]).fill({ color }).stroke({ width: 0.8, color: INK });
      }
      g.circle(0, 0, r).fill({ color }).stroke({ width: 1.4, color: INK });
      if (c.multiplier >= 3) {
        g.poly([0, -3.4, 3.4, 0, 0, 3.4, -3.4, 0]).fill({ color: 0xf2d68e }).stroke({ width: 0.8, color: INK });
      } else if (c.multiplier >= 1.5) {
        g.circle(0, 0, r * 0.38).fill({ color: PAPER });
      }
      if (myCityIds.has(c.id)) {
        const ox = r + 3;
        const oy = -r - 1;
        g.poly([ox, oy - 5, ox + 5, oy, ox, oy + 5, ox - 5, oy]).fill({ color: 0xf6edd6 }).stroke({ width: 1.3, color: 0x1f4a3d });
        g.circle(ox, oy, 1.6).fill({ color: 0x1f4a3d });
      }
      node.addChild(g);
      const label = new Text({
        text: cityName(c),
        style: {
          fontFamily: SERIF,
          fontSize: c.multiplier >= 3 ? 13 : 11.5,
          fontWeight: c.multiplier >= 3 ? '700' : '500',
          fill: INK,
          stroke: { color: PAPER, width: 3.2, join: 'round' },
          padding: 6,
        },
      });
      label.anchor.set(0.5, 0);
      label.position.set(0, r + 3);
      node.addChild(label);
      node.eventMode = 'static';
      node.cursor = 'pointer';
      node.hitArea = new Circle(0, 0, Math.max(r + 6, 11));
      node.on('pointertap', () => {
        if (lastDragDistance.current > 4) return;
        onSelectRef.current(c.id);
      });
      node.on('pointerover', (e) => setHover({ id: c.id, x: e.global.x, y: e.global.y }));
      node.on('pointerout', () => setHover((h) => (h?.id === c.id ? null : h)));
      L.cities.addChild(node);
      nodes.current.set(c.id, { city: c, node, label, radius: r });
    }
    updateScaleDependent();
    // Labels follow the locale separately (see below); selection is redrawn too.
  }, [ready, world, colors, myCityIds, updateScaleDependent]);

  // Update label language without rebuilding.
  useEffect(() => {
    for (const n of nodes.current.values()) n.label.text = cityName(n.city);
    updateScaleDependent();
  }, [cityName, ready, world, updateScaleDependent]);

  // Selection: highlight routes and neighbours.
  useEffect(() => {
    const L = layers.current;
    if (!ready || !L) return;
    for (const d of decorations.current) d.destroy();
    decorations.current = [];
    L.highlight.clear();
    if (!selectedId) {
      updateScaleDependent();
      return;
    }
    const sel = nodes.current.get(selectedId);
    if (!sel) return;
    const neighbours: CityNode[] = [];
    for (const r of world.routes) {
      const other = r.from === selectedId ? r.to : r.to === selectedId ? r.from : null;
      if (!other) continue;
      const n = nodes.current.get(other);
      if (!n) continue;
      neighbours.push(n);
      L.highlight.moveTo(sel.city.x, sel.city.y).lineTo(n.city.x, n.city.y);
    }
    L.highlight.stroke({ width: 7, color: BRASS, alpha: 0.18, cap: 'round' });
    for (const n of neighbours) L.highlight.moveTo(sel.city.x, sel.city.y).lineTo(n.city.x, n.city.y);
    L.highlight.stroke({ width: 2.4, color: BRASS, alpha: 0.95, cap: 'round' });
    for (const n of neighbours) {
      const ring = new Graphics();
      ring.circle(0, 0, n.radius + 3).stroke({ width: 1.4, color: BRASS, alpha: 0.9 });
      n.node.addChildAt(ring, 0);
      decorations.current.push(ring);
    }
    const ring = new Graphics();
    ring.circle(0, 0, sel.radius + 6).fill({ color: PAPER, alpha: 0.85 }).stroke({ width: 2.4, color: 0x1f4a3d });
    ring.circle(0, 0, sel.radius + 10).stroke({ width: 1.2, color: BRASS, alpha: 0.9 });
    sel.node.addChildAt(ring, 0);
    decorations.current.push(ring);
    // Bring the selected city above its neighbours.
    L.cities.setChildIndex(sel.node, L.cities.children.length - 1);
    updateScaleDependent();
  }, [ready, selectedId, world, colors, myCityIds, updateScaleDependent]);

  // Animate to a requested city.
  useEffect(() => {
    if (!focus || !ready) return;
    const app = appRef.current;
    const vp = vpRef.current;
    const n = nodes.current.get(focus.id);
    if (!app || !vp || !n) return;
    userMoved.current = true;
    const w = app.screen.width;
    const h = app.screen.height;
    const fromS = vp.scale.x;
    const toS = Math.max(fromS, fitScale.current * 2.2);
    const fromX = vp.x;
    const fromY = vp.y;
    const toX = w / 2 - n.city.x * toS;
    const toY = h / 2 - n.city.y * toS;
    const start = performance.now();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = reduce ? 0 : 380;
    let raf = 0;
    const step = (now: number) => {
      const p = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      if (!vpRef.current) return;
      vp.scale.set(fromS + (toS - fromS) * e);
      vp.x = fromX + (toX - fromX) * e;
      vp.y = fromY + (toY - fromY) * e;
      clamp();
      updateScaleDependent();
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [focus, ready, clamp, updateScaleDependent]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const vp = vpRef.current;
    if (!vp) return;
    const step = 60;
    let handled = true;
    switch (e.key) {
      case '+':
      case '=':
        zoomBy(1.25);
        break;
      case '-':
      case '_':
        zoomBy(0.8);
        break;
      case 'ArrowLeft':
        vp.x += step;
        break;
      case 'ArrowRight':
        vp.x -= step;
        break;
      case 'ArrowUp':
        vp.y += step;
        break;
      case 'ArrowDown':
        vp.y -= step;
        break;
      case '0':
        fit();
        break;
      case 'Escape':
        onSelect(null);
        break;
      default:
        handled = false;
    }
    if (handled) {
      userMoved.current = true;
      e.preventDefault();
      clamp();
    }
  };

  const hoverCity = hover ? world.cities.find((c) => c.id === hover.id) : undefined;
  const hoverCountry = hoverCity?.countryId ? world.countries.find((c) => c.id === hoverCity.countryId) : null;

  return (
    <div className="world-map">
      <div
        ref={hostRef}
        className="world-map__canvas"
        tabIndex={0}
        role="application"
        aria-label={t('world.mapLabel')}
        onKeyDown={onKeyDown}
      />
      {initError && <div className="world-map__error">{t('world.loadFailed')}</div>}
      <div className="map-controls" role="group" aria-label={t('world.zoomIn') + ' / ' + t('world.zoomOut')}>
        <button type="button" className="icon-btn" onClick={() => zoomBy(1.3)} title={t('world.zoomIn')} aria-label={t('world.zoomIn')}>
          <UiIcon kind="plus" />
        </button>
        <button type="button" className="icon-btn" onClick={() => zoomBy(1 / 1.3)} title={t('world.zoomOut')} aria-label={t('world.zoomOut')}>
          <UiIcon kind="minus" />
        </button>
        <button type="button" className="icon-btn" onClick={fit} title={t('world.fit')} aria-label={t('world.fit')}>
          <UiIcon kind="fit" />
        </button>
      </div>
      <Compass />
      {hover && hoverCity && (
        <div className="map-tooltip" style={{ left: hover.x, top: hover.y }} aria-hidden="true">
          <strong>{cityName(hoverCity)}</strong>
          <span>
            {countryName(hoverCountry)} · {multiplierPercent(hoverCity.multiplier)}%
          </span>
        </div>
      )}
    </div>
  );
}

function Compass() {
  return (
    <svg className="map-compass" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
      <circle cx="27" cy="27" r="20" fill="none" stroke="#8a7148" strokeWidth="1" />
      <circle cx="27" cy="27" r="14" fill="none" stroke="#8a7148" strokeWidth="0.6" />
      <path d="M27 5 31 27 27 49 23 27z" fill="#3a3226" />
      <path d="M27 5 31 27H23z" fill="#b23a2e" />
      <path d="M5 27 27 23 49 27 27 31z" fill="#8a7148" opacity="0.7" />
      <text x="27" y="4.5" textAnchor="middle" fontSize="6" fill="#3a3226" fontFamily="serif">N</text>
    </svg>
  );
}
