// Tumbleworks physics core: convex-polygon rigid bodies, SAT collision,
// sequential impulses with warm starting, sleeping, and blast forces.
// Written from scratch for this entry. No external library.

export function vec(x, y) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(a, s) {
  return { x: a.x * s, y: a.y * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function length(a) {
  return Math.hypot(a.x, a.y);
}

export function normalize(a) {
  const l = length(a) || 1;
  return { x: a.x / l, y: a.y / l };
}

export function rotate(p, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

export function perp(a) {
  return { x: -a.y, y: a.x };
}

// Deterministic small RNG (mulberry32) for shot scenes and shatter shards.
export function makeRng(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

let nextBodyId = 1;

export function polygonArea(verts) {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function polygonCentroid(verts) {
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const cr = p.x * q.y - q.x * p.y;
    a += cr;
    cx += (p.x + q.x) * cr;
    cy += (p.y + q.y) * cr;
  }
  a *= 0.5;
  if (Math.abs(a) < 1e-6) return { x: 0, y: 0 };
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

// Standard convex shapes built around their own centre.
export function boxVerts(w, h) {
  return [
    { x: -w / 2, y: -h / 2 },
    { x: w / 2, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
  ];
}

export function circleVerts(r, sides = 14) {
  const out = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return out;
}

export function triangleVerts(r) {
  return [
    { x: 0, y: -r },
    { x: r * 0.9, y: r * 0.7 },
    { x: -r * 0.9, y: r * 0.7 },
  ];
}

export function plankVerts(w, h) {
  return boxVerts(w, h);
}

export function starVerts(r, points = 5) {
  // A simple convex-ish star approximated as a decagon ring (kept convex by
  // using the outer tips only, so SAT stays valid).
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.62;
    out.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
  }
  return out;
}

export class Body {
  constructor(opts) {
    this.id = nextBodyId++;
    this.label = opts.label || 'part';
    this.shape = opts.shape || 'box';
    this.material = opts.material || 'wood';
    this.verts = opts.verts; // local vertices, centred on centroid
    this.pos = { x: opts.x || 0, y: opts.y || 0 };
    this.angle = opts.angle || 0;
    this.vel = { x: 0, y: 0 };
    this.angVel = 0;
    this.friction = opts.friction ?? 0.5;
    this.restitution = opts.restitution ?? 0.2;
    this.density = opts.density ?? 0.0012;
    this.isStatic = !!opts.isStatic;
    this.isSensor = !!opts.isSensor;
    this.group = opts.group || 0; // nonzero: bodies sharing a group never collide
    this.isCircle = opts.shape === 'ball';
    this.radius = this.isCircle ? Math.max(0, ...this.verts.map((v) => Math.hypot(v.x, v.y))) : 0;
    this.sleeping = this.isStatic;
    this.sleepTime = 0;
    this.userData = opts.userData || null;
    this.broken = false;
    const area = Math.abs(polygonArea(this.verts));
    const mass = this.isStatic ? 0 : Math.max(area * this.density, 0.05);
    this.mass = mass;
    this.invMass = this.isStatic ? 0 : 1 / mass;
    // Moment of inertia about the centroid, polygon formula.
    let num = 0;
    let den = 0;
    for (let i = 0; i < this.verts.length; i++) {
      const p = this.verts[i];
      const q = this.verts[(i + 1) % this.verts.length];
      const cr = Math.abs(p.x * q.y - q.x * p.y);
      num += cr * (dot(p, p) + dot(p, q) + dot(q, q));
      den += cr;
    }
    const inertia = den > 0 ? (mass * num) / (6 * den) : mass * 100;
    this.inertia = inertia;
    this.invInertia = this.isStatic ? 0 : 1 / inertia;
    this.worldVerts = [];
    this.updateWorldVerts();
  }

  updateWorldVerts() {
    this.worldVerts = this.verts.map((v) => {
      const r = rotate(v, this.angle);
      return { x: this.pos.x + r.x, y: this.pos.y + r.y };
    });
  }

  wake() {
    if (this.isStatic) return;
    this.sleeping = false;
    this.sleepTime = 0;
  }

  applyImpulseAt(point, impulse) {
    if (this.isStatic) return;
    const kick = length(impulse) * this.invMass;
    const r = sub(point, this.pos);
    const spin = Math.abs(cross(r, impulse)) * this.invInertia;
    // Only a real kick wakes a sleeper: the solver's own resting-contact
    // impulses (small kicks, corner-lever spins under ~1) must not keep
    // resetting the sleep timer.
    if (kick > 80 || spin > 2.5) this.wake();
    this.vel.x += impulse.x * this.invMass;
    this.vel.y += impulse.y * this.invMass;
    this.angVel += cross(r, impulse) * this.invInertia;
  }

  speed() {
    return Math.hypot(this.vel.x, this.vel.y);
  }
}

function pointInPolygon(p, verts) {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const a = verts[i];
    const b = verts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function projectVerts(verts, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of verts) {
    const d = dot(v, axis);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function supportPoint(verts, dir) {
  let best = verts[0];
  let bestD = -Infinity;
  for (const v of verts) {
    const d = dot(v, dir);
    if (d > bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

function closestPointOnSegment(p, a, b) {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  if (len2 < 1e-9) return a;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2));
  return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}

// Circle vs convex polygon: the closest point on the polygon to the circle
// centre decides the contact. Normal points from the circle toward the
// polygon; depth is how far the circle sinks past the polygon's edge.
function circlePolygonHit(circle, poly) {
  const c = circle.pos;
  const verts = poly.worldVerts;
  let best = verts[0];
  let bestD2 = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const p = closestPointOnSegment(c, verts[i], verts[(i + 1) % verts.length]);
    const d2 = (c.x - p.x) * (c.x - p.x) + (c.y - p.y) * (c.y - p.y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  const dist = Math.sqrt(bestD2);
  const inside = pointInPolygon(c, verts);
  if (!inside && dist >= circle.radius) return null;
  if (inside) {
    const dir = dist > 1e-6 ? scale(sub(c, best), 1 / dist) : { x: 0, y: -1 };
    return { normal: scale(dir, -1), depth: circle.radius + dist, point: best };
  }
  const dir = dist > 1e-6 ? scale(sub(best, c), 1 / dist) : { x: 0, y: -1 };
  return { normal: dir, depth: circle.radius - dist, point: best };
}

// Collision dispatcher: circles get exact circle tests (a polygon "ball"
// loses energy at every vertex when it rolls), polygons keep SAT.
function collide(a, b) {
  if (a.isCircle && b.isCircle) {
    const d = sub(b.pos, a.pos);
    const dist = length(d);
    const depth = a.radius + b.radius - dist;
    if (depth <= 0) return null;
    const normal = dist > 1e-6 ? scale(d, 1 / dist) : { x: 0, y: -1 };
    const point = { x: (a.pos.x + b.pos.x) / 2, y: (a.pos.y + b.pos.y) / 2 };
    return { normal, depth, point };
  }
  if (a.isCircle) return circlePolygonHit(a, b);
  if (b.isCircle) {
    const hit = circlePolygonHit(b, a);
    if (!hit) return null;
    return { normal: scale(hit.normal, -1), depth: hit.depth, point: hit.point };
  }
  return satCollide(a, b);
}

// SAT test between two convex bodies. Returns null or { normal, depth }.
export function satCollide(a, b) {
  let bestOverlap = Infinity;
  let bestAxis = null;
  const polys = [a.worldVerts, b.worldVerts];
  for (let pi = 0; pi < 2; pi++) {
    const verts = polys[pi];
    for (let i = 0; i < verts.length; i++) {
      const p = verts[i];
      const q = verts[(i + 1) % verts.length];
      const edge = sub(q, p);
      const axis = normalize(perp(edge));
      const pa = projectVerts(a.worldVerts, axis);
      const pb = projectVerts(b.worldVerts, axis);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return null;
      if (overlap < bestOverlap) {
        bestOverlap = overlap;
        bestAxis = axis;
      }
    }
  }
  // Normal must point from A toward B.
  const centre = sub(b.pos, a.pos);
  if (dot(bestAxis, centre) < 0) bestAxis = scale(bestAxis, -1);
  return { normal: bestAxis, depth: bestOverlap };
}

function faceNormals(verts) {
  // Outward normal per edge, chosen by pointing away from the centroid.
  const cx = verts.reduce((s, v) => s + v.x, 0) / verts.length;
  const cy = verts.reduce((s, v) => s + v.y, 0) / verts.length;
  const out = [];
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const edge = sub(q, p);
    let n = normalize(perp(edge));
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    if (dot(n, sub(mid, { x: cx, y: cy })) < 0) n = scale(n, -1);
    out.push({ a: p, b: q, n });
  }
  return out;
}

// Clip a segment to the strip in front of plane (point, normal): keep the
// part with dot(p - point, normal) <= 0. Returns 0-2 points; a single
// point is just tested against the plane.
function clipSegment(seg, point, normal) {
  if (seg.length === 0) return [];
  if (seg.length === 1) {
    return dot(sub(seg[0], point), normal) <= 0 ? [seg[0]] : [];
  }
  const d0 = dot(sub(seg[0], point), normal);
  const d1 = dot(sub(seg[1], point), normal);
  const out = [];
  if (d0 <= 0) out.push(seg[0]);
  if (d1 <= 0) out.push(seg[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({ x: seg[0].x + (seg[1].x - seg[0].x) * t, y: seg[0].y + (seg[1].y - seg[0].y) * t });
  }
  return out;
}

function collectContacts(a, b, normal) {
  const pts = [];
  for (const v of a.worldVerts) {
    if (pointInPolygon(v, b.worldVerts)) pts.push(v);
  }
  for (const v of b.worldVerts) {
    if (pointInPolygon(v, a.worldVerts)) pts.push(v);
  }
  if (pts.length < 2) {
    // Face clipping: the reference face is the one most aligned with the
    // collision normal; clip the other body's most opposing face against
    // it. This gives two real support points for a body straddling two
    // supporters, where vertex tests alone find none.
    const facesA = faceNormals(a.worldVerts);
    const facesB = faceNormals(b.worldVerts);
    let bestA = facesA[0];
    let bestB = facesB[0];
    for (const f of facesA) if (dot(f.n, normal) > dot(bestA.n, normal)) bestA = f;
    for (const f of facesB) if (dot(f.n, scale(normal, -1)) > dot(bestB.n, scale(normal, -1))) bestB = f;
    const refIsA = dot(bestA.n, normal) >= dot(bestB.n, scale(normal, -1));
    const ref = refIsA ? bestA : bestB;
    const inc = refIsA ? bestB : bestA;
    const tangent = normalize(sub(ref.b, ref.a));
    let clipped = clipSegment([inc.a, inc.b], ref.a, scale(tangent, -1));
    clipped = clipSegment(clipped, ref.b, tangent);
    for (const p of clipped) {
      if (dot(sub(p, ref.a), ref.n) <= 1.5) pts.push(p);
    }
  }
  if (pts.length === 0) {
    const pa = supportPoint(a.worldVerts, normal);
    const pb = supportPoint(b.worldVerts, scale(normal, -1));
    pts.push({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
  }
  // Dedupe near-identical points, then keep at most the two farthest apart.
  const uniq = [];
  for (const p of pts) {
    if (!uniq.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 4)) uniq.push(p);
  }
  if (uniq.length > 2) {
    let far = [uniq[0], uniq[1]];
    let farD = -1;
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const d = Math.hypot(uniq[i].x - uniq[j].x, uniq[i].y - uniq[j].y);
        if (d > farD) {
          farD = d;
          far = [uniq[i], uniq[j]];
        }
      }
    }
    return far;
  }
  return uniq;
}

export class World {
  constructor() {
    this.bodies = [];
    this.joints = [];
    this.gravity = { x: 0, y: 980 };
    this.contacts = new Map(); // pair key -> [{point, jn, jt}]
    this.onImpact = null; // (bodyA, bodyB, speed, point) => void
    this.onShatter = null; // (body, point) => void
    this.shatterQueue = [];
    this.time = 0;
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
    for (const key of [...this.contacts.keys()]) {
      if (key.startsWith(`${body.id}-`) || key.endsWith(`-${body.id}`)) {
        this.contacts.delete(key);
      }
    }
  }

  addJoint(joint) {
    this.joints.push(joint);
    return joint;
  }

  clear() {
    this.bodies = [];
    this.joints = [];
    this.contacts.clear();
    this.shatterQueue = [];
  }

  explode(x, y, radius, power) {
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const d = sub(b.pos, { x, y });
      const dist = length(d);
      if (dist > radius + 60) continue;
      const fall = Math.max(0, 1 - dist / radius);
      const dir = dist > 1 ? scale(d, 1 / dist) : { x: 0, y: -1 };
      const impulse = scale(dir, power * fall * (0.6 + 0.4 * (b.mass / 20)));
      b.applyImpulseAt(b.pos, impulse);
      if (b.material === 'glass' && fall > 0.45) this.shatterQueue.push(b);
    }
  }

  step(dt) {
    this.time += dt;
    // CCD-lite: split the step when the fastest body would move too far.
    let maxMove = 0;
    for (const b of this.bodies) {
      if (b.sleeping) continue;
      maxMove = Math.max(maxMove, b.speed() * dt, Math.abs(b.angVel) * dt * 40);
    }
    const substeps = Math.min(6, Math.max(1, Math.ceil(maxMove / 7)));
    const h = dt / substeps;
    for (let s = 0; s < substeps; s++) this.substep(h);
    this.finishShatters();
  }

  substep(h) {
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.vel.x += this.gravity.x * h;
      b.vel.y += this.gravity.y * h;
      // Mild air drag, as a per-second rate so it stays mild at any step size.
      const linDrag = Math.pow(0.98, h);
      const angDrag = Math.pow(0.99, h);
      b.vel.x *= linDrag;
      b.vel.y *= linDrag;
      b.angVel *= angDrag;
    }
    for (const j of this.joints) j.applyForce(h);
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.pos.x += b.vel.x * h;
      b.pos.y += b.vel.y * h;
      b.angle += b.angVel * h;
      b.updateWorldVerts();
    }
    this.solveCollisions(h);
    for (const j of this.joints) j.solve(h);
    // Sleeping bookkeeping.
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      if (b.sleeping) {
        // Safety: a sleeper that somehow picked up speed must wake.
        if (b.speed() > 5 || Math.abs(b.angVel) > 0.1) b.wake();
        continue;
      }
      if (b.speed() < 5 && Math.abs(b.angVel) < 0.06) {
        b.sleepTime += h;
        if (b.sleepTime > 0.6) {
          b.sleeping = true;
          b.vel.x = 0;
          b.vel.y = 0;
          b.angVel = 0;
        }
      } else {
        b.sleepTime = 0;
      }
    }
  }

  solveCollisions(h) {
    const bodies = this.bodies;
    // Phase 1: find every contact manifold and warm-start it.
    const manifolds = [];
    const seenPairs = new Set();
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (a.isStatic && b.isStatic) continue;
        if (a.isSensor || b.isSensor) continue;
        if (a.group !== 0 && a.group === b.group) continue;
        const ra = this.boundingRadius(a);
        const rb = this.boundingRadius(b);
        if (Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y) > ra + rb + 2) continue;
        const hit = collide(a, b);
        if (!hit) continue;
        const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
        seenPairs.add(key);
        // A circle contact has one exact point; polygons use the manifold.
        const points = hit.point ? [hit.point] : collectContacts(a, b, hit.normal);
        const cached = this.contacts.get(key) || [];
        // Restitution bias is fixed from the pre-solve approach speed: if it
        // were recomputed from the current velocity every iteration, each
        // pass would shrink the bounce by the restitution factor again.
        const vn0 = dot(sub(b.vel, a.vel), hit.normal);
        const rest = Math.max(a.restitution, b.restitution);
        // Bounce only for a FRESH impact: a contact that already existed
        // last substep is a resting stack, and re-bouncing it every step
        // pumps energy up the stack until it topples.
        const isNew = !this.contacts.has(key);
        const bias = isNew && vn0 < -90 ? -rest * vn0 : 0;
        const contacts = points.map((p) => {
          const warm = cached.find((c) => Math.hypot(c.point.x - p.x, c.point.y - p.y) < 8);
          return { point: p, jn: warm ? warm.jn : 0, jt: warm ? warm.jt : 0, bias };
        });
        for (const c of contacts) {
          if (c.jn !== 0) this.applyContactImpulse(a, b, c.point, hit.normal, c.jn, c.jt);
        }
        manifolds.push({ a, b, key, normal: hit.normal, depth: hit.depth, contacts });
      }
    }
    // Phase 2: several global passes over every manifold, so a stack's
    // lower contacts are re-solved after the upper ones push down on them.
    for (let it = 0; it < 8; it++) {
      for (const m of manifolds) {
        for (const c of m.contacts) {
          this.solveContact(m.a, m.b, c.point, m.normal, c, h);
        }
      }
    }
    // Phase 3: positional correction and bookkeeping, once per manifold.
    for (const m of manifolds) {
      const { a, b } = m;
      const totalInv = a.invMass + b.invMass;
      if (totalInv > 0) {
        const push = Math.max(m.depth - 0.4, 0) * 0.75;
        const corr = scale(m.normal, push / totalInv);
        if (!a.isStatic) {
          a.pos = sub(a.pos, scale(corr, a.invMass));
          a.updateWorldVerts();
        }
        if (!b.isStatic) {
          b.pos = add(b.pos, scale(corr, b.invMass));
          b.updateWorldVerts();
        }
      }
      this.contacts.set(
        m.key,
        m.contacts.map((c) => ({ point: c.point, jn: c.jn, jt: c.jt }))
      );
      const relSpeed = Math.abs(dot(sub(b.vel, a.vel), m.normal));
      if (relSpeed > 30) {
        if (a.sleeping) a.wake();
        if (b.sleeping) b.wake();
      }
      if (relSpeed > 60 && this.onImpact) {
        this.onImpact(a, b, relSpeed, m.contacts[0].point);
      }
      if (relSpeed > 300) {
        if (a.material === 'glass' && !a.isStatic) this.shatterQueue.push(a);
        if (b.material === 'glass' && !b.isStatic) this.shatterQueue.push(b);
      }
    }
    for (const key of [...this.contacts.keys()]) {
      if (!seenPairs.has(key)) this.contacts.delete(key);
    }
  }

  boundingRadius(b) {
    let r = 0;
    for (const v of b.verts) r = Math.max(r, Math.hypot(v.x, v.y));
    return r;
  }

  applyContactImpulse(a, b, point, normal, jn, jt) {
    const tangent = perp(normal);
    const impulse = add(scale(normal, jn), scale(tangent, jt));
    a.applyImpulseAt(point, scale(impulse, -1));
    b.applyImpulseAt(point, impulse);
  }

  solveContact(a, b, point, normal, contact, h) {
    const ra = sub(point, a.pos);
    const rb = sub(point, b.pos);
    const va = add(a.vel, scale(perp(ra), a.angVel));
    const vb = add(b.vel, scale(perp(rb), b.angVel));
    const rv = sub(vb, va);
    const vn = dot(rv, normal);
    const tangent = perp(normal);
    const rnA = cross(ra, normal);
    const rnB = cross(rb, normal);
    const rtA = cross(ra, tangent);
    const rtB = cross(rb, tangent);
    const kn = a.invMass + b.invMass + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
    const kt = a.invMass + b.invMass + rtA * rtA * a.invInertia + rtB * rtB * b.invInertia;
    if (kn <= 0) return;
    // Target separation speed, fixed for this step (see solveCollisions):
    // a real hit bounces back, resting contact just stops approaching.
    const djn = ((contact.bias ?? 0) - vn) / kn;
    const newJn = Math.max(0, contact.jn + djn);
    const appliedJn = newJn - contact.jn;
    contact.jn = newJn;
    this.applyContactImpulse(a, b, point, normal, appliedJn, 0);
    // Friction from the velocity AFTER the normal impulse: using the stale
    // pre-impulse value makes friction chase its own tail in tall stacks.
    const va2 = add(a.vel, scale(perp(sub(point, a.pos)), a.angVel));
    const vb2 = add(b.vel, scale(perp(sub(point, b.pos)), b.angVel));
    const vt = dot(sub(vb2, va2), tangent);
    const mu = Math.sqrt(a.friction * b.friction);
    const djt = -vt / kt;
    const maxFriction = mu * contact.jn;
    const newJt = Math.max(-maxFriction, Math.min(maxFriction, contact.jt + djt));
    const appliedJt = newJt - contact.jt;
    contact.jt = newJt;
    this.applyContactImpulse(a, b, point, normal, 0, appliedJt);
  }

  finishShatters() {
    if (this.shatterQueue.length === 0) return;
    const unique = [...new Set(this.shatterQueue)];
    this.shatterQueue = [];
    for (const b of unique) {
      if (b.broken || !this.bodies.includes(b)) continue;
      b.broken = true;
      if (this.onShatter) this.onShatter(b, b.pos);
      this.removeBody(b);
    }
  }
}
