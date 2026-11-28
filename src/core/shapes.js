/**
 * Parametrik şekil kitaplığı. Hepsi BufferGeometry döndürür; birim metredir.
 * Eksen kuralları:
 *  - lathe, cyl, coilSpring, ribbedCylinder: dönme ekseni Y.
 *  - disc, gear, extrudeProfile: kalınlık ekseni Z, Z=0 merkezli.
 * Gerekirse `xf` ile döndürüp taşıyın, `merge` ile tek geometriye birleştirin
 * (aynı malzemeyi paylaşan alt parçalar tek çizim çağrısı olsun diye).
 */
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Euler,
  Matrix4,
  Quaternion,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LoftGeometry } from 'three/examples/jsm/geometries/LoftGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

/** Geometriyi yerinde dönüştürür: r (Euler, radyan) → s (ölçek) → p (öteleme). */
export function xf(geo, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
  const sc = Array.isArray(s) ? new Vector3(...s) : new Vector3(s, s, s);
  const m = new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), sc);
  geo.applyMatrix4(m);
  return geo;
}

export const box = (w, h, d) => new BoxGeometry(w, h, d);
export const roundedBox = (w, h, d, r = 0.01, seg = 2) =>
  new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
/** Y eksenli silindir. */
export const cyl = (rTop, rBot, h, seg = 24, open = false) => new CylinderGeometry(rTop, rBot, h, seg, 1, open);
export const sphere = (r, w = 20, h = 14) => new SphereGeometry(r, w, h);
/** XY düzleminde halka (eksen Z). */
export const torus = (R, r, radial = 10, tubular = 32, arc = TAU) => new TorusGeometry(R, r, radial, tubular, arc);

/** profile: [[yarıçap, y], ...] — Y ekseni etrafında döndürülür. */
export function lathe(profile, segments = 32) {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(Math.max(r, 0), y)), segments);
}

/** 2B kapalı çokgeni Z boyunca derinlik kadar uzatır, Z=0'a ortalar. holes: [[ [x,y]... ], ...] */
export function extrudeProfile(points, depth, { bevel = 0.004, holes = [], curveSegments = 12 } = {}) {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  for (const h of holes) shape.holes.push(new Path(h.map(([x, y]) => new Vector2(x, y))));
  const b = Math.min(bevel, depth / 3);
  const geo = new ExtrudeGeometry(shape, {
    depth: depth - 2 * b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments,
  });
  geo.translate(0, 0, -(depth - 2 * b) / 2);
  return geo;
}

function circlePath(r, cx = 0, cy = 0, seg = 32, PathCls = Path) {
  const p = new PathCls();
  p.absarc(cx, cy, r, 0, TAU, false);
  return p;
}

/**
 * Delikli disk / flanş (eksen Z). holes: { count, r (delik yarıçapı), radius (delik çemberi) }.
 * vents: true ise iki yüz arasında havalandırma kanalları olan fren diski gibi iki katmanlı yapılır.
 */
export function disc({ outer, inner = 0, thickness, holes = null, vents = false, segments = 48 }) {
  const shape = new Shape();
  shape.absarc(0, 0, outer, 0, TAU, false);
  if (inner > 0) shape.holes.push(circlePath(inner));
  if (holes) {
    for (let i = 0; i < holes.count; i++) {
      const a = (i / holes.count) * TAU;
      shape.holes.push(circlePath(holes.r, Math.cos(a) * holes.radius, Math.sin(a) * holes.radius));
    }
  }
  const mk = (t) => {
    const g = new ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: segments });
    g.translate(0, 0, -t / 2);
    return g;
  };
  if (!vents) return mk(thickness);
  const face = thickness * 0.3;
  const a = mk(face).translate(0, 0, (thickness - face) / 2);
  const b = mk(face).translate(0, 0, -(thickness - face) / 2);
  const parts = [a, b];
  const vaneCount = 36;
  const rIn = Math.max(inner, outer * 0.55);
  for (let i = 0; i < vaneCount; i++) {
    const ang = (i / vaneCount) * TAU;
    const len = outer - rIn - 0.004;
    const v = new BoxGeometry(len, 0.004, thickness - 2 * face);
    v.translate(rIn + len / 2, 0, 0);
    v.rotateZ(ang);
    parts.push(v);
  }
  return merge(parts);
}

