// Tumbleworks joints: rope, rod, spring and revolute pin, all solved as
// velocity/position constraints on top of the rigid-body world.

import { add, sub, scale, dot, length, normalize, cross, perp } from './physics.js';

export class RopeJoint {
  // A rope only pulls: it holds two anchor points no farther apart than its
  // rest length, and goes slack otherwise.
  constructor(a, b, localA, localB) {
    this.kind = 'rope';
    this.a = a;
    this.b = b;
    this.localA = localA;
    this.localB = localB;
    this.restLength = length(sub(this.worldB(), this.worldA()));
  }

  worldA() {
    const r = this.a ? rotateLocal(this.a, this.localA) : this.localA;
    return r;
  }

  worldB() {
    return rotateLocal(this.b, this.localB);
  }

  applyForce() {}

  solve() {
    if (!this.a || !this.b) return;
    const pa = this.worldA();
    const pb = this.worldB();
    const delta = sub(pb, pa);
    const dist = length(delta);
    if (dist <= this.restLength || dist < 1e-6) return;
    const n = scale(delta, 1 / dist);
    const totalInv = this.a.invMass + this.b.invMass;
    if (totalInv === 0) return;
    // Positional pull, then kill the separating velocity along the rope.
    const corr = scale(n, (dist - this.restLength) * 0.5);
    this.a.pos = add(this.a.pos, scale(corr, this.a.invMass / totalInv));
    this.b.pos = sub(this.b.pos, scale(corr, this.b.invMass / totalInv));
    this.a.updateWorldVerts();
    this.b.updateWorldVerts();
    const va = add(this.a.vel, scale(perp(sub(pa, this.a.pos)), this.a.angVel));
    const vb = add(this.b.vel, scale(perp(sub(pb, this.b.pos)), this.b.angVel));
    const rel = dot(sub(vb, va), n);
    if (rel > 0) {
      const impulse = rel / totalInv;
      this.a.applyImpulseAt(pa, scale(n, impulse));
      this.b.applyImpulseAt(pb, scale(n, -impulse));
    }
  }
}

export class RodJoint {
  // A stiff bar: the two anchors stay at a fixed distance.
  constructor(a, b, localA, localB) {
    this.kind = 'rod';
    this.a = a;
    this.b = b;
    this.localA = localA;
    this.localB = localB;
    this.restLength = length(sub(this.worldB(), this.worldA()));
  }

  worldA() {
    return rotateLocal(this.a, this.localA);
  }

  worldB() {
    return rotateLocal(this.b, this.localB);
  }

  applyForce() {}

  solve() {
    const pa = this.worldA();
    const pb = this.worldB();
    const delta = sub(pb, pa);
    const dist = length(delta);
    if (dist < 1e-6) return;
    const n = scale(delta, 1 / dist);
    const totalInv = this.a.invMass + this.b.invMass;
    if (totalInv === 0) return;
    const corr = scale(n, (dist - this.restLength) * 0.5);
    this.a.pos = add(this.a.pos, scale(corr, this.a.invMass / totalInv));
    this.b.pos = sub(this.b.pos, scale(corr, this.b.invMass / totalInv));
    this.a.updateWorldVerts();
    this.b.updateWorldVerts();
    const va = add(this.a.vel, scale(perp(sub(pa, this.a.pos)), this.a.angVel));
    const vb = add(this.b.vel, scale(perp(sub(pb, this.b.pos)), this.b.angVel));
    const rel = dot(sub(vb, va), n);
    const impulse = rel / totalInv;
    this.a.applyImpulseAt(pa, scale(n, impulse));
    this.b.applyImpulseAt(pb, scale(n, -impulse));
  }
}

export class SpringJoint {
  // A spring pulls both anchors toward its rest length with Hooke's law.
  constructor(a, b, localA, localB, stiffness = 0.02, damping = 0.12) {
    this.kind = 'spring';
    this.a = a;
    this.b = b;
    this.localA = localA;
    this.localB = localB;
    this.restLength = length(sub(this.worldB(), this.worldA()));
    this.stiffness = stiffness;
    this.damping = damping;
  }

