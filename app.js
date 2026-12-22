/* ==========================================================================
   RadarLab Final — Interactive Radar Simulation & Signal Processing Engine
   ========================================================================== */
const C = 299792458; // Speed of light (m/s)
const $ = (id) => document.getElementById(id);

function calcDoppler(vr, fc) {
  return (2 * vr * fc) / C;
}

function formatFreq(hz) {
  const abs = Math.abs(hz);
  if (abs < 0.05) return "0.0 Hz";
  const sign = hz > 0 ? "+" : "−";
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(3)} MHz`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(3)} kHz`;
  return `${sign}${abs.toFixed(1)} Hz`;
}

/* ==========================================================================
   NAVIGATION
   ========================================================================== */
const screenTitles = {
  simulation: "01 · Live Field Simulation",
  architectures: "02 · Radar Types (CW / MTI / Pulse-Doppler)",
  doppler: "03 · Doppler Shift & Waveforms",
  threshold: "04 · Detection Threshold & CFAR"
};

function switchScreen(screenId) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("active", el.id === `screen-${screenId}`);
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.screen === screenId);
  });
  $("crumbTitle").textContent = screenTitles[screenId] || "";

  if (screenId === "simulation") {
    updateSimulationTelemetry();
    drawFieldSimulation();
  }
  if (screenId === "architectures") drawArchitectureChart();
  if (screenId === "doppler") updateDopplerLab();
  if (screenId === "threshold") drawThresholdLab();
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchScreen(btn.dataset.screen));
});

/* ==========================================================================
   MODULE 01: LIVE ANIMATED FIELD SIMULATION
   ========================================================================== */
let simPlaying = true;
let simTick = 0;
let selectedSimKey = "aircraft";

const simEntities = {
  aircraft: {
    key: "aircraft",
    label: "Commercial Aircraft (AIR-01)",
    badge: "Moving · Approaching",
    badgeClass: "pill-emerald",
    vr: 240,
    rangeKm: 14.8,
    x: 720,
    y: 92,
    baseX: 720,
    vxCanvas: -1.15,
    hitW: 90,
    hitH: 46
  },
  car1: {
    key: "car1",
    label: "Passenger Sedan (CAR-01)",
    badge: "Moving · Approaching",
    badgeClass: "pill-emerald",
    vr: 25,
    rangeKm: 7.4,
    x: 470,
    y: 342,
    baseX: 470,
    vxCanvas: -0.55,
    hitW: 76,
    hitH: 38
  },
  car2: {
    key: "car2",
    label: "Highway SUV (CAR-02)",
    badge: "Moving · Receding",
    badgeClass: "pill-amber",
    vr: -22,
    rangeKm: 11.2,
    x: 615,
    y: 374,
    baseX: 615,
    vxCanvas: 0.48,
    hitW: 80,
    hitH: 38
  },
  building: {
    key: "building",
    label: "Radio Tower & Building (STAT-01)",
    badge: "Stationary Clutter",
    badgeClass: "pill-gray",
    vr: 0,
    rangeKm: 4.5,
    x: 310,
    y: 288,
    baseX: 310,
    vxCanvas: 0,
    hitW: 74,
    hitH: 92
  }
};

