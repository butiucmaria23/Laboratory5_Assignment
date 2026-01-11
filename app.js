(() => {
  const canvas = document.getElementById("chartCanvas");
  const ctx = canvas.getContext("2d");

  const tooltip = document.getElementById("tooltip");

  
  const btnToggle = document.getElementById("btnToggle");
  const btnReset = document.getElementById("btnReset");
  const btnExport = document.getElementById("btnExport");

  const speed = document.getElementById("speed");
  const speedVal = document.getElementById("speedVal");
  const minVal = document.getElementById("minVal");
  const maxVal = document.getElementById("maxVal");

  const toggleGrid = document.getElementById("toggleGrid");
  const smoothing = document.getElementById("smoothing");
  const chartType = document.getElementById("chartType");
  const seriesCount = document.getElementById("seriesCount");
  const theme = document.getElementById("theme");

 
  const stCurrent = document.getElementById("stCurrent");
  const stMin = document.getElementById("stMin");
  const stMax = document.getElementById("stMax");
  const stAvg = document.getElementById("stAvg");
  const stTrend = document.getElementById("stTrend");

  
  const W = canvas.width;   
  const H = canvas.height;  
  const gridX = 150;
  const gridY = 100;
  const stepX = 20;         
  const padding = { left: 55, right: 20, top: 20, bottom: 45 };

  const plotW = W - padding.left - padding.right;
  const plotH = H - padding.top - padding.bottom;
  const maxPoints = Math.floor(plotW / stepX) + 1;

  
  const SERIES_COLORS = [
    "#19d27c", 
    "#4aa3ff", 
    "#ff5c7a"  
  ];

 
  let series = [];

  let timerId = null;
  let running = true;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function getCSSVar(name) {
    return getComputedStyle(document.body).getPropertyValue(name).trim();
  }

  function yToCanvas(val, min, max) {
    
    const t = (val - min) / (max - min || 1);
    return padding.top + (1 - t) * plotH;
  }

  function xToCanvas(i) {
    return padding.left + i * stepX;
  }

  function initSeries(count) {
    const c = parseInt(count, 10);
    series = [];

   
    const patterns = [
      () => randValue(),                                   // pure random
      (i, prev) => clamp(prev + (Math.random() * 80 - 40), getMin(), getMax()), // random walk
      (i) => {                                             // sine-ish + noise
        const base = (getMin() + getMax()) / 2;
        const amp = (getMax() - getMin()) * 0.25;
        return clamp(base + amp * Math.sin(i / 6) + (Math.random()*40-20), getMin(), getMax());
      }
    ];

    for (let s = 0; s < c; s++) {
      const data = [];
      for (let i = 0; i < maxPoints; i++) {
        const v = (s === 0) ? randValue() : patterns[s % patterns.length](i, data[i-1] ?? randValue());
        data.push(v);
      }
      series.push({
        name: `Series ${s + 1}`,
        color: SERIES_COLORS[s % SERIES_COLORS.length],
        data,
        pattern: patterns[s % patterns.length]
      });
    }
  }

  function getMin() {
    return Number(minVal.value);
  }

  function getMax() {
    return Number(maxVal.value);
  }

  function randValue() {
    const a = getMin();
    const b = getMax();
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return lo + Math.random() * (hi - lo);
  }

  function stepData() {
    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

    series.forEach((s, idx) => {
      const prev = s.data[s.data.length - 1];
      const i = s.data.length;
      let next = s.pattern(i, prev);

     
      if (!Number.isFinite(next)) next = randValue();

      next = clamp(next, lo, hi);

      s.data.push(next);
      if (s.data.length > maxPoints) s.data.shift();
    });
  }

  function drawGridAndAxes() {
    const gridColor = getCSSVar("--grid");
    const axisText = getCSSVar("--axisText");

    if (toggleGrid.checked) {
      ctx.save();
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;

    
      for (let x = padding.left; x <= padding.left + plotW + 0.5; x += gridX) {
        ctx.beginPath();
        ctx.moveTo(x, padding.top);
        ctx.lineTo(x, padding.top + plotH);
        ctx.stroke();
      }

      
      for (let y = padding.top; y <= padding.top + plotH + 0.5; y += gridY) {
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(padding.left + plotW, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = axisText;
    ctx.font = "12px system-ui, Arial";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

    
    const ySteps = Math.floor(plotH / gridY);
    for (let k = 0; k <= ySteps; k++) {
      const y = padding.top + k * gridY;
      const t = 1 - (k / (ySteps || 1));
      const val = lo + t * (hi - lo);
      ctx.fillText(val.toFixed(0), padding.left - 8, y);
    }

    
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const xSteps = Math.floor(plotW / gridX);
    for (let k = 0; k <= xSteps; k++) {
      const x = padding.left + k * gridX;
      const idx = Math.round((k * gridX) / stepX);
      ctx.fillText(`${idx}`, x, padding.top + plotH + 10);
    }
    ctx.restore();
  }

  
  function movingAverage(arr, win = 5) {
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      let sum = 0;
      let cnt = 0;
      for (let j = i - Math.floor(win / 2); j <= i + Math.floor(win / 2); j++) {
        if (j >= 0 && j < arr.length) {
          sum += arr[j];
          cnt++;
        }
      }
      out.push(sum / (cnt || 1));
    }
    return out;
  }

  function drawLineSeries(s, values) {
    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 4; 
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    const mode = smoothing.value;

    if (mode === "bezier") {
   
      ctx.beginPath();
      for (let i = 0; i < values.length; i++) {
        const x = xToCanvas(i);
        const y = yToCanvas(values[i], lo, hi);

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          const prevX = xToCanvas(i - 1);
          const prevY = yToCanvas(values[i - 1], lo, hi);
          const midX = (prevX + x) / 2;
          const midY = (prevY + y) / 2;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          if (i === values.length - 1) {
            ctx.quadraticCurveTo(x, y, x, y);
          }
        }
      }
      ctx.stroke();
    } else {
      
      ctx.beginPath();
      values.forEach((v, i) => {
        const x = xToCanvas(i);
        const y = yToCanvas(v, lo, hi);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAreaSeries(s, values) {
    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

    const baseY = padding.top + plotH;

    // Fill
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = s.color;

    ctx.beginPath();
    ctx.moveTo(xToCanvas(0), baseY);

    values.forEach((v, i) => {
      const x = xToCanvas(i);
      const y = yToCanvas(v, lo, hi);
      ctx.lineTo(x, y);
    });

    ctx.lineTo(xToCanvas(values.length - 1), baseY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();


    drawLineSeries(s, values);
  }

  function drawBarSeries(s, values) {
    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

    const barW = Math.max(4, Math.floor(stepX * 0.75));
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = s.color;

    for (let i = 0; i < values.length; i++) {
      const x = xToCanvas(i) - barW / 2;
      const y = yToCanvas(values[i], lo, hi);
      const h = (padding.top + plotH) - y;
      ctx.fillRect(x, y, barW, h);
    }
    ctx.restore();
  }

  function drawScatterSeries(s, values) {
    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

    ctx.save();
    ctx.fillStyle = s.color;
    for (let i = 0; i < values.length; i++) {
      const x = xToCanvas(i);
      const y = yToCanvas(values[i], lo, hi);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAllSeries() {
    
    series.forEach((s) => {
      let values = s.data.slice();

      if (smoothing.value === "ma") {
        values = movingAverage(values, 7);
      }

      const type = chartType.value;
      if (type === "line") drawLineSeries(s, values);
      else if (type === "area") drawAreaSeries(s, values);
      else if (type === "bar") drawBarSeries(s, values);
      else if (type === "scatter") drawScatterSeries(s, values);
    });
  }

  function computeStatsFromPrimarySeries() {
   
    if (!series[0]) return;

    const arr = series[0].data;
    const cur = arr[arr.length - 1];
    let mn = Infinity, mx = -Infinity, sum = 0;
    for (const v of arr) {
      mn = Math.min(mn, v);
      mx = Math.max(mx, v);
      sum += v;
    }
    const avg = sum / (arr.length || 1);

    const prev = arr[arr.length - 2] ?? cur;
    const trend = cur > prev ? "Rising ↑" : (cur < prev ? "Falling ↓" : "Flat →");

    stCurrent.textContent = cur.toFixed(2);
    stMin.textContent = mn.toFixed(2);
    stMax.textContent = mx.toFixed(2);
    stAvg.textContent = avg.toFixed(2);
    stTrend.textContent = trend;
  }

  function clear() {
    ctx.clearRect(0, 0, W, H);
  }

  function draw() {
    clear();
    drawGridAndAxes();
    drawAllSeries();
    computeStatsFromPrimarySeries();
  }

  function startTimer() {
    stopTimer();
    const ms = Number(speed.value);
    timerId = setInterval(() => {
      stepData();
      draw();
    }, ms);
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  
  function findNearestPoint(mx, my) {
    const lo = Math.min(getMin(), getMax());
    const hi = Math.max(getMin(), getMax());

   
    const inside =
      mx >= padding.left && mx <= padding.left + plotW &&
      my >= padding.top && my <= padding.top + plotH;

    if (!inside) return null;

   
    const idx = Math.round((mx - padding.left) / stepX);
    const i = clamp(idx, 0, maxPoints - 1);

    let best = null;
    let bestDist = Infinity;

    series.forEach((s) => {
      const v = s.data[i];
      if (!Number.isFinite(v)) return;
      const x = xToCanvas(i);
      const y = yToCanvas(v, lo, hi);
      const d = Math.hypot(mx - x, my - y);
      if (d < bestDist) {
        bestDist = d;
        best = { series: s, i, v, x, y, d };
      }
    });

    
    if (best && bestDist <= 18) return best;
    return null;
  }

  function setTooltip(found, clientX, clientY) {
    if (!found) {
      tooltip.hidden = true;
      return;
    }

    tooltip.hidden = false;
    tooltip.textContent = `${found.series.name} | i=${found.i} | value=${found.v.toFixed(2)}`;

   
    const wrap = canvas.parentElement.getBoundingClientRect();
    const left = clientX - wrap.left + 12;
    const top = clientY - wrap.top + 12;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }


  btnToggle.addEventListener("click", () => {
    running = !running;
    btnToggle.textContent = running ? "Pause" : "Start";
    if (running) startTimer();
    else stopTimer();
  });

  btnReset.addEventListener("click", () => {
    initSeries(seriesCount.value);
    draw();
  });

  speed.addEventListener("input", () => {
    speedVal.textContent = speed.value;
  });

  speed.addEventListener("change", () => {
    if (running) startTimer();
  });

  minVal.addEventListener("change", () => {
   
    draw();
  });

  maxVal.addEventListener("change", () => {
    draw();
  });

  toggleGrid.addEventListener("change", draw);
  smoothing.addEventListener("change", draw);
  chartType.addEventListener("change", draw);

  seriesCount.addEventListener("change", () => {
    initSeries(seriesCount.value);
    draw();
  });

  theme.addEventListener("change", () => {
    document.body.classList.remove("theme-dark", "theme-light", "theme-contrast");
    document.body.classList.add(theme.value);
    draw();
  });

  btnExport.addEventListener("click", () => {
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "chart.png";
    a.click();
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);

    const found = findNearestPoint(mx, my);
    setTooltip(found, e.clientX, e.clientY);
  });

  canvas.addEventListener("mouseleave", () => {
    tooltip.hidden = true;
  });

  
  speedVal.textContent = speed.value;
  initSeries(seriesCount.value);
  draw();
  startTimer();
})();
