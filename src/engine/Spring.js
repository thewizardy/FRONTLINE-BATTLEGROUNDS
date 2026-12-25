/**
 * Critically damped Hooke's Law spring physics solver (3D vector spring).
 * Drives viewmodel sway, walk bob, landing dip, ADS alignment, and recoil recovery.
 */
export class Spring {
  constructor(stiffness = 180, damping = 18, mass = 1) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.mass = Math.max(0.05, mass);

    this.x = 0;
    this.y = 0;
    this.z = 0;

    this.vx = 0;
    this.vy = 0;
    this.vz = 0;

    this.tx = 0;
    this.ty = 0;
    this.tz = 0;
  }

  /**
   * Apply an instantaneous impulse (velocity kick) to the spring.
   */
  shove(x = 0, y = 0, z = 0) {
    this.vx += x;
    this.vy += y;
    this.vz += z;
  }

  setTarget(x = 0, y = 0, z = 0) {
    this.tx = x;
    this.ty = y;
    this.tz = z;
  }

  setValue(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
  }

  reset() {
    this.setValue(0, 0, 0);
    this.setTarget(0, 0, 0);
  }

  /**
   * Advance spring simulation using clamped semi-implicit Euler substeps for unconditional stability.
   */
  update(dt) {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (safeDt === 0) return this;

    // Substep at ~120Hz when stiffness is high to avoid ringing/blowup on 30fps frames
    const maxStep = 1 / 120;
    const steps = Math.max(1, Math.ceil(safeDt / maxStep));
    const h = safeDt / steps;
    const invM = 1 / this.mass;
    const k = this.stiffness;
    const c = this.damping;

    for (let i = 0; i < steps; i++) {
      const fx = -k * (this.x - this.tx) - c * this.vx;
      const fy = -k * (this.y - this.ty) - c * this.vy;
      const fz = -k * (this.z - this.tz) - c * this.vz;

      this.vx += fx * invM * h;
      this.vy += fy * invM * h;
      this.vz += fz * invM * h;

      this.x += this.vx * h;
      this.y += this.vy * h;
      this.z += this.vz * h;
    }

    return this;
  }
}

/**
 * Helper to create a critically damped spring for a desired natural frequency omega (rad/s).
 * Critically damped ratio zeta = 1 => damping = 2 * sqrt(stiffness * mass).
 */
export function createCriticalSpring(omega = 16, dampingRatio = 1.0, mass = 1) {
  const stiffness = omega * omega * mass;
  const damping = 2 * dampingRatio * Math.sqrt(stiffness * mass);
  return new Spring(stiffness, damping, mass);
}
