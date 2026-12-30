/*
 * The background: blobs that follow the sun over Toronto.
 *
 * 1. Work out where the sun is in Toronto right now, from the date alone, so
 *    the visitor's own time zone never matters.
 * 2. Mix colours and shapes from a few hand-set moments of the day.
 * 3. Add up soft balls and let the total tint the sky a little. Nothing back
 *    there has an edge, so the eye has nothing to hold on to while the text
 *    scrolls past.
 */
(function (root) {
  "use strict";

  var RAD = Math.PI / 180;
  var LATITUDE = 43.6532, LONGITUDE = -79.3832;
  var DROPS = 10;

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

  // sky: top, middle, bottom. blob: top, bottom. show: how far the middle of a
  // blob gets from the sky's colour to its own. sun: size of the biggest blob.
  // moon: strength of the night one. drops: how many small ones, scaled by size.
  // cling: how far they gather around the sun. bend: how much the shapes wobble.
  // Text is dark while the sun is up and light after it sets, so no sky or blob
  // colour falls in between.
  var LOOKS = {
    sunrise: { sky: ["#dfe3fa", "#f7dff0", "#ffe0cf"], blob: ["#ffd0a8", "#ff9c86"], show: 0.6,
      sun: 0.23, moon: 0, drops: 4, size: 1.5, cling: 0.45, bend: 0.045, speed: 0.8 },
    morning: { sky: ["#cfe2fb", "#e6ecfb", "#fdeede"], blob: ["#ffecca", "#ffd5a6"], show: 0.75,
      sun: 0.215, moon: 0, drops: 4, size: 1.35, cling: 0.3, bend: 0.035, speed: 0.9 },
    noon: { sky: ["#b9dcfb", "#d4eafd", "#eef8ff"], blob: ["#fff0cc", "#ffe6ab"], show: 0.8,
      sun: 0.195, moon: 0, drops: 3, size: 1.25, cling: 0.15, bend: 0.035, speed: 1 },
    golden: { sky: ["#c9dcf8", "#f3e4ea", "#ffe3bd"], blob: ["#ffdfa8", "#ffbd7c"], show: 0.65,
      sun: 0.23, moon: 0, drops: 5, size: 1.5, cling: 0.45, bend: 0.055, speed: 0.9 },
    sunset: { sky: ["#dcd3f5", "#fbd5dc", "#ffd3b0"], blob: ["#ffbd7a", "#ff9468"], show: 0.55,
      sun: 0.245, moon: 0, drops: 6, size: 1.7, cling: 0.6, bend: 0.075, speed: 0.8 },
    dusk: { sky: ["#2a1540", "#5a1f4e", "#7b2a45"], blob: ["#8f2f3d", "#ad481d"], show: 0.6,
      sun: 0.245, moon: 0, drops: 6, size: 1.8, cling: 0.6, bend: 0.08, speed: 0.7 },
    blue: { sky: ["#111338", "#2a1c52", "#4d2350"], blob: ["#5b3a7d", "#7a2f5c"], show: 0.55,
      sun: 0.17, moon: 0.45, drops: 8, size: 1.35, cling: 0.3, bend: 0.05, speed: 0.6 },
    night: { sky: ["#080d1d", "#0d1733", "#13224a"], blob: ["#3f528f", "#22366e"], show: 0.5,
      sun: 0.1, moon: 1.25, drops: 10, size: 1, cling: 0, bend: 0.022, speed: 0.5 },
    first: { sky: ["#0d1838", "#26265c", "#54305f"], blob: ["#4f4a8c", "#803c62"], show: 0.55,
      sun: 0.17, moon: 0.45, drops: 8, size: 1.25, cling: 0.25, bend: 0.045, speed: 0.6 },
    dawn: { sky: ["#232450", "#54305f", "#863f56"], blob: ["#93485f", "#a94c3c"], show: 0.55,
      sun: 0.225, moon: 0, drops: 5, size: 1.5, cling: 0.45, bend: 0.055, speed: 0.7 }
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

  function exact(lab) { // red, green and blue from 0 to 255, not yet rounded
    var l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
    var m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
    var s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2], 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(function (v) {
      v = Math.min(1, Math.max(0, v));
      return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    });
  }

  function toRgb(lab) { return exact(lab).map(Math.round); }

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

  // One arrangement of drops.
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
      best.size = 0.045 + 0.04 * r();
      best.power = 0.5 + 0.3 * r();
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

  // Paint one look at time t into a small picture, which the page then enlarges.
  // That is also what keeps this light work for a phone.
  function render(data, cols, rows, look, shape, w, h, t) {
    var unit = Math.sqrt(w * h), bend = look.bend * unit, f = 4 / unit;
    var list = balls(look, shape, w, h, t), lift = new Float32Array(cols), at = 0;
    for (var c = 0; c < cols; c++) lift[c] = bend * Math.sin((c + 0.5) * w / cols * f * 1.3 - shape.turn + t * 0.04);
    for (var j = 0; j < rows; j++) {
      var y = (j + 0.5) * h / rows, k = y / h, side = bend * Math.sin(y * f + shape.turn + t * 0.05);
      var back = k < 0.5 ? mix(look.sky[0], look.sky[1], k * 2) : mix(look.sky[1], look.sky[2], k * 2 - 1);
      var sky = exact(back), blob = exact(mix(back, mix(look.blob[0], look.blob[1], k), look.show));
      for (var i = 0; i < cols; i++, at += 4) {
        var x = (i + 0.5) * w / cols + side, total = 0;
        for (var n = 0; n < list.length; n++) {
          var b = list[n], dx = x - b.x, dy = y + lift[i] - b.y;
          total += b.power * Math.exp(-(dx * dx + dy * dy) / (2 * b.s * b.s));
        }
        var a = 1 - Math.exp(-1.2 * total);
        data[at] = sky[0] + (blob[0] - sky[0]) * a; // the array rounds these itself
        data[at + 1] = sky[1] + (blob[1] - sky[1]) * a;
        data[at + 2] = sky[2] + (blob[2] - sky[2]) * a;
        data[at + 3] = 255;
      }
    }
  }

  if (typeof module !== "undefined") {
    module.exports = { sunAt: sunAt, lookAt: lookAt, toRgb: toRgb, mix: mix, scatter: scatter, render: render };
    return;
  }

  // ---- The page ----

  var doc = root.document, html = doc.documentElement;
  var canvas = doc.getElementById("sky"), pen = canvas.getContext("2d");
  var bar = doc.querySelector('meta[name="theme-color"]');
  var still = root.matchMedia("(prefers-reduced-motion: reduce)");

  var w = 0, h = 0, picture = null, time = 0, last = 0, frame = 0;
  var look, fromLook, lookK = 1;
  var shape = scatter(Math.floor(Math.random() * 4294967296)); // a new arrangement on every visit
  var fixed = null; // a set moment instead of the present, for trying the page out

  function paint() {
    if (!picture) return;
    var now = lookK < 1 ? mix(fromLook, look, ease(lookK)) : look;
    render(picture.data, picture.width, picture.height, now, shape, w, h, time);
    pen.putImageData(picture, 0, 0);
  }

  // Read the time, then move to the look that belongs to it.
  function follow() {
    var date = fixed || new Date(), fresh = lookAt(date);
    if (look && !still.matches) {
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

  function tick(now) {
    frame = root.requestAnimationFrame(tick);
    var gap = now - last;
    if (gap < 45) return; // about 20 frames a second is plenty for this
    last = now;
    var dt = Math.min(gap, 100) / 1000;
    time += dt * look.speed * 0.7;
    lookK = Math.min(1, lookK + dt / 1.2);
    paint();
  }

  function run() {
    root.cancelAnimationFrame(frame);
    if (still.matches) {
      lookK = 1;
      paint();
    } else {
      last = root.performance.now();
      frame = root.requestAnimationFrame(tick);
    }
  }

  function measure() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    var cell = Math.sqrt(w * h) / 144;
    canvas.width = Math.ceil(w / cell); canvas.height = Math.ceil(h / cell);
    picture = pen.createImageData(canvas.width, canvas.height);
    if (look) paint();
  }

  still.addEventListener("change", run);
  root.addEventListener("resize", measure);
  doc.addEventListener("visibilitychange", function () { if (!doc.hidden) follow(); });

  // To try a moment, add it to the address, such as ?at=2027-06-21T21:30-04:00
  var asked = new Date((new URLSearchParams(root.location.search).get("at") || "").replace(" ", "+"));
  if (!isNaN(asked)) fixed = asked;
  root.setSkyTime = function (date) { fixed = date; follow(); };

  measure();
  follow();
  root.setInterval(follow, 60000);
  root.setTimeout(function () { html.classList.add("settled"); }, 500);
  run();
})(typeof window !== "undefined" ? window : this);
