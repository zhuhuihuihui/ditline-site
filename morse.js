/* Ditline web tools: Morse table, timing and Koch logic.
   Ported from the Ditline app engine (Engine/Morse.swift, Engine/Koch.swift) so the browser matches the app. */
(function (root) {
  'use strict';
  // International Morse (ITU-R M.1677-1) plus common punctuation, same table as the app.
  var TABLE = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
    I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
    Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
    Y: '-.--', Z: '--..',
    '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....',
    '7': '--...', '8': '---..', '9': '----.',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.',
    '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-',
    '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.'
  };
  // Prosigns are sent as one character with no inter-letter gap. Typed as <AR>.
  var PROSIGNS = { AR: '.-.-.', SK: '...-.-', BT: '-...-', KN: '-.--.', SOS: '...---...' };
  var REVERSE = {};
  Object.keys(TABLE).forEach(function (k) { REVERSE[TABLE[k]] = k; });
  // SK and SOS have no single-character equivalent, so decoding shows them as prosigns.
  REVERSE['...-.-'] = '<SK>';
  REVERSE['...---...'] = 'SOS';
  // Koch order (LCWO), the order the app's lessons add characters.
  var KOCH = 'KMURESNAPTLWI.JZ=FOY,VG5/Q92H38B?47C1D60X'.split('');

  // Text -> list of tokens {ch, code}, words separated by null. Unknown characters are skipped.
  function tokens(text) {
    var out = [], s = String(text).toUpperCase(), i = 0, pendingWord = false;
    while (i < s.length) {
      var c = s[i];
      if (c === '<') {
        var close = s.indexOf('>', i);
        if (close > i && PROSIGNS[s.slice(i + 1, close)]) {
          if (pendingWord && out.length) out.push(null);
          pendingWord = false;
          out.push({ ch: s.slice(i, close + 1), code: PROSIGNS[s.slice(i + 1, close)] });
          i = close + 1; continue;
        }
      }
      i++;
      if (/\s/.test(c)) { if (out.length) pendingWord = true; continue; }
      if (TABLE[c]) {
        if (pendingWord && out.length) out.push(null);
        pendingWord = false;
        out.push({ ch: c, code: TABLE[c] });
      }
    }
    return out;
  }

  // Text -> ". -- ..." with characters split by a space and words by " / ".
  function encode(text) {
    var words = [[]];
    tokens(text).forEach(function (t) {
      if (t === null) words.push([]); else words[words.length - 1].push(t.code);
    });
    return words.filter(function (w) { return w.length; }).map(function (w) { return w.join(' '); }).join(' / ');
  }

  // Morse -> text. Accepts . and - (also · • _ − – —), characters split by spaces, words by / or | or 3+ spaces.
  function decode(morse) {
    var s = String(morse).replace(/[·•∙]/g, '.').replace(/[_−–—]/g, '-').trim();
    if (!s) return '';
    return s.split(/\s*[\/|]\s*|\s{3,}|\n+/).filter(function (w) { return w.length; }).map(function (word) {
      return word.split(/\s+/).map(function (code) { return REVERSE[code] || '?'; }).join('');
    }).join(' ');
  }

  // Text -> on/off elements in dot units, as in the app: dot 1, dash 3, intra 1, letter gap 3, word gap 7.
  function elements(text) {
    var out = [], prevWasWordGap = false;
    tokens(text).forEach(function (t) {
      if (t === null) { prevWasWordGap = true; return; }
      if (out.length) out.push({ on: false, units: prevWasWordGap ? 7 : 3 });
      prevWasWordGap = false;
      t.code.split('').forEach(function (s, i) {
        if (i > 0) out.push({ on: false, units: 1 });
        out.push({ on: true, units: s === '.' ? 1 : 3 });
      });
    });
    return out;
  }

  // Seconds per dot unit at wpm (PARIS = 50 units).
  function unit(wpm) { return 1.2 / wpm; }

  // Durations in seconds. Farnsworth: characters at wpm, letter and word gaps stretched so the overall
  // speed is effectiveWPM (ARRL formula). effectiveWPM >= wpm means no stretch.
  function timeline(els, wpm, effectiveWPM) {
    var u = unit(wpm), gap = u;
    if (effectiveWPM && effectiveWPM < wpm) gap = ((60 * wpm - 37.2 * effectiveWPM) / (effectiveWPM * wpm)) / 19;
    return els.map(function (e) {
      if (e.on) return { on: true, seconds: e.units * u };
      return { on: false, seconds: e.units === 1 ? u : e.units * gap };
    });
  }

  // Koch lesson: `groups` groups of `size` random characters from the unlocked set; the newest is drawn twice as often.
  function kochLesson(level, rnd, groups, size) {
    rnd = rnd || Math.random; groups = groups || 5; size = size || 5;
    var chars = KOCH.slice(0, level), pool = chars.concat([chars[chars.length - 1]]), out = [];
    for (var g = 0; g < groups; g++) {
      var w = '';
      for (var i = 0; i < size; i++) w += pool[Math.floor(rnd() * pool.length)];
      out.push(w);
    }
    return out.join(' ');
  }

  // Copy accuracy: 1 - edit distance / sent length over characters with spaces removed, floored at 0.
  function strip(s) { return String(s).toUpperCase().replace(/\s+/g, '').split(''); }
  function accuracy(sent, copied) {
    var a = strip(sent), b = strip(copied);
    if (!a.length) return b.length ? 0 : 1;
    var prev = [];
    for (var j = 0; j <= b.length; j++) prev.push(j);
    for (var i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return Math.max(0, 1 - prev[b.length] / a.length);
  }

  // Sent characters the copy got wrong or left out, each once, in the order first missed.
  function missed(sent, copied) {
    var a = strip(sent), b = strip(copied), i, j;
    if (!a.length) return [];
    var d = [];
    for (i = 0; i <= a.length; i++) { d.push([]); for (j = 0; j <= b.length; j++) d[i][j] = i === 0 ? j : (j === 0 ? i : 0); }
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    var m = []; i = a.length; j = b.length;
    while (i > 0) {
      if (j > 0 && a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1]) { i--; j--; }
      else if (j > 0 && d[i][j] === d[i - 1][j - 1] + 1) { m.push(a[i - 1]); i--; j--; }
      else if (d[i][j] === d[i - 1][j] + 1) { m.push(a[i - 1]); i--; }
      else j--;
    }
    var seen = {};
    return m.reverse().filter(function (c) { if (seen[c]) return false; seen[c] = 1; return true; });
  }

  var M = { TABLE: TABLE, PROSIGNS: PROSIGNS, KOCH: KOCH, encode: encode, decode: decode, elements: elements,
    unit: unit, timeline: timeline, kochLesson: kochLesson, accuracy: accuracy, missed: missed, PASS: 0.9 };

  // Web Audio player: sine tone with 5 ms raised-cosine-like ramps, like the app's renderer.
  // onMark(on) is called in step with the sound for the visual lamp.
  M.Player = function () {
    var ctx = null, gain = null, osc = null, timers = [], endTimer = null, self = this;
    this.playing = false;
    this.ensure = function () {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    };
    this.stop = function () {
      timers.forEach(clearTimeout); timers = [];
      if (endTimer) clearTimeout(endTimer);
      if (osc) { try { gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, ctx.currentTime); osc.stop(); } catch (e) {} osc = null; }
      if (self.playing && self.onMark) self.onMark(false);
      if (self.playing && self.onEnd) self.onEnd();
      self.playing = false;
    };
    // opts: {wpm, effectiveWPM, pitch, sound (bool), volume 0..1}
    this.play = function (text, opts) {
      self.stop();
      var tl = timeline(elements(text), opts.wpm, opts.effectiveWPM);
      if (!tl.length) return 0;
      var sound = opts.sound !== false, c = sound ? self.ensure() : null, ramp = 0.005;
      var t0 = c ? c.currentTime + 0.08 : 0, t = 0, vol = opts.volume == null ? 0.5 : opts.volume;
      if (c) {
        osc = c.createOscillator(); gain = c.createGain();
        osc.type = 'sine'; osc.frequency.value = opts.pitch || 700;
        gain.gain.setValueAtTime(0, t0);
        osc.connect(gain); gain.connect(c.destination);
      }
      var startWall = (root.performance ? performance.now() : Date.now()) + 80;
      tl.forEach(function (seg) {
        if (seg.on) {
          if (c) {
            var r = Math.min(ramp, seg.seconds / 2);
            gain.gain.setValueAtTime(0, t0 + t);
            gain.gain.linearRampToValueAtTime(vol, t0 + t + r);
            gain.gain.setValueAtTime(vol, t0 + t + seg.seconds - r);
            gain.gain.linearRampToValueAtTime(0, t0 + t + seg.seconds);
          }
          if (self.onMark) {
            var on = t, off = t + seg.seconds;
            timers.push(setTimeout(function () { self.onMark(true); }, Math.max(0, startWall - performance.now() + on * 1000)));
            timers.push(setTimeout(function () { self.onMark(false); }, Math.max(0, startWall - performance.now() + off * 1000)));
          }
        }
        t += seg.seconds;
      });
      if (c) { osc.start(t0); osc.stop(t0 + t + 0.05); }
      self.playing = true;
      endTimer = setTimeout(function () { self.playing = false; osc = null; if (self.onEnd) self.onEnd(); }, 80 + t * 1000 + 60);
      return t;
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.Morse = M;
})(typeof window !== 'undefined' ? window : this);
