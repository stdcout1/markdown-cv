/*
 * The background: blobs that follow the sun over Toronto.
 *
 * 1. Work out where the sun is in Toronto right now, from the date alone, so
 *    the visitor's own time zone never matters.
 * 2. Mix colours and shapes from a few hand-set moments of the day.
 * 3. Add up soft balls on a grid and trace the line where the total crosses
 *    one level (marching squares). Balls that come close flow together.
 */
(function (root) {
  "use strict";

  var RAD = Math.PI / 180;
  var LATITUDE = 43.6532, LONGITUDE = -79.3832;
  var DROPS = 26;

  // ---- Where the sun is ----

  // Height above the horizon in degrees, and the hour angle (0 at solar noon,
  // negative before it). Standard low-precision formula, good to about 0.01°.
  function sunAt(date) {
    var days = date.getTime() / 86400000 + 2440587.5 - 2451545;
    var g = (357.529 + 0.98560028 * days) * RAD;
    var q = 280.459 + 0.98564736 * days;
    var lon = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
    var tilt = (23.439 - 0.00000036 * days) * RAD;
    var ra = Math.atan2(Math.cos(tilt) * Math.sin(lon), Math.cos(lon));
    var dec = Math.asin(Math.sin(tilt) * Math.sin(lon));
    var sidereal = (280.46062 + 360.98564737 * days + LONGITUDE) * RAD;
    var hour = sidereal - ra;
    hour = Math.atan2(Math.sin(hour), Math.cos(hour));
    var lat = LATITUDE * RAD;
    var height = Math.asin(Math.sin(lat) * Math.sin(dec) +
      Math.cos(lat) * Math.cos(dec) * Math.cos(hour)) / RAD;
    // 0.833° allows for the sun's radius and the bending of light, as
    // published sunrise and sunset times do.
    var edge = Math.sin(-0.833 * RAD);
    var half = Math.acos((edge - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec)));
    return { height: height + 0.833, noon: 90 - LATITUDE + dec / RAD + 0.833, hour: hour, half: half };
  }

  // ---- What each moment looks like ----

  // sky: top, middle, bottom. blob: top, bottom. sun: size of the biggest
  // blob. moon: strength of the night one. drops: how many small ones, scaled
  // by size. cling: how far they gather around the sun. bend: how much every
  // outline wobbles. Text is dark while the sun is up and light after it sets,
  // so no sky or blob colour falls in between.
  var LOOKS = {
    sunrise: { sky: ["#dfe3fa", "#f7dff0", "#ffe0cf"], blob: ["#ffd0a8", "#ff9c86"], glow: 0.4,
      sun: 0.23, moon: 0, drops: 6, size: 1.5, cling: 0.45, bend: 0.045, speed: 0.8 },
    morning: { sky: ["#cfe2fb", "#e6ecfb", "#fdeede"], blob: ["#ffe08a", "#ffbe72"], glow: 0.45,
      sun: 0.215, moon: 0, drops: 6, size: 1.35, cling: 0.3, bend: 0.035, speed: 0.9 },
    noon: { sky: ["#b9dcfb", "#d4eafd", "#eef8ff"], blob: ["#ffe76a", "#ffd23a"], glow: 0.5,
      sun: 0.195, moon: 0, drops: 5, size: 1.25, cling: 0.15, bend: 0.035, speed: 1 },
    golden: { sky: ["#c9dcf8", "#f3e4ea", "#ffe3bd"], blob: ["#ffd76a", "#ffac52"], glow: 0.5,
      sun: 0.23, moon: 0, drops: 8, size: 1.5, cling: 0.45, bend: 0.055, speed: 0.9 },
    sunset: { sky: ["#dcd3f5", "#fbd5dc", "#ffd3b0"], blob: ["#ffbd7a", "#ff9468"], glow: 0.5,
      sun: 0.245, moon: 0, drops: 11, size: 1.7, cling: 0.6, bend: 0.075, speed: 0.8 },
    dusk: { sky: ["#2a1540", "#5a1f4e", "#7b2a45"], blob: ["#8f2f3d", "#ad481d"], glow: 0.4,
      sun: 0.245, moon: 0, drops: 12, size: 1.8, cling: 0.6, bend: 0.08, speed: 0.7 },
    blue: { sky: ["#111338", "#2a1c52", "#4d2350"], blob: ["#5b3a7d", "#7a2f5c"], glow: 0.38,
      sun: 0.17, moon: 0.45, drops: 20, size: 1.35, cling: 0.3, bend: 0.05, speed: 0.6 },
    night: { sky: ["#080d1d", "#0d1733", "#13224a"], blob: ["#3f528f", "#22366e"], glow: 0.35,
      sun: 0.1, moon: 1.25, drops: 26, size: 1, cling: 0, bend: 0.022, speed: 0.5 },
    first: { sky: ["#0d1838", "#26265c", "#54305f"], blob: ["#4f4a8c", "#803c62"], glow: 0.38,
      sun: 0.17, moon: 0.45, drops: 17, size: 1.25, cling: 0.25, bend: 0.045, speed: 0.6 },
    dawn: { sky: ["#232450", "#54305f", "#863f56"], blob: ["#93485f", "#a94c3c"], glow: 0.4,
      sun: 0.225, moon: 0, drops: 9, size: 1.5, cling: 0.45, bend: 0.055, speed: 0.7 }
  };

  // The day as [height of the sun, look], for the way up and the way down.
  var UP = { light: [[0, "sunrise"], [7, "morning"], [20, "noon"]], dark: [[0, "dawn"], [-6, "first"], [-13, "night"]] };
  var DOWN = { light: [[0, "sunset"], [7, "golden"], [20, "noon"]], dark: [[0, "dusk"], [-6, "blue"], [-13, "night"]] };

  // ---- Colour, mixed in OKLab so that no step turns muddy ----

  function toLab(hex) {
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    var l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]);
    var m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]);
    var s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }

  function toRgb(lab) {
    var l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
    var m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
    var s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2], 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(function (v) {
      v = Math.min(1, Math.max(0, v));
      return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    });
  }

  function css(lab) { return "rgb(" + toRgb(lab).join(",") + ")"; }

  Object.keys(LOOKS).forEach(function (name) {
    LOOKS[name].sky = LOOKS[name].sky.map(toLab);
    LOOKS[name].blob = LOOKS[name].blob.map(toLab);
  });

  // ---- Mixing numbers, colours and whole looks ----

  function mix(a, b, k) {
    if (typeof a === "number") return a + (b - a) * k;
    if (Array.isArray(a)) return a.map(function (v, i) { return mix(v, b[i], k); });
    var out = {};
    for (var key in b) out[key] = mix(a[key], b[key], k);
    return out;
  }

  function ease(k) { return k * k * (3 - 2 * k); }

  // The look for one moment, with the place of the sun as fractions of the page.
  function lookAt(date) {
    var sun = sunAt(date);
    var light = sun.height >= 0;
    var steps = (sun.hour < 0 ? UP : DOWN)[light ? "light" : "dark"];
    var h = Math.abs(sun.height), look = LOOKS[steps[2][1]];
    for (var i = 0; i < 2; i++) {
      var lo = Math.abs(steps[i][0]), hi = Math.abs(steps[i + 1][0]);
      if (h < hi) { look = mix(LOOKS[steps[i][1]], LOOKS[steps[i + 1][1]], ease((h - lo) / (hi - lo))); break; }
    }
    look = mix(look, look, 0);
    // East is left. The sun crosses the page between sunrise and sunset.
    look.x = 0.5 + 0.4 * Math.max(-1.1, Math.min(1.1, sun.hour / sun.half));
    look.y = light ? 0.98 - 0.6 * Math.sin(Math.PI / 2 * Math.min(1, sun.height / sun.noon)) : 0.98 + Math.min(0.5, h * 0.035);
    look.light = light;
    return look;
  }

  // ---- Shapes ----

  // Small seeded random number generator (mulberry32).
  function random(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // One arrangement of drops. "New shapes" makes another.
  function scatter(seed) {
    var r = random(seed), drops = [];
    for (var i = 0; i < DROPS; i++) {
      // Of several random places, keep the one farthest from the other drops.
      var best = null, room = -1;
      for (var n = 0; n < 14; n++) {
        var p = { x: r(), y: r() }, near = 9;
        drops.forEach(function (d) { near = Math.min(near, Math.hypot(d.x - p.x, d.y - p.y)); });
        if (near > room) { room = near; best = p; }
      }
      best.size = 0.014 + 0.026 * r() * r();
      best.power = 0.95 + 0.25 * r();
      best.near = r();      // how closely it follows the sun when gathered
      best.a = r() * 6.283; // phases and speeds of its drift
      best.b = r() * 6.283;
      best.sa = 0.05 + 0.09 * r();
      best.sb = 0.05 + 0.09 * r();
      drops.push(best);
    }
    return { drops: drops, turn: r() * 6.283 };
  }

  // The balls to add up for one look at time t, in pixels.
  function balls(look, shape, w, h, t) {
    var unit = Math.sqrt(w * h), out = [], tall = h > w;
    var x = look.x * w + 0.012 * unit * Math.sin(t * 0.11);
    var y = look.y * (tall ? 0.94 : 1) * h + 0.012 * unit * Math.cos(t * 0.09);
    out.push({ x: x, y: y, s: look.sun * unit, power: 1.35 });
    // A second, smaller part keeps the sun from ever being a plain circle.
    out.push({ x: x + 0.62 * look.sun * 1.6 * unit * Math.cos(t * 0.07 + shape.turn),
      y: y + 0.62 * look.sun * 1.6 * unit * Math.sin(t * 0.07 + shape.turn), s: look.sun * 0.5 * unit, power: 0.8 });
    if (look.moon > 0.05) {
      out.push({ x: (tall ? 0.8 : 0.52) * w + 0.015 * unit * Math.sin(t * 0.06), y: (tall ? 0.1 : 0.17) * h, s: 0.11 * unit, power: look.moon });
    }
    shape.drops.forEach(function (d, i) {
      var here = Math.max(0, Math.min(1, look.drops - i)); // the last drop fades in or out
      if (!here) return;
      var pull = look.cling * (0.35 + 0.65 * d.near), drift = 0.045 * unit;
      out.push({
        x: mix(d.x * w, x, pull) + drift * Math.sin(t * d.sa + d.a),
        y: mix(d.y * h, Math.min(y, h), pull) + drift * Math.cos(t * d.sb + d.b),
        s: d.size * look.size * unit, power: d.power * here
      });
    });
    return out;
  }

  // Total influence at every grid point.
  function sample(list, look, turn, w, h, t, cell, extra) {
    var cols = Math.ceil(w / cell) + 3, rows = Math.ceil(h / cell) + 3;
    var values = new Float32Array(cols * rows);
    var unit = Math.sqrt(w * h), bend = look.bend * unit, f = 4 / unit;
    if (extra && extra.power > 0.02) list = list.concat([{ x: extra.x, y: extra.y, s: 0.045 * unit, power: extra.power }]);
    list.forEach(function (b) {
      var reach = 3.2 * b.s + bend, k = 1 / (2 * b.s * b.s);
      var i0 = Math.max(0, Math.floor((b.x - reach) / cell) + 1), i1 = Math.min(cols - 1, Math.ceil((b.x + reach) / cell) + 1);
      var j0 = Math.max(0, Math.floor((b.y - reach) / cell) + 1), j1 = Math.min(rows - 1, Math.ceil((b.y + reach) / cell) + 1);
      for (var j = j0; j <= j1; j++) {
        var gy = (j - 1) * cell, side = bend * Math.sin(gy * f + turn + t * 0.05);
        for (var i = i0; i <= i1; i++) {
          var gx = (i - 1) * cell;
          var dx = gx + side - b.x, dy = gy + bend * Math.sin(gx * f * 1.3 - turn + t * 0.04) - b.y;
          values[j * cols + i] += b.power * Math.exp(-(dx * dx + dy * dy) * k);
        }
      }
    });
    return { values: values, cols: cols, rows: rows, cell: cell };
  }

  // Trace where the grid crosses a level, as an SVG path.
  function outline(grid, level) {
    var cols = grid.cols, rows = grid.rows, cell = grid.cell, v = Float32Array.from(grid.values);
    // A low rim just outside the page closes every outline.
    for (var c = 0; c < cols; c++) v[c] = v[(rows - 1) * cols + c] = -9;
    for (var r = 0; r < rows; r++) v[r * cols] = v[r * cols + cols - 1] = -9;
    var next = new Map(), points = new Map();

    function cross(a, b, id) { // where the edge from a to b meets the level
      if (!points.has(id)) {
        var k = (level - v[a]) / (v[b] - v[a]);
        points.set(id, [(mix(a % cols, b % cols, k) - 1) * cell,
          (mix((a / cols) | 0, (b / cols) | 0, k) - 1) * cell]);
      }
      return id;
    }

    for (var j = 0; j < rows - 1; j++) {
      for (var i = 0; i < cols - 1; i++) {
        var tl = j * cols + i, tr = tl + 1, bl = tl + cols, br = bl + 1;
        var inside = (v[tl] > level) + (v[tr] > level) + (v[bl] > level) + (v[br] > level);
        if (inside === 0 || inside === 4) continue;
        var ring = [tl, tr, br, bl];
        var ids = [tl * 2, tr * 2 + 1, bl * 2, tl * 2 + 1]; // top, right, bottom, left
        var enter = [], leave = [];
        for (var e = 0; e < 4; e++) {
          var a = ring[e], b = ring[(e + 1) % 4];
          var inA = v[a] > level, inB = v[b] > level;
          if (inA === inB) continue;
          (inB ? enter : leave).push({ at: e, id: cross(Math.min(a, b), Math.max(a, b), ids[e]) });
        }
        if (enter.length === 1) {
          next.set(leave[0].id, enter[0].id);
        } else {
          // Two corners in, two out: the middle decides whether they join.
          var joined = (v[tl] + v[tr] + v[bl] + v[br]) / 4 > level;
          leave.forEach(function (out) {
            var own = (enter[0].at + 1) % 4 === out.at ? 0 : 1;
            next.set(out.id, enter[joined ? 1 - own : own].id);
          });
        }
      }
    }

    var d = "";
    while (next.size) {
      var start = next.keys().next().value, at = start, loop = [];
      do {
        loop.push(points.get(at));
        var to = next.get(at);
        next.delete(at);
        at = to;
      } while (at !== start && at !== undefined);
      if (loop.length < 4) continue;
      // Curve through the midpoints, so that the grid never shows.
      var last = loop[loop.length - 1], p = loop[0];
      d += "M" + ((last[0] + p[0]) / 2).toFixed(1) + " " + ((last[1] + p[1]) / 2).toFixed(1);
      for (var n = 0; n < loop.length; n++) {
        p = loop[n];
        var q = loop[(n + 1) % loop.length];
        d += "Q" + p[0].toFixed(1) + " " + p[1].toFixed(1) + " " +
          ((p[0] + q[0]) / 2).toFixed(1) + " " + ((p[1] + q[1]) / 2).toFixed(1);
      }
      d += "Z";
    }
    return d;
  }

  if (typeof module !== "undefined") {
    module.exports = { sunAt: sunAt, lookAt: lookAt, toRgb: toRgb, mix: mix };
    return;
  }

  // ---- The page ----

  var doc = root.document, html = doc.documentElement;
  var canvas = doc.getElementById("sky"), pen = canvas.getContext("2d");
  var glow = doc.createElement("canvas"), glowPen = glow.getContext("2d");
  var pause = doc.getElementById("pause"), clockText = doc.getElementById("clock");
  var bar = doc.querySelector('meta[name="theme-color"]');
  var still = root.matchMedia("(prefers-reduced-motion: reduce)");

  var w = 0, h = 0, scale = 1, time = 0, last = 0, frame = 0, paused = false;
  var look, fromLook, lookK = 1, shape, fromShape, shapeK = 1;
  var fixed = null; // a set moment instead of the present, for trying the page out
  var pointer = { x: 0, y: 0, tx: 0, ty: 0, power: 0, goal: 0 };

  function paint() {
    if (!w || !h) return;
    var now = lookK < 1 ? mix(fromLook, look, ease(lookK)) : look;
    var set = shapeK < 1 ? mix(fromShape, shape, ease(shapeK)) : shape;
    var cell = Math.max(6, Math.sqrt(w * h) / 95);
    var grid = sample(balls(now, set, w, h, time), now, set.turn, w, h, time, cell, pointer);

    pen.setTransform(scale, 0, 0, scale, 0, 0);
    var sky = pen.createLinearGradient(0, 0, 0, h);
    var ink = pen.createLinearGradient(0, 0, 0, h);
    for (var n = 0; n <= 8; n++) {
      var k = n / 8;
      sky.addColorStop(k, css(k < 0.5 ? mix(now.sky[0], now.sky[1], k * 2) : mix(now.sky[1], now.sky[2], k * 2 - 1)));
      ink.addColorStop(k, css(mix(now.blob[0], now.blob[1], k)));
    }
    pen.fillStyle = sky;
    pen.fillRect(0, 0, w, h);

    // A soft glow around each blob, drawn one pixel per grid point and enlarged.
    if (glow.width !== grid.cols || glow.height !== grid.rows) { glow.width = grid.cols; glow.height = grid.rows; }
    var image = glowPen.createImageData(grid.cols, grid.rows), at = 0;
    for (var j = 0; j < grid.rows; j++) {
      var rgb = toRgb(mix(now.blob[0], now.blob[1], j / grid.rows));
      for (var i = 0; i < grid.cols; i++, at++) {
        var a = Math.min(1, Math.max(0, (grid.values[at] - 0.08) / 0.42));
        image.data[at * 4] = rgb[0]; image.data[at * 4 + 1] = rgb[1]; image.data[at * 4 + 2] = rgb[2];
        image.data[at * 4 + 3] = 255 * now.glow * a * Math.sqrt(a);
      }
    }
    glowPen.putImageData(image, 0, 0);
    pen.imageSmoothingEnabled = true;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(glow, -1.5 * cell, -1.5 * cell, grid.cols * cell, grid.rows * cell);

    pen.fillStyle = ink;
    pen.fill(new root.Path2D(outline(grid, 0.5)));
  }

  // Read the time, then move to the look that belongs to it.
  function follow() {
    var date = fixed || new Date(), fresh = lookAt(date);
    clockText.textContent = date.toLocaleTimeString("en-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" })
      .replace("a.m.", "AM").replace("p.m.", "PM");
    if (look && !still.matches && !paused) {
      fromLook = lookK < 1 ? mix(fromLook, look, ease(lookK)) : look;
      lookK = 0;
    } else {
      lookK = 1;
    }
    look = fresh;
    html.classList.toggle("night", !fresh.light);
    if (bar) bar.content = css(fresh.sky[0]);
    paint();
  }

  function reshape() {
    var fresh = scatter(Math.floor(Math.random() * 4294967296));
    if (shape && !still.matches && !paused) {
      fromShape = shapeK < 1 ? mix(fromShape, shape, ease(shapeK)) : shape;
      shapeK = 0;
    } else {
      shapeK = 1;
    }
    shape = fresh;
  }

  function tick(now) {
    frame = root.requestAnimationFrame(tick);
    var gap = now - last;
    if (gap < 30) return; // about 30 frames a second is plenty for this
    last = now;
    var dt = Math.min(gap, 100) / 1000;
    time += dt * look.speed;
    lookK = Math.min(1, lookK + dt / 1.2);
    shapeK = Math.min(1, shapeK + dt / 1.8);
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
    pointer.power += (pointer.goal - pointer.power) * Math.min(1, dt * 2);
    paint();
  }

  function run() {
    root.cancelAnimationFrame(frame);
    pause.hidden = still.matches;
    pause.textContent = paused ? "Play" : "Pause";
    if (still.matches || paused) {
      lookK = shapeK = 1;
      paint();
    } else {
      last = root.performance.now();
      frame = root.requestAnimationFrame(tick);
    }
  }

  function measure() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    scale = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    if (look) paint();
  }

  doc.getElementById("again").addEventListener("click", function () { reshape(); paint(); });
  doc.getElementById("save").addEventListener("click", function () { root.print(); });
  pause.addEventListener("click", function () { paused = !paused; run(); });
  still.addEventListener("change", run);
  root.addEventListener("resize", measure);
  doc.addEventListener("visibilitychange", function () { if (!doc.hidden) follow(); });
  root.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    pointer.tx = e.clientX; pointer.ty = e.clientY;
    if (pointer.power < 0.02) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    pointer.goal = 0.85;
  });
  html.addEventListener("mouseleave", function () { pointer.goal = 0; });

  // To try a moment, add it to the address, such as ?at=2027-06-21T21:30-04:00
  var asked = new Date((new URLSearchParams(root.location.search).get("at") || "").replace(" ", "+"));
  if (!isNaN(asked)) fixed = asked;
  root.setSkyTime = function (date) { fixed = date; follow(); };

  reshape();
  measure();
  follow();
  html.classList.add("js");
  root.setInterval(follow, 60000);
  run();
})(typeof window !== "undefined" ? window : this);