  worldA() {
    return rotateLocal(this.a, this.localA);
  }

  worldB() {
    return rotateLocal(this.b, this.localB);
  }

  applyForce(h) {
    const pa = this.worldA();
    const pb = this.worldB();
    const delta = sub(pb, pa);
    const dist = length(delta);
    if (dist < 1e-6) return;
    const n = scale(delta, 1 / dist);
    const va = add(this.a.vel, scale(perp(sub(pa, this.a.pos)), this.a.angVel));
    const vb = add(this.b.vel, scale(perp(sub(pb, this.b.pos)), this.b.angVel));
    const relSpeed = dot(sub(vb, va), n);
    const force = (dist - this.restLength) * this.stiffness * 120 + relSpeed * this.damping * 6;
    const f = scale(n, force);
    if (!this.a.isStatic) {
      this.a.vel = add(this.a.vel, scale(f, this.a.invMass * h));
      this.a.wake();
    }
    if (!this.b.isStatic) {
      this.b.vel = sub(this.b.vel, scale(f, this.b.invMass * h));
      this.b.wake();
    }
  }

  solve() {}
}

export class PinJoint {
  // A revolute pin: one anchor point on body A stays glued to one anchor
  // point on body B (or to a fixed world point when b is null).
  constructor(a, b, localA, localB) {
    this.kind = 'pin';
    this.a = a;
    this.b = b; // null means a fixed world anchor
    this.localA = localA;
    this.localB = localB; // world point when b is null
  }

  worldA() {
    return rotateLocal(this.a, this.localA);
  }

  worldB() {
    if (!this.b) return this.localB;
    return rotateLocal(this.b, this.localB);
  }

  applyForce() {}

  solve() {
    const pa = this.worldA();
    const pb = this.worldB();
    const delta = sub(pb, pa);
    const err = length(delta);
    if (err < 0.01) return;
    const n = scale(delta, 1 / err);
    const invA = this.a.invMass;
    const invB = this.b ? this.b.invMass : 0;
    const totalInv = invA + invB;
    if (totalInv === 0) return;
    const corr = scale(n, err * 0.5);
    this.a.pos = add(this.a.pos, scale(corr, invA / totalInv));
    if (this.b) this.b.pos = sub(this.b.pos, scale(corr, invB / totalInv));
    this.a.updateWorldVerts();
    if (this.b) this.b.updateWorldVerts();
    const va = add(this.a.vel, scale(perp(sub(pa, this.a.pos)), this.a.angVel));
    const vb = this.b
      ? add(this.b.vel, scale(perp(sub(pb, this.b.pos)), this.b.angVel))
      : { x: 0, y: 0 };
    const rel = sub(vb, va);
    // Zero the relative velocity: impulse is negative because applying
    // +impulse to B and -impulse to A changes (vb - va) by +impulse * totalInv.
    const impulse = scale(rel, -1 / totalInv);
    this.a.applyImpulseAt(pa, scale(impulse, -1));
    if (this.b) this.b.applyImpulseAt(pb, impulse);
  }
}

function rotateLocal(body, local) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return {
    x: body.pos.x + local.x * c - local.y * s,
    y: body.pos.y + local.x * s + local.y * c,
  };
}

// Convert a world point into a body's local frame.
export function toLocal(body, worldPoint) {
  const d = sub(worldPoint, body.pos);
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  return { x: d.x * c - d.y * s, y: d.x * s + d.y * c };
}

export function makeLink(kind, a, b, pointA, pointB) {
  const localA = toLocal(a, pointA);
  const localB = toLocal(b, pointB);
  if (kind === 'rope') return new RopeJoint(a, b, localA, localB);
  if (kind === 'rod') return new RodJoint(a, b, localA, localB);
  return new SpringJoint(a, b, localA, localB);
}

export function makePin(a, b, pointA, pointB) {
  const localA = toLocal(a, pointA);
  if (!b) return new PinJoint(a, null, localA, pointA);
  return new PinJoint(a, b, localA, toLocal(b, pointB));
}