function updateSimulationTelemetry() {
  const mode = $("simRadarType").value;
  const fcGHz = Number($("simFc").value);
  const fc = fcGHz * 1e9;
  const ent = simEntities[selectedSimKey];
  const fd = calcDoppler(ent.vr, fc);

  $("simFcOut").textContent = `${fcGHz.toFixed(1)} GHz`;
  $("simTargetName").textContent = ent.label;
  const badge = $("simTargetBadge");
  badge.textContent = ent.badge;
  badge.className = `pill-tag ${ent.badgeClass}`;

  $("simVr").textContent =
    ent.vr === 0 ? "0.0 m/s (Static)" : `${ent.vr > 0 ? "+" : "−"}${Math.abs(ent.vr).toFixed(1)} m/s`;
  $("simFd").textContent = formatFreq(fd);

  if (mode === "cw") {
    $("simModeBanner").textContent = "CW DOPPLER MODE · CONTINUOUS WAVE (VELOCITY ONLY)";
    $("simRange").textContent = "N/A (No Pulse)";
    $("simScopeMode").textContent = "CW SPECTRUM";
    if (ent.vr === 0) {
      $("simFilterStatus").textContent = "REJECTED (0 Hz)";
      $("simFilterStatus").className = "text-slate";
      $("simExplanation").innerHTML =
        "<strong>CW Clutter Notch:</strong> Because the building is stationary (v<sub>r</sub> = 0, f<sub>d</sub> = 0 Hz), the CW high-pass filter rejects its echo completely.";
    } else {
      $("simFilterStatus").textContent = "VELOCITY LOCKED";
      $("simFilterStatus").className = "text-blue";
      $("simExplanation").innerHTML = `<strong>CW Doppler Mode:</strong> Measures exact radial velocity (${ent.vr > 0 ? "+" : ""}${ent.vr} m/s) from f<sub>d</sub> = ${formatFreq(fd)}, but cannot measure range without pulse timing.`;
    }
  } else if (mode === "mti") {
    $("simModeBanner").textContent = "MTI RADAR MODE · PULSE DELAY-LINE CANCELLER";
    $("simRange").textContent = `${ent.rangeKm.toFixed(1)} km`;
    $("simScopeMode").textContent = "MTI CANCELLED";
    if (ent.vr === 0) {
      $("simFilterStatus").textContent = "CANCELLED (MTI)";
      $("simFilterStatus").className = "text-slate";
      $("simExplanation").innerHTML =
        "<strong>MTI Delay-Line Canceller:</strong> Subtracting Pulse N−1 from Pulse N cancels the stationary building echo to zero, eliminating ground clutter.";
    } else {
      $("simFilterStatus").textContent = "DETECTED (MOVING)";
      $("simFilterStatus").className = "text-emerald";
      $("simExplanation").innerHTML = `<strong>MTI Mode:</strong> Stationary clutter is suppressed and target range (${ent.rangeKm.toFixed(1)} km) is confirmed. Exact speed requires Pulse-Doppler FFT.`;
    }
  } else {
    $("simModeBanner").textContent = "PULSE-DOPPLER MODE · RANGE + DOPPLER FFT";
    $("simRange").textContent = `${ent.rangeKm.toFixed(1)} km`;
    $("simScopeMode").textContent = "FFT + RANGE GATE";
    if (ent.vr === 0) {
      $("simFilterStatus").textContent = "FILTERED (0 Hz BIN)";
      $("simFilterStatus").className = "text-slate";
      $("simExplanation").innerHTML =
        "<strong>Pulse-Doppler Clutter Rejection:</strong> The stationary building falls into the 0 Hz Doppler bin and is suppressed, keeping the display clean.";
    } else {
      $("simFilterStatus").textContent = "LOCKED (R + f_d)";
      $("simFilterStatus").className = "text-emerald";
      $("simExplanation").innerHTML = `<strong>Pulse-Doppler Mode:</strong> Simultaneously locks slant range (${ent.rangeKm.toFixed(1)} km) and Doppler shift (${formatFreq(fd)}) while filtering out stationary clutter.`;
    }
  }

  drawMiniReceiverScope(mode);
}

function drawRadarDevice(ctx, x, y, tick) {
  ctx.save();
  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(x - 26, y + 34, 52, 8);

  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 34);
  ctx.lineTo(x - 7, y);
  ctx.lineTo(x + 7, y);
  ctx.lineTo(x + 16, y + 34);
  ctx.moveTo(x - 12, y + 18);
  ctx.lineTo(x + 12, y + 18);
  ctx.stroke();

  const nod = Math.sin(tick * 0.04) * 0.08;
  ctx.translate(x, y - 6);
  ctx.rotate(-0.28 + nod);

  ctx.beginPath();
  ctx.arc(0, 0, 24, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-2, 0, 23, -Math.PI * 0.4, Math.PI * 0.4);
  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(22, 0);
  ctx.stroke();
  ctx.fillStyle = "#2563eb";
  ctx.beginPath();
  ctx.arc(23, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#0f172a";
  ctx.font = "600 11px JetBrains Mono, monospace";
  ctx.fillText("RADAR TX/RX", x - 34, y + 56);
}

function drawStationaryBuilding(ctx, x, y, isSelected, isSuppressed) {
  ctx.save();
  if (isSelected) {
    ctx.strokeStyle = "#2563eb";
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 36, y - 54, 72, 92);
    ctx.setLineDash([]);
  }

  ctx.fillStyle = isSuppressed ? "#e2e8f0" : "#cbd5e1";
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x - 24, y - 16, 48, 52);
  ctx.strokeRect(x - 24, y - 16, 48, 52);

  ctx.fillStyle = "#94a3b8";
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(x - 17 + col * 13, y - 10 + row * 14, 7, 8);
    }
  }

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - 16);
  ctx.lineTo(x, y - 46);
  ctx.moveTo(x - 10, y - 36);
  ctx.lineTo(x + 10, y - 36);
  ctx.stroke();

  ctx.fillStyle = "#334155";
  ctx.font = "600 10.5px JetBrains Mono, monospace";
  ctx.fillText("STAT-01 (0 m/s)", x - 46, y + 50);
  if (isSuppressed) {
    ctx.fillStyle = "#64748b";
    ctx.font = "500 10px Inter, sans-serif";
    ctx.fillText("Clutter Filtered", x - 34, y - 52);
  }
  ctx.restore();
}

