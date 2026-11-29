// Relógio virtual independente da renderização, ciclo solar e partículas climáticas
import * as THREE from 'three';
import { rng, clamp } from '../sim/rng.js';

export const TIME_PHASES = [
  { id: 'dawn', label: 'Amanhecer', sunElev: 0.24, sunColor: 0xffbfa0, skyColor: 0xd9c7ba, intensity: 2.1, night: false },
  { id: 'morning', label: 'Manhã', sunElev: 0.72, sunColor: 0xfff0db, skyColor: 0xcbd4c2, intensity: 3.1, night: false },
  { id: 'noon', label: 'Meio-dia', sunElev: 1.18, sunColor: 0xfff8ea, skyColor: 0xc2d4d8, intensity: 3.6, night: false },
  { id: 'dusk', label: 'Entardecer', sunElev: 0.30, sunColor: 0xff9f68, skyColor: 0xc8a99e, intensity: 2.2, night: false },
  { id: 'night', label: 'Noite', sunElev: 0.50, sunColor: 0x8ea8d8, skyColor: 0x1d2633, intensity: 0.65, night: true }
];

export const WEATHER_MODES = [
  { id: 'clear', label: 'Céu limpo', rain: false, fogDensity: 1.0, wind: 0.005 },
  { id: 'breeze', label: 'Brisa suave', rain: false, fogDensity: 1.0, wind: 0.014 },
  { id: 'rain', label: 'Chuva suave', rain: true, fogDensity: 1.35, wind: 0.011 },
  { id: 'fog', label: 'Neblina zen', rain: false, fogDensity: 2.1, wind: 0.004 },
  { id: 'snow', label: 'Neve / Geada', rain: false, snow: true, fogDensity: 1.4, wind: 0.007 }
];

export class WeatherAndClockSystem {
  constructor(scene, sun, hemi, lanternLight) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;
    this.lanternLight = lanternLight;

    this.timePhaseIdx = 1; // Manhã
    this.weatherIdx = 0;   // Céu limpo
    this.paused = false;
    this.speed = 1.0;
    this.virtualMinutes = 540; // 09:00

    // Partículas climáticas (poeira solar / chuva / neve)
    this.particleCount = 160;
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.particleCount * 3);
    this.vel = [];
    const r = rng(450);
    for (let i = 0; i < this.particleCount; i++) {
      this.pos[i * 3] = (r() - 0.5) * 6.5;
      this.pos[i * 3 + 1] = 0.8 + r() * 3.5;
      this.pos[i * 3 + 2] = (r() - 0.5) * 5.5;
      this.vel.push({ y: 0.002 + r() * 0.004, phase: r() * Math.PI * 2 });
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xfff6dc,
      size: 0.024,
      transparent: true,
      opacity: 0.55
    });
    this.points = new THREE.Points(this.geo, this.mat);
    scene.add(this.points);
  }

  setTimePhase(idx) {
    this.timePhaseIdx = clamp(idx, 0, TIME_PHASES.length - 1);
  }

  setWeather(idx) {
    this.weatherIdx = clamp(idx, 0, WEATHER_MODES.length - 1);
  }

  applyLighting(seasonIdx) {
    const tp = TIME_PHASES[this.timePhaseIdx];
    const w = WEATHER_MODES[this.weatherIdx];
    const seasonSunMod = [1.0, 1.12, 0.92, 0.78][seasonIdx] || 1.0;

    this.scene.background.setHex(tp.skyColor);
    this.scene.fog.color.setHex(tp.skyColor);
    this.scene.fog.near = 6.5 / w.fogDensity;
    this.scene.fog.far = 20 / w.fogDensity;

    this.sun.color.setHex(tp.sunColor);
    this.sun.intensity = tp.intensity * seasonSunMod * (w.rain ? 0.65 : 1.0);
    this.sun.position.set(
      Math.cos(tp.sunElev) * -5.2,
      Math.sin(tp.sunElev) * 6.8 + 1.2,
      3.8
    );

    this.hemi.intensity = tp.night ? 0.55 : 1.85;
    if (this.lanternLight) {
      this.lanternLight.intensity = tp.night ? 2.6 : 0;
    }

    if (w.rain) {
      this.mat.color.setHex(0xb8d4e8);
      this.mat.size = 0.032;
      this.mat.opacity = 0.68;
    } else if (w.snow) {
      this.mat.color.setHex(0xf4f8fc);
      this.mat.size = 0.038;
      this.mat.opacity = 0.85;
    } else {
      this.mat.color.setHex(0xfff6dc);
      this.mat.size = 0.022;
      this.mat.opacity = tp.night ? 0.18 : 0.45;
    }
  }

  update(dt, timeSec, reducedMotion = false) {
    if (reducedMotion) return;
    const w = WEATHER_MODES[this.weatherIdx];
    const fallSpeed = w.rain ? 4.2 : w.snow ? 0.55 : 0.08;

    for (let i = 0; i < this.particleCount; i++) {
      this.pos[i * 3 + 1] -= (fallSpeed * dt + this.vel[i].y * 0.25);
      if (!w.rain) {
        this.pos[i * 3] += Math.sin(timeSec + this.vel[i].phase) * 0.002;
      }
      if (this.pos[i * 3 + 1] < 0.8) {
        this.pos[i * 3 + 1] = 4.2;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  getWeatherState() {
    const w = WEATHER_MODES[this.weatherIdx];
    return {
      rain: Boolean(w.rain),
      snow: Boolean(w.snow),
      wind: w.wind,
      sunIntensity: w.rain ? 0.7 : 1.0
    };
  }
}
