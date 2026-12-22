// Vị trí mặt trời + bầu trời đơn giản theo giờ trong ngày (vĩ độ Hà Nội).
import * as THREE from 'three';

const RAD = Math.PI / 180;

/** Trả về {az, el} (radian). az tính từ hướng Bắc theo chiều kim đồng hồ. */
// Vị trí tính mặt trời: tâm của khu đang xem (meta.center), main.js đặt lại khi nạp dữ liệu.
const SITE = { lat: 20.9945, lon: 105.9435 };
export function setSunSite(center) { SITE.lat = center.lat; SITE.lon = center.lon; }
export function sunPosition(dayOfYear, hour, lat = SITE.lat, lon = SITE.lon, tz = 7) {
  const B = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // phút
  const solar = hour + (4 * (lon - 15 * tz) + eot) / 60;
  const decl = 23.44 * RAD * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
  const H = (solar - 12) * 15 * RAD;
  const phi = lat * RAD;
  const el = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) + Math.PI;
  return { az, el };
}

const lerpColor = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

export class SkyAndSun {
  constructor(scene) {
    this.scene = scene;
    this.dir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();

    this.hemi = new THREE.HemisphereLight(0xe6f0ff, 0xc9c2b0, 2.0);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff3df, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const S = 950;
    Object.assign(this.sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 100, far: 6000 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target);
    this.focus = new THREE.Vector3();

    this.uniforms = {
      zenith: { value: new THREE.Color(0x4f8fd6) },
      horizon: { value: new THREE.Color(0xd5e6f3) },
      sunColor: { value: new THREE.Color(0xfff1cf) },
      sunDir: { value: this.dir.clone() },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1000, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
        vertexShader: `varying vec3 vDir;
          void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(horizon, zenith, pow(h, 0.5));
            float s = max(dot(d, sunDir), 0.0);
            col += sunColor * (smoothstep(0.9994, 0.9998, s) * 1.2 + pow(s, 48.0) * 0.22 + pow(s, 6.0) * 0.08);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    scene.fog = new THREE.Fog(0xd5e6f3, 2500, 13000);
  }

  /** hour: giờ địa phương (thập phân); month: 1–12 (lấy ngày 15). */
  setTime(hour, month) {
    const day = Math.round((month - 1) * 30.4 + 15);
    const { az, el } = sunPosition(day, hour);
    this.az = az; this.el = el;
    this.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const elDeg = el / RAD;
    const dayF = smooth(-6, 8, elDeg); // 0 đêm → 1 ngày
    const golden = 1 - smooth(4, 22, elDeg); // gần chân trời

    const zenith = lerpColor(0x0b1630, 0x4f8fd6, dayF).lerp(new THREE.Color(0x5a79b8), golden * dayF * 0.5);
    const horizon = lerpColor(0x1c2740, 0xd5e6f3, dayF).lerp(new THREE.Color(0xf6c9a0), golden * dayF * 0.75);
    this.uniforms.zenith.value.copy(zenith);
    this.uniforms.horizon.value.copy(horizon);
    this.uniforms.sunColor.value.copy(lerpColor(0xffb070, 0xfff1cf, 1 - golden)).multiplyScalar(smooth(-3, 2, elDeg));
    this.uniforms.sunDir.value.copy(this.dir);
    this.scene.fog.color.copy(horizon);

    this.sun.color.copy(lerpColor(0xffb47a, 0xfff3df, 1 - golden));
    this.sun.intensity = 2.1 * smooth(-1, 14, elDeg);
    this.sun.castShadow = elDeg > 1;
    this.hemi.intensity = 0.75 + 1.25 * dayF;
    this.hemi.color.copy(lerpColor(0x30405f, 0xe6f0ff, dayF));
    this.hemi.groundColor.copy(lerpColor(0x1b1d24, 0xc9c2b0, dayF));
    this._place();
    return { azDeg: ((az / RAD) % 360 + 360) % 360, elDeg };
  }

  /** Dời vùng đổ bóng theo điểm đang quan sát. Trả về true nếu cần vẽ lại bóng. */
  setFocus(p) {
    const gx = Math.round(p.x / 80) * 80, gz = Math.round(p.z / 80) * 80;
    if (gx === this.focus.x && gz === this.focus.z) return false;
    this.focus.set(gx, 0, gz);
    this._place();
    return true;
  }

  _place() {
    const d = this.dir.clone();
    if (d.y < 0.03) { d.y = 0.03; d.normalize(); }
    this.sun.target.position.copy(this.focus);
    this.sun.position.copy(this.focus).addScaledVector(d, 3000);
    this.sun.target.updateMatrixWorld();
  }
}