function drawCar(ctx, x, y, color, facingLeft, tag, speedText, isSelected) {
  ctx.save();
  if (isSelected) {
    ctx.strokeStyle = "#2563eb";
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 38, y - 22, 76, 38);
    ctx.setLineDash([]);
  }

  ctx.translate(x, y);
  if (!facingLeft) ctx.scale(-1, 1);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-28, -8, 56, 15, 4);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-16, -8);
  ctx.lineTo(-9, -18);
  ctx.lineTo(12, -18);
  ctx.lineTo(19, -8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.moveTo(-13, -8);
  ctx.lineTo(-7, -15);
  ctx.lineTo(10, -15);
  ctx.lineTo(15, -8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(-16, 8, 5.5, 0, Math.PI * 2);
  ctx.arc(16, 8, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  ctx.fillStyle = "#0f172a";
  ctx.font = "600 10.5px JetBrains Mono, monospace";
  ctx.fillText(`${tag} (${speedText})`, x - 48, y - 25);
}

function drawAircraft(ctx, x, y, tag, speedText, isSelected) {
  ctx.save();
  if (isSelected) {
    ctx.strokeStyle = "#2563eb";
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 46, y - 24, 92, 46);
    ctx.setLineDash([]);
  }

  ctx.translate(x, y);

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#2563eb";
  ctx.beginPath();
  ctx.moveTo(-34, -4);
  ctx.lineTo(-43, 0);
  ctx.lineTo(-34, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(12, -19);
  ctx.lineTo(18, -19);
  ctx.lineTo(8, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(10, 16);
  ctx.lineTo(16, 16);
  ctx.lineTo(7, 2);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(24, -2);
  ctx.lineTo(34, -15);
  ctx.lineTo(38, -15);
  ctx.lineTo(33, -2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  ctx.fillStyle = "#0f172a";
  ctx.font = "600 10.5px JetBrains Mono, monospace";
  ctx.fillText(`${tag} (${speedText})`, x - 52, y - 26);
}

function drawWaveLink(ctx, x1, y1, x2, y2, mode, vr, tick) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(angle);

  if (mode === "cw") {
    ctx.beginPath();
    for (let px = 28; px < dist - 28; px += 2) {
      const wy = -6 + Math.sin((px - tick * 3.2) * 0.14) * 4;
      if (px === 28) ctx.moveTo(px, wy);
      else ctx.lineTo(px, wy);
    }
    ctx.strokeStyle = "rgba(37, 99, 235, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    const spacing = mode === "pd" ? 55 : 95;
    const offset = (tick * 3.4) % spacing;
    ctx.strokeStyle = "rgba(37, 99, 235, 0.75)";
    ctx.lineWidth = 2;
    for (let px = 32 + offset; px < dist - 28; px += spacing) {
      ctx.beginPath();
      ctx.arc(px, -5, 11, -0.45, 0.45);
      ctx.stroke();
    }
  }

  const isSuppressed = vr === 0 && (mode === "mti" || mode === "pd");
  if (!isSuppressed) {
    const echoColor =
      vr > 0 ? "rgba(5, 150, 105, 0.75)" : vr < 0 ? "rgba(217, 119, 6, 0.75)" : "rgba(100, 116, 139, 0.45)";
    const freqScale = vr > 0 ? 0.22 : vr < 0 ? 0.09 : 0.14;
    ctx.beginPath();
    for (let px = dist - 28; px > 28; px -= 2) {
      const wy = 7 + Math.sin((px + tick * 3.2) * freqScale) * 4;
      if (px === dist - 28) ctx.moveTo(px, wy);
      else ctx.lineTo(px, wy);
    }
    ctx.strokeStyle = echoColor;
    ctx.lineWidth = 1.7;
    if (vr === 0) ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawFieldSimulation() {
  const canvas = $("fieldCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const mode = $("simRadarType").value;
  const showRain = $("simRainToggle").checked;

  ctx.clearRect(0, 0, w, h);

  const sky = ctx.createLinearGradient(0, 0, 0, 290);
  sky.addColorStop(0, "#f1f5f9");
  sky.addColorStop(1, "#f8fafc");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, 290);

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  for (let r = 1; r <= 4; r++) {
    const gx = 90 + r * 185;
    ctx.beginPath();
    ctx.moveTo(gx, 24);
    ctx.lineTo(gx, 320);
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText(`${r * 5} km`, gx - 16, 18);
  }

  if (showRain) {
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    ctx.beginPath();
    ctx.ellipse(545, 115, 115, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(100, 116, 139, 0.45)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 18; i++) {
      const rx = 455 + ((i * 29 + simTick * 1.5) % 180);
      const ry = 135 + ((i * 19 + simTick * 4) % 95);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 9);
      ctx.stroke();
    }
    ctx.fillStyle = "#475569";
    ctx.font = "500 11px Inter, sans-serif";
    ctx.fillText("Weather / Rain Clutter Zone", 475, 76);
  }

  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, 290, w, 34);

  ctx.fillStyle = "#334155";
  ctx.fillRect(0, 324, w, 72);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 325);
  ctx.lineTo(w, 325);
  ctx.moveTo(0, 395);
  ctx.lineTo(w, 395);
  ctx.stroke();

  ctx.strokeStyle = "#f8fafc";
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(0, 360);
  ctx.lineTo(w, 360);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(0, 396, w, 34);

  const radarX = 88;
  const radarY = 268;

  Object.values(simEntities).forEach((ent) => {
    drawWaveLink(ctx, radarX + 18, radarY - 12, ent.x, ent.y, mode, ent.vr, simTick);
  });

  drawRadarDevice(ctx, radarX, radarY, simTick);

  const b = simEntities.building;
  const staticSuppressed = mode === "mti" || mode === "pd" || mode === "cw";
  drawStationaryBuilding(ctx, b.x, b.y, selectedSimKey === "building", staticSuppressed);

  const c1 = simEntities.car1;
  drawCar(ctx, c1.x, c1.y, "#059669", true, "CAR-01", "+90 km/h", selectedSimKey === "car1");

  const c2 = simEntities.car2;
  drawCar(ctx, c2.x, c2.y, "#d97706", false, "CAR-02", "−79 km/h", selectedSimKey === "car2");

  const air = simEntities.aircraft;
  drawAircraft(ctx, air.x, air.y, "AIR-01", "+864 km/h", selectedSimKey === "aircraft");
}

function drawMiniReceiverScope(mode) {
  const canvas = $("miniScopeCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const showRain = $("simRainToggle").checked;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const pad = { left: 36, right: 14, top: 18, bottom: 26 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = pad.top + (plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "10px JetBrains Mono, monospace";
  [0, 5, 10, 15, 20].forEach((km) => {
    const x = pad.left + (km / 20) * plotW;
    ctx.fillText(`${km}k`, x - 8, h - 8);
  });

  if (mode === "cw") {
    ctx.fillStyle = "#2563eb";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.fillText("CW Mode: No Range Axis (Velocity Spectrum Only)", pad.left + 12, pad.top + plotH / 2);
    return;
  }

  const staticAmp = mode === "mti" || mode === "pd" ? 0.12 : 0.88;
  const rainAmp = showRain ? (mode === "pd" ? 0.14 : 0.42) : 0;

  ctx.beginPath();
  for (let px = 0; px <= plotW; px++) {
    const km = (px / plotW) * 20;
    let val = 0.08 + 0.02 * Math.sin(px * 0.4);
    val += staticAmp * Math.exp(-Math.pow(km - 4.5, 2) / 0.12);
    val += 0.65 * Math.exp(-Math.pow(km - 7.4, 2) / 0.12);
    val += 0.60 * Math.exp(-Math.pow(km - 11.2, 2) / 0.12);
    val += 0.85 * Math.exp(-Math.pow(km - 14.8, 2) / 0.14);
    if (rainAmp > 0) {
      val += rainAmp * Math.exp(-Math.pow(km - 12.5, 2) / 2.4);
    }
    const y = pad.top + (1 - Math.min(0.95, val)) * plotH;
    if (px === 0) ctx.moveTo(pad.left + px, y);
    else ctx.lineTo(pad.left + px, y);
  }
  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 2;
  ctx.stroke();

  const threshY = pad.top + (1 - 0.45) * plotH;
  ctx.strokeStyle = "#dc2626";
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pad.left, threshY);
  ctx.lineTo(w - pad.right, threshY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#dc2626";
  ctx.font = "600 10px JetBrains Mono, monospace";
  ctx.fillText("Threshold", w - pad.right - 56, threshY - 5);
}

$("fieldCanvas").addEventListener("click", (e) => {
  const canvas = $("fieldCanvas");
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clickX = (e.clientX - rect.left) * scaleX;
  const clickY = (e.clientY - rect.top) * scaleY;

  for (const ent of Object.values(simEntities)) {
    if (
      Math.abs(clickX - ent.x) <= ent.hitW * 0.65 &&
      Math.abs(clickY - ent.y) <= ent.hitH * 0.75
    ) {
      selectedSimKey = ent.key;
      $("simTargetSelect").value = ent.key;
      updateSimulationTelemetry();
      drawFieldSimulation();
      break;
    }
  }
});

$("simTargetSelect").addEventListener("change", (e) => {
  selectedSimKey = e.target.value;
  updateSimulationTelemetry();
  drawFieldSimulation();
});

$("simRadarType").addEventListener("change", () => {
  updateSimulationTelemetry();
  drawFieldSimulation();
});

$("simFc").addEventListener("input", updateSimulationTelemetry);
$("simRainToggle").addEventListener("change", () => {
  updateSimulationTelemetry();
  drawFieldSimulation();
});

$("simPlayBtn").addEventListener("click", () => {
  simPlaying = !simPlaying;
  $("simPlayBtn").textContent = simPlaying ? "Pause Motion" : "Resume Motion";
});

$("simResetBtn").addEventListener("click", () => {
  Object.values(simEntities).forEach((ent) => {
    ent.x = ent.baseX;
  });
  drawFieldSimulation();
});

setInterval(() => {
  if (!simPlaying) return;
  simTick++;
  if ($("screen-simulation").classList.contains("active")) {
    const air = simEntities.aircraft;
    air.x += air.vxCanvas;
    if (air.x < 210) air.x = 830;

    const c1 = simEntities.car1;
    c1.x += c1.vxCanvas;
    if (c1.x < 190) c1.x = 840;

    const c2 = simEntities.car2;
    c2.x += c2.vxCanvas;
    if (c2.x > 845) c2.x = 200;

    drawFieldSimulation();
  }
}, 40);

/* ==========================================================================
   MODULE 02: CLEAN & FOCUSED RADAR TYPES COMPARISON
   ========================================================================== */
let currentArch = "cw";

const archData = {
  cw: {
    kicker: "CW RECEIVER DISPLAY · FREQUENCY DOMAIN",
    simTitle: "Doppler Spectrum: Clutter Notch vs. Moving Target",
    detailTitle: "CW Doppler Radar",
    summary:
      "Transmits an unmodulated continuous wave. Moving targets shift the echo frequency away from 0 Hz, allowing direct speed measurement without range timing.",
    measures: "Radial Velocity (f_d) Only — No Range",
    clutter: "0 Hz Notch Filter blocks stationary echoes",
    use: "Speed guns & motion sensors · Cannot measure distance",
    caption:
      "Horizontal axis = Frequency shift (speed). Stationary objects sit at 0 Hz and are blocked by the red notch filter, leaving only the moving target peak (+1.8 kHz)."
  },
  mti: {
    kicker: "MTI RECEIVER DISPLAY · RANGE DOMAIN",
    simTitle: "Delay-Line Canceller: Echo Amplitude vs. Range",
    detailTitle: "MTI Radar",
    summary:
      "Transmits short pulses and subtracts consecutive echoes (Pulse N − Pulse N−1). Stationary buildings cancel out to zero while moving targets remain visible in range.",
    measures: "Target Range (km) + Motion Detection",
    clutter: "Pulse-to-pulse subtraction cancels static peaks at 6 km & 19 km",
    use: "Air-traffic surveillance · Suffers from blind speeds",
    caption:
      "Horizontal axis = Distance (km). The dashed gray line shows raw echoes (buildings + aircraft); the solid orange line shows MTI output after cancelling stationary buildings."
  },
  pd: {
    kicker: "PULSE-DOPPLER DISPLAY · 2D RANGE-DOPPLER MAP",
    simTitle: "Range-Doppler Map: Simultaneous Distance & Velocity",
    detailTitle: "Pulse-Doppler Radar",
    summary:
      "Combines coherent pulse bursts with FFT Doppler filters to measure both distance and exact speed while separating fast aircraft from slow rain clutter.",
    measures: "Both Target Range (km) & Radial Velocity (f_d)",
    clutter: "FFT filters reject 0 Hz ground clutter and slow rain (+0.7 kHz)",
    use: "Modern airborne & weather radar · Highest processing capability",
    caption:
      "Horizontal axis = Distance (km), Vertical axis = Doppler speed (kHz). The aircraft is cleanly isolated at (14.2 km, +4.40 kHz) above ground and rain clutter."
  }
};

function selectArchitecture(arch) {
  currentArch = arch;
  document.querySelectorAll(".mode-card").forEach((card) => {
    const active = card.dataset.arch === arch;
    card.classList.toggle("active", active);
    card.setAttribute("aria-selected", active ? "true" : "false");
  });

  const info = archData[arch];
  $("archKicker").textContent = info.kicker;
  $("archSimTitle").textContent = info.simTitle;
  $("archDetailTitle").textContent = info.detailTitle;
  $("archSummary").textContent = info.summary;
  $("specMeasures").textContent = info.measures;
  $("specClutter").textContent = info.clutter;
  $("specUse").textContent = info.use;
  $("archCaption").textContent = info.caption;

  drawArchitectureChart();
}

document.querySelectorAll(".mode-card").forEach((card) => {
  card.addEventListener("click", () => selectArchitecture(card.dataset.arch));
});
$("archClutterToggle").addEventListener("change", drawArchitectureChart);

function drawArchitectureChart() {
  const canvas = $("archCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const showClutter = $("archClutterToggle").checked;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const pad = { left: 62, right: 28, top: 34, bottom: 44 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, h - pad.bottom);
  ctx.lineTo(w - pad.right, h - pad.bottom);
  ctx.stroke();

  ctx.font = "500 12px Inter, sans-serif";
  ctx.fillStyle = "#475569";

  if (currentArch === "cw") {
    ctx.fillText("Signal Power", 14, 20);
    ctx.fillText("Doppler Shift (Speed)", w / 2 - 60, h - 10);

    [-2, -1, 0, 1, 2, 3, 4].forEach((f) => {
      const x = pad.left + ((f + 3) / 8) * plotW;
      ctx.fillStyle = "#64748b";
      ctx.font = "11px JetBrains Mono, monospace";
      ctx.fillText(`${f >= 0 ? "+" + f : f} kHz`, x - 20, h - pad.bottom + 20);
    });

    ctx.beginPath();
    for (let px = 0; px <= plotW; px++) {
      const f = -3 + (px / plotW) * 8;
      let mag = 0.08 + 0.02 * Math.sin(px * 0.17);
      if (showClutter) mag += 0.85 * Math.exp(-(f * f) / 0.015);
      mag += 0.65 * Math.exp(-Math.pow(f - 1.8, 2) / 0.02);
      const y = h - pad.bottom - Math.min(0.95, mag) * plotH;
      if (px === 0) ctx.moveTo(pad.left + px, y);
      else ctx.lineTo(pad.left + px, y);
    }
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const x0 = pad.left + (3 / 8) * plotW;
    ctx.fillStyle = "rgba(220, 38, 38, 0.08)";
    ctx.fillRect(x0 - 26, pad.top, 52, plotH);
    ctx.strokeStyle = "#dc2626";
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x0 - 26, pad.top, 52, plotH);
    ctx.setLineDash([]);

    ctx.fillStyle = "#dc2626";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.fillText("0 Hz Clutter Notch", x0 - 46, pad.top + 16);

    const xTarget = pad.left + ((1.8 + 3) / 8) * plotW;
    ctx.fillStyle = "#059669";
    ctx.fillText("Moving Target (+1.8 kHz)", xTarget - 55, pad.top + 46);
  } else if (currentArch === "mti") {
    ctx.fillText("Echo Strength", 14, 20);
    ctx.fillText("Target Distance (km)", w / 2 - 58, h - 10);

    for (let r = 0; r <= 25; r += 5) {
      const x = pad.left + (r / 25) * plotW;
      ctx.fillStyle = "#64748b";
      ctx.font = "11px JetBrains Mono, monospace";
      ctx.fillText(`${r} km`, x - 14, h - pad.bottom + 20);
    }

    if (showClutter) {
      ctx.beginPath();
      for (let px = 0; px <= plotW; px++) {
        const r = (px / plotW) * 25;
        let amp = 0.07 + 0.02 * Math.cos(px * 0.2);
        amp += 0.85 * Math.exp(-Math.pow(r - 6, 2) / 0.18);
        amp += 0.72 * Math.exp(-Math.pow(r - 19, 2) / 0.22);
        amp += 0.52 * Math.exp(-Math.pow(r - 13.5, 2) / 0.12);
        const y = h - pad.bottom - Math.min(0.95, amp) * plotH;
        if (px === 0) ctx.moveTo(pad.left + px, y);
        else ctx.lineTo(pad.left + px, y);
      }
      ctx.strokeStyle = "#94a3b8";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    for (let px = 0; px <= plotW; px++) {
      const r = (px / plotW) * 25;
      let amp = 0.06 + 0.015 * Math.sin(px * 0.23);
      if (showClutter) {
        amp += 0.06 * Math.exp(-Math.pow(r - 6, 2) / 0.18);
        amp += 0.05 * Math.exp(-Math.pow(r - 19, 2) / 0.22);
      }
      amp += 0.68 * Math.exp(-Math.pow(r - 13.5, 2) / 0.12);
      const y = h - pad.bottom - Math.min(0.95, amp) * plotH;
      if (px === 0) ctx.moveTo(pad.left + px, y);
      else ctx.lineTo(pad.left + px, y);
    }
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const xT = pad.left + (13.5 / 25) * plotW;
    ctx.fillStyle = "#059669";
    ctx.font = "600 11.5px Inter, sans-serif";
    ctx.fillText("Moving Target (13.5 km)", xT - 60, pad.top + 38);

    if (showClutter) {
      const xC1 = pad.left + (6 / 25) * plotW;
      ctx.fillStyle = "#64748b";
      ctx.fillText("Cancelled Building (6 km)", xC1 - 54, pad.top + 18);
    }
  } else {
    ctx.fillText("Doppler Speed (kHz)", 14, 20);
    ctx.fillText("Target Distance (km)", w / 2 - 58, h - 10);

    for (let r = 0; r <= 25; r += 5) {
      const x = pad.left + (r / 25) * plotW;
      ctx.fillStyle = "#64748b";
      ctx.font = "11px JetBrains Mono, monospace";
      ctx.fillText(`${r} km`, x - 14, h - pad.bottom + 20);
    }

    [0, 2, 4, 6].forEach((df) => {
      const y = h - pad.bottom - (df / 6) * plotH;
      ctx.fillStyle = "#64748b";
      ctx.fillText(`+${df} kHz`, 12, y + 4);
    });

    if (showClutter) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
      ctx.fillRect(pad.left, h - pad.bottom - 18, plotW, 18);
      ctx.fillStyle = "#475569";
      ctx.font = "500 11px Inter, sans-serif";
      ctx.fillText("Ground Clutter Band (0 Hz — Rejected)", pad.left + 12, h - pad.bottom - 5);

      const rx = pad.left + (16 / 25) * plotW;
      const ry = h - pad.bottom - (0.7 / 6) * plotH;
      ctx.fillStyle = "rgba(217, 119, 6, 0.22)";
      ctx.beginPath();
      ctx.ellipse(rx, ry, 58, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b45309";
      ctx.fillText("Slow Rain Clutter (+0.7 kHz)", rx - 65, ry - 20);
    }

    const tx = pad.left + (14.2 / 25) * plotW;
    const ty = h - pad.bottom - (4.4 / 6) * plotH;

    ctx.strokeStyle = "#059669";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(tx, h - pad.bottom);
    ctx.lineTo(tx, ty);
    ctx.lineTo(pad.left, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#059669";
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "600 12px Inter, sans-serif";
    ctx.fillText("Target Locked: 14.2 km, +4.40 kHz", tx + 12, ty + 4);
  }
}

/* ==========================================================================
   MODULE 03: DOPPLER SHIFT & WAVEFORMS
   ========================================================================== */
function updateDopplerLab() {
  const fcGHz = Number($("dopCarrier").value);
  const fc = fcGHz * 1e9;
  const speed = Number($("dopSpeed").value);
  const angleDeg = Number($("dopAngle").value);
  const dir = $("dopDirection").value;

  const cosTheta = Math.cos((angleDeg * Math.PI) / 180);
  const vrMag = speed * cosTheta;
  const vrSigned = dir === "approaching" ? vrMag : -vrMag;
  const fd = calcDoppler(vrSigned, fc);
  const lambdaCm = (C / fc) * 100;

  $("dopCarrierOut").textContent = `${fcGHz.toFixed(1)} GHz`;
  $("dopSpeedOut").textContent = `${speed.toFixed(0)} m/s (${(speed * 3.6).toFixed(1)} km/h)`;
  $("dopAngleOut").textContent = `${angleDeg}° (cos θ = ${cosTheta.toFixed(2)})`;

  $("eqVr").textContent = Math.abs(vrSigned) < 0.01 ? "0.00 m/s" : `${vrSigned > 0 ? "+" : "−"}${vrMag.toFixed(2)} m/s`;
  $("eqLambda").textContent = `${lambdaCm.toFixed(2)} cm`;
  $("eqFd").textContent = formatFreq(fd);

  $("kpiFd").textContent = formatFreq(fd);
  $("kpiFd").className = `kpi-val ${Math.abs(fd) < 0.05 ? "text-slate" : fd > 0 ? "text-blue" : "text-amber"}`;
  $("kpiShiftNote").textContent =
    Math.abs(fd) < 0.05
      ? "Stationary / zero radial speed (no shift)"
      : fd > 0
      ? "Approaching: RX frequency > TX"
      : "Receding: RX frequency < TX";

  $("kpiVr").textContent = Math.abs(vrSigned) < 0.01 ? "0.0 km/h" : `${(vrSigned > 0 ? "+" : "−") + (vrMag * 3.6).toFixed(1)} km/h`;
  $("kpiVrMs").textContent = Math.abs(vrSigned) < 0.01 ? "0.0 m/s radial" : `${vrSigned > 0 ? "+" : "−"}${vrMag.toFixed(1)} m/s radial`;
  $("kpiLambda").textContent = `${lambdaCm.toFixed(2)} cm`;
  $("kpiBand").textContent =
    fcGHz < 4 ? "S-Band Surveillance" : fcGHz < 8 ? "C-Band Weather/Track" : fcGHz < 12 ? "X-Band Radar" : "Ku/K-Band Short Range";

  drawDopplerWaveforms(fd);
}

function drawSingleWave(canvasId, cycles, color, badgeText) {
  const canvas = $(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  ctx.beginPath();
  const amp = h * 0.34;
  for (let x = 0; x <= w; x++) {
    const t = x / w;
    const y = cycles === 0 ? h / 2 : h / 2 - Math.sin(2 * Math.PI * cycles * t) * amp;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = "#475569";
  ctx.font = "500 11px JetBrains Mono, monospace";
  ctx.fillText(badgeText, 12, 18);
}

function drawDopplerWaveforms(fd) {
  const windowMs = Number($("dopWindow").value);
  const windowSec = windowMs / 1000;

  const baseCycles = 22;
  const visualOffset = Math.max(-9, Math.min(14, (fd / 1000) * 1.1));
  const rxCycles = baseCycles + visualOffset;

  const exactBeatCycles = Math.abs(fd) * windowSec;
  const displayBeatCycles = exactBeatCycles < 0.01 ? 0 : Math.min(60, exactBeatCycles);

  drawSingleWave("waveTx", baseCycles, "#2563eb", `TX Reference (Normalized ${baseCycles} cycles)`);
  drawSingleWave(
    "waveRx",
    rxCycles,
    "#d97706",
    Math.abs(fd) < 0.05
      ? "RX Echo (Unchanged wavelength, 0 Hz shift)"
      : fd > 0
      ? "RX Echo (Compressed wavelength, +fd)"
      : "RX Echo (Stretched wavelength, −fd)"
  );
  drawSingleWave(
    "waveIf",
    displayBeatCycles,
    "#059669",
    `Baseband Beat |fd| = ${(Math.abs(fd) / 1000).toFixed(3)} kHz (${exactBeatCycles.toFixed(1)} cycles in ${windowMs} ms)`
  );
}

["dopCarrier", "dopSpeed", "dopAngle", "dopDirection", "dopWindow"].forEach((id) => {
  $(id).addEventListener("input", updateDopplerLab);
});

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    if (btn.dataset.preset === "car") {
      $("dopCarrier").value = 10;
      $("dopSpeed").value = 20;
      $("dopAngle").value = 0;
      $("dopDirection").value = "approaching";
    } else if (btn.dataset.preset === "aircraft") {
      $("dopCarrier").value = 3;
      $("dopSpeed").value = 250;
      $("dopAngle").value = 0;
      $("dopDirection").value = "approaching";
    } else {
      $("dopSpeed").value = 0;
      $("dopAngle").value = 0;
    }
    updateDopplerLab();
  });
});

/* ==========================================================================
   MODULE 04: DETECTION THRESHOLD LAB
   ========================================================================== */
const trueTargets = [
  { pos: 0.18, amp: -24, label: "T1 (−24 dB)" },
  { pos: 0.43, amp: -33, label: "T2 (−33 dB)" },
  { pos: 0.67, amp: -21, label: "T3 (−21 dB)" },
  { pos: 0.86, amp: -41, label: "T4 (−41 dB)" }
];

const noiseSpikes = [
  { pos: 0.29, amp: -46 },
  { pos: 0.54, amp: -45 },
  { pos: 0.77, amp: -47 }
];

function drawThresholdLab() {
  const canvas = $("thresholdCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const threshold = Number($("threshSlider").value);
  const showCfar = $("cfarToggle").checked;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const pad = { left: 58, right: 26, top: 28, bottom: 42 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const minDb = -65;
  const maxDb = -10;
  const yOfDb = (db) => pad.top + ((maxDb - db) / (maxDb - minDb)) * plotH;

  for (let db = -60; db <= -10; db += 10) {
    const y = yOfDb(db);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = "#64748b";
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText(`${db} dB`, 10, y + 4);
  }

  for (let i = 0; i <= 10; i++) {
    const x = pad.left + (i / 10) * plotW;
    ctx.fillStyle = "#64748b";
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText(`R${i * 10}`, x - 10, h - pad.bottom + 22);
  }

  const samples = 560;
  ctx.beginPath();
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    let db = -54 + 4.5 * Math.exp(-Math.pow(u - 0.52, 2) / 0.015) + 1.8 * Math.sin(i * 0.37) + 1.1 * Math.cos(i * 0.81);

    for (const t of trueTargets) {
      const d = u - t.pos;
      const gain = Math.max(0, t.amp - db);
      db += gain * Math.exp(-(d * d) / 0.00014);
    }
    for (const n of noiseSpikes) {
      const d = u - n.pos;
      const gain = Math.max(0, n.amp - db);
      db += gain * Math.exp(-(d * d) / 0.00009);
    }

    const x = pad.left + u * plotW;
    const y = yOfDb(Math.max(minDb, Math.min(maxDb, db)));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  if (showCfar) {
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const cfarDb = -40 + 5.5 * Math.exp(-Math.pow(u - 0.52, 2) / 0.018);
      const x = pad.left + u * plotW;
      const y = yOfDb(cfarDb);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#059669";
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const yThresh = yOfDb(threshold);
  ctx.strokeStyle = "#dc2626";
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad.left, yThresh);
  ctx.lineTo(w - pad.right, yThresh);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#dc2626";
  ctx.font = "600 11.5px JetBrains Mono, monospace";
  ctx.fillText(`Threshold: ${threshold} dB`, w - pad.right - 135, yThresh - 7);

  let detected = 0;
  let falseAlarms = 0;

  trueTargets.forEach((t) => {
    const isHit = t.amp > threshold;
    if (isHit) detected++;
    const x = pad.left + t.pos * plotW;
    const y = yOfDb(t.amp);

    ctx.fillStyle = isHit ? "#059669" : "#94a3b8";
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "600 11px Inter, sans-serif";
    ctx.fillText(`${t.label} ${isHit ? "✓" : "✕"}`, x - 26, y - 10);
  });

  noiseSpikes.forEach((n) => {
    if (n.amp > threshold) {
      falseAlarms++;
      const x = pad.left + n.pos * plotW;
      const y = yOfDb(n.amp);
      ctx.fillStyle = "#d97706";
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "600 11px Inter, sans-serif";
      ctx.fillText("False Alarm", x - 28, y - 10);
    }
  });

  $("threshVal").textContent = `${threshold} dB`;
  $("statDetected").textContent = `${detected} / ${trueTargets.length}`;
  $("statMissed").textContent = `${trueTargets.length - detected}`;
  $("statFalse").textContent = `${falseAlarms}`;

  const regime = $("threshRegime");
  const advice = $("threshAdvice");
  if (threshold <= -45) {
    regime.textContent = "High Sensitivity (High Pfa)";
    regime.className = "badge";
    regime.style.background = "#fffbeb";
    regime.style.color = "#d97706";
    advice.innerHTML =
      "<strong>Low Threshold Warning:</strong> Weak target T4 is detected, but background noise spikes also cross the gate, causing false alarms.";
  } else if (threshold >= -28) {
    regime.textContent = "Strict Gate (Low Pd)";
    regime.className = "badge";
    regime.style.background = "#fef2f2";
    regime.style.color = "#dc2626";
    advice.innerHTML =
      "<strong>High Threshold Warning:</strong> False alarms are eliminated, but genuine moderate/weak targets (T2, T4) fall below the gate and are missed.";
  } else {
    regime.textContent = "Balanced Operating Point";
    regime.className = "badge";
    regime.style.background = "#ecfdf5";
    regime.style.color = "#059669";
    advice.innerHTML =
      "<strong>Balanced Detection:</strong> Primary target echoes cross the threshold cleanly while thermal noise spikes remain below the gate.";
  }
}

$("threshSlider").addEventListener("input", drawThresholdLab);
$("cfarToggle").addEventListener("change", drawThresholdLab);
$("threshReset").addEventListener("click", () => {
  $("threshSlider").value = -36;
  drawThresholdLab();
});

// Initialize all modules on load
updateSimulationTelemetry();
drawFieldSimulation();
selectArchitecture("cw");
updateDopplerLab();
drawThresholdLab();