/** Düz dişli (eksen Z). Modül m: tepe yarıçapı = m(z+2)/2, kök = m(z−2.5)/2. */
export function gear({ teeth, module: m, width, bore = 0 }) {
  const ra = (m * (teeth + 2)) / 2;
  const rp = (m * teeth) / 2;
  const rf = (m * (teeth - 2.5)) / 2;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * TAU;
    const step = TAU / teeth;
    const prof = [
      [rf, 0],
      [rp, 0.12],
      [ra, 0.22],
      [ra, 0.38],
      [rp, 0.48],
      [rf, 0.6],
    ];
    for (const [r, f] of prof) pts.push([Math.cos(a0 + f * step) * r, Math.sin(a0 + f * step) * r]);
  }
  const holes = bore > 0 ? [circleArr(bore, 24)] : [];
  return extrudeProfile(pts, width, { bevel: Math.min(0.0008, m * 0.1), holes });
}

function circleArr(r, n) {
  const a = [];
  for (let i = 0; i < n; i++) a.push([Math.cos((-i / n) * TAU) * r, Math.sin((-i / n) * TAU) * r]);
  return a;
}

/** Sarmal yay; Y ekseni boyunca y=0'dan y=length'e. Uçlar düzleştirilmiş (kapalı uç). */
export function coilSpring({ radius, wire, turns, length, radial = 8 }) {
  const pts = [];
  const n = Math.ceil(turns * 24);
  const e = Math.min(1, turns / 4); // her uçta sık sarılmış (kapalı) tur
  const active = turns - 2 * e;
  const free = length - wire - 2 * e * wire;
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * turns;
    let y;
    if (s < e) y = s * wire;
    else if (s > turns - e) y = length - wire - (turns - s) * wire;
    else y = e * wire + ((s - e) / active) * free;
    const a = s * TAU;
    pts.push(new Vector3(Math.cos(a) * radius, y + wire / 2, Math.sin(a) * radius));
  }
  return new TubeGeometry(new CatmullRomCurve3(pts), n * 2, wire / 2, radial, false);
}

/** Boru: 3B noktalardan yumuşak eğri. */
export function tube(points, radius, { segments = 48, radial = 8, closed = false, tension = 0.5 } = {}) {
  const curve = new CatmullRomCurve3(
    points.map((p) => (p.isVector3 ? p : new Vector3(...p))),
    closed,
    'catmullrom',
    tension,
  );
  return new TubeGeometry(curve, segments, radius, radial, closed);
}

/** Kanatçıklı silindir (alternatör, elektrik motoru gövdesi gibi). Y ekseni, y=0 merkezli. */
export function ribbedCylinder({ r, h, ribs = 10, depth = r * 0.06 }) {
  const prof = [[0, -h / 2], [r, -h / 2]];
  const n = ribs * 2;
  for (let i = 0; i <= n; i++) {
    const y = -h / 2 + (i / n) * h;
    prof.push([i % 2 === 0 ? r : r + depth, y]);
  }
  prof.push([r, h / 2], [0, h / 2]);
  return lathe(prof, 40);
}

/** Kesitlerden yüzey örer. sections: Vector3 dizilerinin dizisi (hepsi aynı uzunlukta). */
export function loft(sections, { capStart = true, capEnd = true, closed = true } = {}) {
  return new LoftGeometry(sections, { capStart, capEnd, closed });
}

/**
 * Parametrik yüzey yaması: fn(u, v, target:Vector3) → konum. u∈[u0,u1], v∈[v0,v1].
 * Kaporta panelleri gibi aynı yüzeyden kesilmiş parçalar için.
 */
export function patch(fn, [u0, u1], [v0, v1], nu = 24, nv = 12) {
  const pos = [];
  const uv = [];
  const idx = [];
  const p = new Vector3();
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = u0 + ((u1 - u0) * i) / nu;
      const v = v0 + ((v1 - v0) * j) / nv;
      fn(u, v, p);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + nu + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Geometrileri tek geometriye birleştirir; öznitelik setlerini eşitler. */
export function merge(geoms) {
  const list = geoms.filter(Boolean);
  if (list.length === 1) return list[0];
  const anyIndexed = list.some((g) => g.index);
  const anyNonIndexed = list.some((g) => !g.index);
  const norm = list.map((g) => {
    let x = anyIndexed && anyNonIndexed && g.index ? g.toNonIndexed() : g;
    if (!x.getAttribute('normal')) x.computeVertexNormals();
    if (!x.getAttribute('uv')) {
      const n = x.getAttribute('position').count;
      x.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2));
    }
    for (const k of Object.keys(x.attributes)) {
      if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k);
    }
    x.clearGroups();
    return x;
  });
  const out = mergeGeometries(norm, false);
  if (!out) throw new Error('Geometriler birleştirilemedi');
  return out;
}
