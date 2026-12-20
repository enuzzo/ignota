import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { lensUniforms } from '../render/lens';
import { frameHeight, post } from '../render/pipeline';

const { sin, cos, exp, atan, max, min } = Math;
const { clamp } = MathUtils;
const bounds = new Vector3(5.95, 2.62, 2.46);
const lower = bounds.clone().negate();

// The camera can orbit any point of the tank. Keep the physical lens outside
// the glass and use the focal length for the last part of the magnification.
export class Turntable {
  active = false;
  magnification = 1;
  private scale = 1;
  private yaw = 0;
  private pitch = 0;
  private azimuth = 0;
  private altitude = 0;
  private radius = 18;
  private goal = new Vector3();
  private pivot = new Vector3();
  private across = new Vector3();
  private up = new Vector3();
  private span = 6.36;
  private plate = false;
  get centre() {
    return this.pivot;
  }
  private get limit() {
    return this.plate ? Math.min(196, 74 * Math.max(1, innerHeight / innerWidth)) : 42;
  }

  start(distance: number, x: number, y: number, zoom: number, posed: boolean) {
    this.active = true;
    this.plate = false;
    this.radius = distance;
    this.azimuth = this.yaw = this.pitch = this.altitude = 0;
    this.scale = this.magnification = zoom;
    this.pivot.set(x, y, 0);
    this.goal.copy(this.pivot);
    if (posed) {
      this.azimuth = 0.54;
      this.altitude = 0.27;
    }
  }

  rotate(dx: number, dy: number) {
    const gain = 4.1 / max(380, min(innerWidth, innerHeight * 1.6)) / Math.sqrt(this.magnification);
    this.azimuth -= dx * gain;
    this.altitude = clamp(this.altitude + dy * gain, -0.16, 1.524);
  }

  pan(dx: number, dy: number) {
    const k = this.span / innerHeight;
    this.across.set(cos(this.yaw), 0, -sin(this.yaw));
    this.up.set(-sin(this.yaw) * sin(this.pitch), cos(this.pitch), -cos(this.yaw) * sin(this.pitch));
    this.goal
      .addScaledVector(this.across, -dx * k)
      .addScaledVector(this.up, dy * k)
      .clamp(lower, bounds);
  }

  magnify(factor: number, x: number, y: number, pin: boolean) {
    const previous = this.magnification;
    this.magnification = clamp(previous * factor, 0.56, this.limit);
    const offset = 1 - previous / this.magnification;
    if (!pin) this.pan((innerWidth * 0.5 - x) * offset, (innerHeight * 0.5 - y) * offset);
  }

  focus(point: Vector3, zoom: number) {
    this.goal.copy(point);
    this.magnification = clamp(zoom, 0.56, 42);
  }

  station(x: number, y: number, z: number, yaw: number, pitch: number, zoom: number) {
    this.plate = true;
    this.azimuth = this.yaw + Math.atan2(sin(yaw - this.yaw), cos(yaw - this.yaw));
    this.altitude = pitch;
    this.goal.set(x, y, z);
    this.magnification = clamp(zoom, 0.56, this.limit);
  }

  update(camera: PerspectiveCamera, dt: number, height: number, reduce: boolean, subject?: Vector3) {
    if (subject) this.goal.copy(subject);
    const k = reduce ? 1 : 1 - exp(-dt * 11.8);
    this.pivot.lerp(this.goal, subject ? 1 - (1 - k) ** 2 : k);
    this.yaw += (this.azimuth - this.yaw) * k;
    this.pitch += (this.altitude - this.pitch) * k;
    this.scale += (this.magnification - this.scale) * k;
    this.radius += (max(9.8 + this.pivot.length(), 21 / Math.sqrt(this.scale)) - this.radius) * k;
    const d = this.radius,
      cp = cos(this.pitch);
    camera.position
      .set(sin(this.yaw) * cp, sin(this.pitch), cos(this.yaw) * cp)
      .multiplyScalar(d)
      .add(this.pivot);
    // Keep depth precision at the silicone joints and lip. The sphere encloses the fittings too.
    const reach = this.pivot.length() + 7.65;
    camera.near = max(0.15, d - reach);
    camera.far = d + reach;
    camera.clearViewOffset();
    camera.aspect = innerWidth / innerHeight;
    // Fit all eight projected corners before optical zoom and pan.
    // A moving pivot must never zoom the view out to compensate a pan.
    const sy = sin(this.yaw),
      cy = cos(this.yaw),
      sp = sin(this.pitch);
    let half = (height * 0.5) / (d - 2.5);
    for (const x of [-6.167, 6.167])
      for (const z of [-2.83, 2.668])
        for (const y of [-2.97, 3.219]) {
          const depth = x * sy + z * cy;
          const extent = max(Math.abs(x * cy - z * sy) / camera.aspect, Math.abs(y * cp - depth * sp));
          half = max(half, (extent * 1.087) / (d - cp * depth - y * sp));
        }
    // A field plate specifies the height at the specimen, independent
    // of the width of the tank when one looks down on it.
    if (this.plate) {
      const blend = clamp((this.scale - 1) / 3, 0, 1);
      half += ((height * 0.5) / d - half) * blend;
    }
    this.span = (2 * half * d) / this.scale;
    camera.fov = (2 * atan(half / this.scale) * 180) / Math.PI;
    camera.lookAt(this.pivot);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const macro = clamp((6.36 / this.span - 1) / 4, 0, 1);
    post.subjectDistance.value = d;
    post.occlusionReach.value = 0.18 / d;
    post.trackedDepth.value = subject ? d : 0;
    post.macro.value = macro;
    lensUniforms.blur.value = frameHeight() * 0.001 * (d / 15) * (2 + macro * 180 + max(0, 6.36 / this.span - 5) * 44);
    post.maxRadius.value = min(26, frameHeight() * 0.024);
    return this.scale;
  }
}
