import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { post } from '../render/pipeline';
import { clearance, workingDistance } from './photographer';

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
  private yawRate = 0;
  private pitchRate = 0;
  private entry = 0;
  private initialDistance = 18;
  private lead = 2.5;
  private home = 12.5;
  private radius = 18;
  private goal = new Vector3();
  private pivot = new Vector3();
  private across = new Vector3();
  private up = new Vector3();
  private away = new Vector3();
  span = 6.36;
  private plate = false;
  get centre() {
    return this.pivot;
  }
  private get limit() {
    return this.plate ? Math.min(196, 74 * Math.max(1, innerHeight / innerWidth)) : 42;
  }

  /**
   * From the front view: the lens stands `distance` before the pivot, and the picture has its size
   * `lead` nearer than that. `home` is the distance from which the whole tank is seen.
   */
  start(distance: number, x: number, y: number, z: number, zoom: number, lead: number, home: number) {
    this.lead = lead;
    this.home = home;
    this.active = true;
    this.plate = false;
    this.initialDistance = this.radius = distance;
    this.azimuth = this.yaw = this.pitch = this.altitude = 0;
    this.scale = this.magnification = zoom;
    this.pivot.set(x, y, z);
    this.goal.copy(this.pivot);
    this.yawRate = this.pitchRate = this.entry = 0;
  }

  rotate(dx: number, dy: number) {
    const gain = 4.1 / max(380, min(innerWidth, innerHeight * 1.6)) / Math.sqrt(this.magnification);
    this.azimuth -= dx * gain;
    this.altitude = clamp(this.altitude + dy * gain, -0.78, 1.524);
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
    // The size of the picture is that of a lens this far away. The lens itself comes nearer.
    const range = max(9.8 + this.pivot.length(), 21 / Math.sqrt(this.scale));
    // The lens never goes under the floor of the room.
    this.altitude = max(this.altitude, Math.asin(clamp((-9.6 - this.pivot.y) / range, -1, 1)));
    // Exact critical damping. Keep both angles unwrapped across repeated turns.
    const omega = 34, decay = reduce ? 0 : exp(-dt * omega);
    const dx = this.yaw - this.azimuth, dy = this.pitch - this.altitude;
    const vx = this.yawRate + omega * dx, vy = this.pitchRate + omega * dy;
    this.yaw = this.azimuth + (dx + vx * dt) * decay;
    this.pitch = this.altitude + (dy + vy * dt) * decay;
    this.yawRate = (this.yawRate - omega * vx * dt) * decay;
    this.pitchRate = (this.pitchRate - omega * vy * dt) * decay;
    this.entry = reduce ? 1 : min(1, this.entry + dt / 0.48);
    this.scale += (this.magnification - this.scale) * k;
    const blendIn = this.entry ** 2 * (3 - 2 * this.entry);
    const cp = cos(this.pitch);
    this.away.set(sin(this.yaw) * cp, sin(this.pitch), cos(this.yaw) * cp);
    const stand = min(range, max(workingDistance(this.span, this.home), clearance(this.pivot, this.away)));
    this.radius += (this.initialDistance + (stand - this.initialDistance) * blendIn - this.radius) * k;
    const d = this.radius;
    camera.position
      .copy(this.away)
      .multiplyScalar(d)
      .add(this.pivot);
    // Keep depth precision at the silicone joints and lip. The sphere encloses the fittings too.
    const reach = this.pivot.length() + 7.65;
    camera.near = max(0.15, d - reach);
    camera.far = d + reach;
    camera.clearViewOffset();
    camera.aspect = innerWidth / innerHeight;
    // Fit the swept cylinder once per elevation. Fitting the box itself makes
    // opposite corners take turns driving the lens as the camera goes around.
    const r = Math.hypot(6.167, 2.83), h = 3.219;
    const sp = Math.hypot(sin(this.pitch), 0.045);
    const width = r / Math.sqrt((range - h * sp) ** 2 - (r * cp) ** 2) / camera.aspect;
    const vertical = (h * cp + r * sp) / (range - Math.hypot(r * cp - h * sp, 0.12));
    const fit = 0.53 * (width + vertical + Math.hypot(width - vertical, 0.009));
    // Half the height of the picture at the pivot, before magnification.
    const front = (height * 0.5 * d) / (d - this.lead);
    let half = front + (fit * range - front) * blendIn;
    // A field plate specifies the height at the specimen, independent
    // of the width of the tank when one looks down on it.
    if (this.plate) {
      const blend = clamp((this.scale - 1) / 3, 0, 1);
      half += (height * 0.5 - half) * blend;
    }
    this.span = (2 * half) / this.scale;
    camera.fov = (2 * atan(half / this.scale / d) * 180) / Math.PI;
    camera.lookAt(this.pivot);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    post.subjectDistance.value = d;
    post.occlusionReach.value = 0.18 / d;
    return this.scale;
  }
}
