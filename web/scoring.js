// Serenity Society Management — scoring engine shared by the committee scorer and the residents' live scoreboard.
// Each game category gets a scoring set-up (score_cfg): a template based on the national-body standard,
// numbers (points, overs, boards…), optional rules the committee can switch on/off, and editable formulas.
const SCORE = (() => {
  // ------------------------------------------------------------------
  // Safe formula language (no JavaScript eval): numbers, variables, + - * / %, comparisons,
  // && || !, a ? b : c, and functions min max round floor ceil abs if(c,a,b)
  // ------------------------------------------------------------------
  function tokenize(src) {
    const out = [], re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|&&|\|\||[-+*/%()?:<>!,]))/y;
    let m, pos = 0; src = String(src || "");
    while (pos < src.length) {
      re.lastIndex = pos; m = re.exec(src);
      if (!m) { if (/^\s*$/.test(src.slice(pos))) break; throw new Error("Cannot read formula near: " + src.slice(pos, pos + 12)); }
      pos = re.lastIndex;
      if (m[1] !== undefined) out.push({ t: "n", v: +m[1] }); else if (m[2] !== undefined) out.push({ t: "id", v: m[2] }); else if (m[3] !== undefined) out.push({ t: "op", v: m[3] });
    }
    return out;
  }
  const FN = { min: Math.min, max: Math.max, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, floor: Math.floor, ceil: Math.ceil, abs: Math.abs, if: (c, a, b) => (c ? a : b) };
  function compile(src) {
    const tk = tokenize(src); let i = 0;
    const peek = () => tk[i], eat = (v) => { const x = tk[i]; if (!x || (v && x.v !== v)) throw new Error(`Expected ${v || "value"} in formula`); i++; return x; };
    const BP = { "?": 1, "||": 2, "&&": 3, "==": 4, "!=": 4, "<": 5, ">": 5, "<=": 5, ">=": 5, "+": 6, "-": 6, "*": 7, "/": 7, "%": 7 };
    function prefix() {
      const x = eat();
      if (x.t === "n") return () => x.v;
      if (x.t === "id") {
        if (peek() && peek().v === "(") { eat("("); const args = []; if (peek() && peek().v !== ")") { do { args.push(expr(0)); } while (peek() && peek().v === "," && eat(",")); } eat(")");
          const f = Object.prototype.hasOwnProperty.call(FN, x.v) ? FN[x.v] : null; if (!f) throw new Error("Unknown function " + x.v); return (V) => f(...args.map((a) => a(V))); }
        return (V) => { if (!Object.prototype.hasOwnProperty.call(V, x.v)) throw new Error("Unknown name " + x.v); return Number(V[x.v]) || 0; };
      }
      if (x.v === "(") { const e = expr(0); eat(")"); return e; }
      if (x.v === "-") { const e = expr(8); return (V) => -e(V); }
      if (x.v === "!") { const e = expr(8); return (V) => (e(V) ? 0 : 1); }
      throw new Error("Unexpected " + x.v);
    }
    function expr(rbp) {
      let left = prefix();
      while (peek() && peek().t === "op" && BP[peek().v] > rbp) {
        const op = eat().v, l = left;
        if (op === "?") { const a = expr(0); eat(":"); const b = expr(0); left = (V) => (l(V) ? a(V) : b(V)); continue; }
        const r = expr(BP[op]);
        left = { "+": (V) => l(V) + r(V), "-": (V) => l(V) - r(V), "*": (V) => l(V) * r(V), "/": (V) => { const d = r(V); return d ? l(V) / d : 0; }, "%": (V) => l(V) % r(V),
          "<": (V) => +(l(V) < r(V)), ">": (V) => +(l(V) > r(V)), "<=": (V) => +(l(V) <= r(V)), ">=": (V) => +(l(V) >= r(V)), "==": (V) => +(l(V) === r(V)), "!=": (V) => +(l(V) !== r(V)),
          "&&": (V) => +(!!l(V) && !!r(V)), "||": (V) => +(!!l(V) || !!r(V)) }[op];
      }
      return left;
    }
    const f = expr(0); if (i < tk.length) throw new Error("Extra text in formula near " + tk[i].v); return f;
  }
  const cache = new Map();
  function calc(src, vars) { let f = cache.get(src); if (!f) { f = compile(src); cache.set(src, f); } return f(vars); }

  // ------------------------------------------------------------------
  // Templates (std = what the national body uses; the committee may change)
  // ------------------------------------------------------------------
  const TPL = {
    rally: { label: "Rally-point sets (badminton, table tennis)",
      params: [["points", "Points to win a game", 21], ["win_by", "Must win by", 2], ["cap", "Maximum points (0 = no cap)", 30], ["games", "Best of … games", 3],
        ["games_ko", "Best of … games in semi-final / final", 3], ["serve_every", "Serve changes every … points (0 = rally winner serves)", 0]],
      options: [["ko_longer", "Longer match (best of games_ko) in semi-finals & final", false], ["deuce_alt", "At deuce, serve changes every point (ITTF)", false]],
      formulas: [["game_won", "A side wins the game when", "(s >= points && s - o >= win_by) || (cap > 0 && s >= cap)", "s = this side's points, o = other side, points, win_by, cap"]] },
    cricket: { label: "Limited-overs cricket (box cricket)",
      params: [["overs", "Overs per side", 6], ["players", "Players per side", 8], ["bowler_overs", "Max overs per bowler", 1], ["wide_runs", "Runs for a wide", 1], ["noball_runs", "Runs for a no-ball", 1], ["so_wickets", "Wickets in a super over", 2]],
      options: [["reball_wide", "Wide is bowled again", true], ["reball_noball", "No-ball is bowled again", true], ["free_hit", "Free hit after a no-ball", false],
        ["last_man", "Last man stands (all wickets can fall)", false], ["super_over", "Super over if scores are level", true], ["one_bounce", "One-bounce catch is out", false], ["net_out", "Ball over the net / roof is out", true]],
      formulas: [["total", "Team total", "bat + extras + penalty", "bat = runs off the bat, extras = wides + no-balls + byes, penalty"]] },
    tag: { label: "Chase & tag turns (kho-kho, langdi)",
      params: [["turns", "Chasing turns per team", 2], ["turn_min", "Minutes per turn", 7], ["pts_per_out", "Points per defender out", 1], ["bonus", "Bonus points when all defenders are out", 2]],
      options: [["bonus_on", "Give bonus for all-out before time", false], ["extra_turn", "Extra turn each if points are level", true]],
      formulas: [["turn_points", "Points in a turn", "outs * pts_per_out + (all_out && bonus_on ? bonus : 0)", "outs, all_out (1/0), pts_per_out, bonus, bonus_on"]] },
    carrom: { label: "Boards (carrom – ICF)",
      params: [["target", "Game ends at points", 25], ["boards", "Or after boards", 8], ["coin_pts", "Points per opponent coin left", 1], ["queen_pts", "Points for the queen", 3], ["queen_limit", "Queen counts only while score is below", 22]],
      options: [["queen_limit_on", "Queen counts only below the limit (ICF)", true], ["tie_board", "Extra board if level after the last board", true], ["dues", "Allow penalty points (dues)", true]],
      formulas: [["board_points", "Points to the board winner", "opp_coins * coin_pts + (queen_won && (!queen_limit_on || my_score < queen_limit) ? queen_pts : 0)", "opp_coins, queen_won (1/0), my_score, coin_pts, queen_pts, queen_limit, queen_limit_on"]] },
    result: { label: "Result only (chess and others)",
      params: [["win_pts", "Points for a win", 1], ["draw_pts", "Points for a draw", 0.5]],
      options: [["allow_draw", "Draw allowed", true]], formulas: [] },
    judges: { label: "Judges' marks (cultural)",
      params: [["judges", "Number of judges", 3]], text: [["criteria", "Criteria and maximum marks (one per line, e.g. Performance:40)", "Performance:40\nCreativity:20\nExpression & costume:20\nAudience impact:20"]],
      options: [["drop_extremes", "Drop the highest and lowest judge (5+ judges)", false], ["public_marks", "Show judges' marks to residents live", false]],
      formulas: [["total", "Final marks", "avg", "sum = all judges together, avg = average of judges, n = judges counted, best = highest judge, worst = lowest judge"]] },
    simple: { label: "Simple points / goals", params: [], options: [["allow_draw", "Draw allowed", true]], formulas: [] },
  };
  const PRESETS = {
    badminton: { tpl: "rally", name: "Badminton – BWF laws", p: { points: 21, win_by: 2, cap: 30, games: 3, games_ko: 3, serve_every: 0 }, o: { ko_longer: false, deuce_alt: false } },
    badminton_short: { tpl: "rally", name: "Badminton – society short (1 game to 15)", p: { points: 15, win_by: 2, cap: 21, games: 1, games_ko: 3, serve_every: 0 }, o: { ko_longer: true } },
    tabletennis: { tpl: "rally", name: "Table tennis – ITTF laws", p: { points: 11, win_by: 2, cap: 0, games: 3, games_ko: 5, serve_every: 2 }, o: { ko_longer: true, deuce_alt: true } },
    boxcricket: { tpl: "cricket", name: "Box cricket – society rules", p: { overs: 6, players: 8, bowler_overs: 1, wide_runs: 1, noball_runs: 1, so_wickets: 2 }, o: { reball_wide: true, reball_noball: true, free_hit: false, last_man: false, super_over: true, one_bounce: false, net_out: true } },
    khokho: { tpl: "tag", name: "Kho-kho – KKFI (society turns)", p: { turns: 2, turn_min: 7, pts_per_out: 1, bonus: 2 }, o: { bonus_on: false, extra_turn: true } },
    langdi: { tpl: "tag", name: "Langdi – Langdi Federation (society turns)", p: { turns: 1, turn_min: 7, pts_per_out: 1, bonus: 2 }, o: { bonus_on: false, extra_turn: true } },
    carrom: { tpl: "carrom", name: "Carrom – ICF / AICF", p: { target: 25, boards: 8, coin_pts: 1, queen_pts: 3, queen_limit: 22 }, o: { queen_limit_on: true, tie_board: true, dues: true } },
    chess: { tpl: "result", name: "Chess – FIDE result (1 / ½ / 0)", p: { win_pts: 1, draw_pts: 0.5 }, o: { allow_draw: true } },
    culture: { tpl: "judges", name: "Cultural – judges' marks", p: { judges: 3 }, t: {}, o: { drop_extremes: false } },
    simple: { tpl: "simple", name: "Simple points / goals", p: {}, o: { allow_draw: true } },
  };
  function presetFor(item) {
    const g = (item.game || "").toLowerCase();
    if (item.kind === "culture") return "culture";
    if (/badminton/.test(g)) return "badminton"; if (/table ?tennis|ping/.test(g)) return "tabletennis"; if (/cricket/.test(g)) return "boxcricket";
    if (/kho/.test(g)) return "khokho"; if (/langdi/.test(g)) return "langdi"; if (/carrom/.test(g)) return "carrom"; if (/chess/.test(g)) return "chess";
    return "simple";
  }
  // full set-up of a category: preset defaults + what the committee changed
  function cfgOf(item) {
    const c = item.score_cfg || {}, pk = c.preset && PRESETS[c.preset] ? c.preset : presetFor(item), P = PRESETS[pk], T = TPL[P.tpl];
    const p = {}, o = {}, f = {}, t = {};
    T.params.forEach(([k, , d]) => (p[k] = c.p?.[k] ?? P.p?.[k] ?? d));
    T.options.forEach(([k, , d]) => (o[k] = c.o?.[k] ?? P.o?.[k] ?? d));
    T.formulas.forEach(([k, , d]) => (f[k] = c.f?.[k] || d));
    (T.text || []).forEach(([k, , d]) => (t[k] = c.t?.[k] ?? P.t?.[k] ?? d));
    return { preset: pk, tpl: P.tpl, name: P.name, p, o, f, t };
  }
  const isKO = (fx) => /final|semi/i.test(fx?.label || "");
  const V = (cfg, extra) => ({ ...cfg.p, ...Object.fromEntries(Object.entries(cfg.o).map(([k, v]) => [k, v ? 1 : 0])), ...extra });

  // ------------------------------------------------------------------
  // Engines: init(cfg, fx) → state; act(state, action, cfg, fx) → state; sum(state, cfg, fx) → summary
  // summary: { a, b (big numbers), line (detail), done, winner ('A'|'B'|'D'|null), note, extra }
  // ------------------------------------------------------------------
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const E = {};
  // ---------- rally ----------
  E.rally = {
    init: () => ({ g: [], c: [0, 0], first: "A" }),
    best: (cfg, fx) => (cfg.o.ko_longer && isKO(fx) ? cfg.p.games_ko : cfg.p.games),
    won: (cfg, s, o) => !!calc(cfg.f.game_won, V(cfg, { s, o })),
    act(st, a, cfg, fx) {
      st = clone(st); const sum = E.rally.sum(st, cfg, fx); if (sum.done && a.t !== "first") return st;
      if (a.t === "first") { st.first = a.side; return st; }
      if (a.t === "pt") { st.c[a.side === "A" ? 0 : 1]++; st.last = a.side;
        const [x, y] = st.c; if (E.rally.won(cfg, x, y) || E.rally.won(cfg, y, x)) { st.g.push(st.c); st.c = [0, 0]; } }
      return st;
    },
    server(st, cfg) {
      const [x, y] = st.c, tot = x + y, every = cfg.p.serve_every, gi = st.g.length, base = (gi % 2 === 0) === (st.first === "A") ? "A" : "B";
      if (!every) return st.last && tot ? st.last : base;
      const deuce = cfg.o.deuce_alt && x >= cfg.p.points - 1 && y >= cfg.p.points - 1;
      const k = deuce ? (2 * (cfg.p.points - 1)) / every + (tot - 2 * (cfg.p.points - 1)) : Math.floor(tot / every);
      return k % 2 === 0 ? base : base === "A" ? "B" : "A";
    },
    sum(st, cfg, fx) {
      const best = E.rally.best(cfg, fx), need = Math.floor(best / 2) + 1;
      const wa = st.g.filter(([x, y]) => x > y).length, wb = st.g.filter(([x, y]) => y > x).length, done = wa >= need || wb >= need;
      const line = st.g.map(([x, y]) => `${x}-${y}`).concat(done || (!st.c[0] && !st.c[1]) ? [] : [`${st.c[0]}-${st.c[1]}*`]).join(", ");
      return { a: done ? wa : st.c[0], b: done ? wb : st.c[1], games: [wa, wb], line, done, winner: done ? (wa > wb ? "A" : "B") : null, serving: done ? null : E.rally.server(st, cfg), note: `Best of ${best} · games ${wa}–${wb}` };
    },
  };
  // ---------- cricket ----------
  E.cricket = {
    init: () => ({ bat1: "A", inn: [[], []], so: null }),
    inn(st) { return st.so ? (st.so[0].length && E.cricket.innDone(st, st.so[0], true) ? 3 : 2) : E.cricket.innDone(st, st.inn[0]) ? 1 : 0; },
    stats(cfg, balls) {
      let bat = 0, ext = 0, pen = 0, w = 0, legal = 0;
      balls.forEach((b) => { if (b.t === "r") { bat += b.r; legal++; } else if (b.t === "w") { w++; legal++; bat += b.r || 0; } else if (b.t === "b") { ext += b.r; legal++; }
        else if (b.t === "wd") { ext += cfg.p.wide_runs + (b.r || 0); if (!cfg.o.reball_wide) legal++; } else if (b.t === "nb") { ext += cfg.p.noball_runs; bat += b.r || 0; if (!cfg.o.reball_noball) legal++; }
        else if (b.t === "p") pen += b.r; });
      const total = Math.round(calc(cfg.f.total, V(cfg, { bat, extras: ext, penalty: pen })));
      return { total, w, legal, overs: `${Math.floor(legal / 6)}.${legal % 6}` };
    },
    maxW: (cfg, so) => (so ? cfg.p.so_wickets : cfg.o.last_man ? cfg.p.players : cfg.p.players - 1),
    innDone(st, balls, so, target) {
      const cfg = st._cfg, s = E.cricket.stats(cfg, balls), maxBalls = (so ? 1 : cfg.p.overs) * 6;
      return s.legal >= maxBalls || s.w >= E.cricket.maxW(cfg, so) || (target != null && s.total > target);
    },
    act(st, a, cfg, fx) {
      st = clone(st); st._cfg = cfg; const S = E.cricket.sum(st, cfg, fx); if (S.done && a.t !== "bat1") { delete st._cfg; return st; }
      if (a.t === "bat1") { if (!st.inn[0].length) st.bat1 = a.side; delete st._cfg; return st; }
      const cur = st.so ? (S.innNo === 2 ? st.so[0] : st.so[1]) : S.innNo === 0 ? st.inn[0] : st.inn[1];
      cur.push({ t: a.t, r: a.r || 0, fh: a.t === "nb" && cfg.o.free_hit ? 1 : 0 });
      st = E.cricket.checkSO(st, cfg); delete st._cfg; return st;
    },
    checkSO(st, cfg) {
      const s1 = E.cricket.stats(cfg, st.inn[0]), s2 = E.cricket.stats(cfg, st.inn[1]);
      if (!st.so && E.cricket.innDone(st, st.inn[0]) && E.cricket.innDone(st, st.inn[1], false, s1.total) && s1.total === s2.total && cfg.o.super_over) st.so = [[], []];
      return st;
    },
    sum(st, cfg) {
      st = { ...st, _cfg: cfg }; const b1 = st.bat1, b2 = b1 === "A" ? "B" : "A";
      const s1 = E.cricket.stats(cfg, st.inn[0]), s2 = E.cricket.stats(cfg, st.inn[1]);
      const d1 = E.cricket.innDone(st, st.inn[0]), d2 = d1 && E.cricket.innDone(st, st.inn[1], false, s1.total);
      let innNo = d1 ? 1 : 0, done = false, winner = null, note = "", so = null;
      if (d2) {
        if (s2.total > s1.total) { winner = b2; note = `won by ${E.cricket.maxW(cfg) - s2.w} wickets`; }
        else if (s1.total > s2.total) { winner = b1; note = `won by ${s1.total - s2.total} runs`; }
        if (winner) done = true;
        else if (st.so) {   // super over: team batting second bats first
          const o1 = E.cricket.stats(cfg, st.so[0]), o2 = E.cricket.stats(cfg, st.so[1]), sd1 = E.cricket.innDone(st, st.so[0], true), sd2 = sd1 && E.cricket.innDone(st, st.so[1], true, o1.total);
          so = { first: b2, s1: o1, s2: o2 }; innNo = sd1 ? 3 : 2;
          if (sd2) { done = true; winner = o1.total > o2.total ? b2 : o2.total > o1.total ? b1 : "D"; note = winner === "D" ? "tied after super over" : "won the super over"; }
        } else { done = true; winner = "D"; note = "match tied"; }
      }
      const tA = b1 === "A" ? s1 : s2, tB = b1 === "A" ? s2 : s1;
      const fmt = (s) => `${s.total}/${s.w} (${s.overs})`;
      const target = innNo === 1 ? `Target ${s1.total + 1}` : "";
      return { a: tA.total, b: tB.total, aw: tA.w, bw: tB.w, line: `${fmt(tA)} · ${fmt(tB)}${so ? ` · Super over ${so.s1.total}/${so.s1.w} – ${so.s2.total}/${so.s2.w}` : ""}`,
        done, winner, note: done ? note : innNo >= 2 ? "Super over" : target, innNo, batting: innNo === 0 ? b1 : innNo === 1 ? b2 : innNo === 2 ? b2 : b1,
        freeHit: (() => { const cur = innNo === 0 ? st.inn[0] : innNo === 1 ? st.inn[1] : innNo === 2 ? st.so[0] : st.so?.[1] || []; return cfg.o.free_hit && cur.length && cur[cur.length - 1].t === "nb"; })(),
        overs: [tA.overs, tB.overs] };
    },
  };
  // ---------- tag games ----------
  E.tag = {
    init: (cfg) => ({ first: "A", turns: [] }),
    order(st, cfg, extra) { const n = cfg.p.turns * 2 + (extra || 0) * 2, out = []; for (let i = 0; i < n; i++) out.push(i % 2 === 0 ? st.first : st.first === "A" ? "B" : "A"); return out; },
    pts: (cfg, t) => calc(cfg.f.turn_points, V(cfg, { outs: t.outs || 0, all_out: t.all_out ? 1 : 0 })),
    act(st, a, cfg, fx) {
      st = clone(st); const S = E.tag.sum(st, cfg); if (S.done && a.t !== "first") return st;
      if (a.t === "first") { if (!st.turns.length) st.first = a.side; return st; }
      if (!st.turns.length || st.turns[st.turns.length - 1].closed) st.turns.push({ chase: S.chasing, outs: 0, all_out: false, closed: false });
      const t = st.turns[st.turns.length - 1];
      if (a.t === "out") t.outs = Math.max(0, t.outs + a.d);
      if (a.t === "allout") t.all_out = !t.all_out;
      if (a.t === "end") t.closed = true;
      return st;
    },
    sum(st, cfg) {
      const tot = { A: 0, B: 0 }; st.turns.forEach((t) => (tot[t.chase] += E.tag.pts(cfg, t)));
      const closed = st.turns.filter((t) => t.closed).length, base = cfg.p.turns * 2;
      let extra = 0; if (closed >= base && tot.A === tot.B && cfg.o.extra_turn) extra = Math.ceil((closed - base + 1) / 2);
      const ord = E.tag.order(st, cfg, extra), all = closed >= ord.length;
      const done = all && (tot.A !== tot.B || !cfg.o.extra_turn || extra > 3);
      return { a: tot.A, b: tot.B, done, winner: done ? (tot.A > tot.B ? "A" : tot.B > tot.A ? "B" : "D") : null, chasing: ord[Math.min(closed, ord.length - 1)],
        turnNo: closed + 1, turns: ord.length, line: st.turns.map((t, i) => `T${i + 1} ${t.chase}:${E.tag.pts(cfg, t)}`).join(" · "), note: `Turn ${Math.min(closed + 1, ord.length)} of ${ord.length}${extra ? " (extra)" : ""}` };
    },
  };
  // ---------- carrom ----------
  E.carrom = {
    init: () => ({ boards: [], pen: { A: 0, B: 0 } }),
    act(st, a, cfg) {
      st = clone(st); const S = E.carrom.sum(st, cfg); if (S.done && a.t !== "undoPen") return st;
      if (a.t === "board") st.boards.push({ w: a.side, coins: a.coins, q: !!a.queen });
      if (a.t === "pen" && cfg.o.dues) st.pen[a.side] += a.d;
      return st;
    },
    sum(st, cfg) {
      const sc = { A: 0, B: 0 }, rows = [];
      st.boards.forEach((b) => { const pts = Math.max(0, Math.round(calc(cfg.f.board_points, V(cfg, { opp_coins: b.coins, queen_won: b.q ? 1 : 0, my_score: sc[b.w] })))); sc[b.w] += pts; rows.push(`${b.w}+${pts}`); });
      const A = sc.A - st.pen.A, B = sc.B - st.pen.B, n = st.boards.length;
      let done = A >= cfg.p.target || B >= cfg.p.target || n >= cfg.p.boards;
      if (done && A === B && cfg.o.tie_board && n < cfg.p.boards + 3) done = false;
      return { a: A, b: B, done, winner: done ? (A > B ? "A" : B > A ? "B" : "D") : null, line: rows.join(" · ") + (st.pen.A || st.pen.B ? ` · dues ${st.pen.A}/${st.pen.B}` : ""), note: `Board ${Math.min(n + 1, cfg.p.boards)} of ${cfg.p.boards} · game to ${cfg.p.target}` };
    },
  };
  // ---------- result only ----------
  E.result = {
    init: () => ({ r: null }),
    act: (st, a, cfg) => ({ r: a.t === "res" && (a.side !== "D" || cfg.o.allow_draw) ? a.side : st.r }),
    sum: (st, cfg) => ({ a: st.r === "A" ? cfg.p.win_pts : st.r === "D" ? cfg.p.draw_pts : st.r ? 0 : "–", b: st.r === "B" ? cfg.p.win_pts : st.r === "D" ? cfg.p.draw_pts : st.r ? 0 : "–", done: !!st.r, winner: st.r, line: st.r === "D" ? "½–½" : st.r === "A" ? "1–0" : st.r === "B" ? "0–1" : "" }),
  };
  // ---------- simple ----------
  E.simple = {
    init: () => ({ a: 0, b: 0, end: false }),
    act(st, a, cfg) { st = clone(st); if (a.t === "pt") st[a.side === "A" ? "a" : "b"] = Math.max(0, st[a.side === "A" ? "a" : "b"] + a.d); if (a.t === "end") st.end = !st.end; return st; },
    sum: (st, cfg) => { const done = st.end && (st.a !== st.b || cfg.o.allow_draw); return { a: st.a, b: st.b, done, winner: done ? (st.a > st.b ? "A" : st.b > st.a ? "B" : "D") : null, line: `${st.a}–${st.b}` }; },
  };
  // ---------- judges (one performance per fixture) ----------
  const criteria = (cfg) => String(cfg.t.criteria || "").split(/\n/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(.*?)[\s:–-]+(\d+(?:\.\d+)?)$/.exec(x); return m ? { name: m[1].trim(), max: +m[2] } : { name: x, max: 10 }; });
  E.judges = {
    init: (cfg) => ({ j: Array.from({ length: cfg.p.judges }, () => ({})) }),
    act(st, a, cfg) { st = clone(st); while (st.j.length < cfg.p.judges) st.j.push({}); if (a.t === "mark") { const c = criteria(cfg)[a.c]; st.j[a.j][c.name] = Math.max(0, Math.min(c.max, Number(a.v) || 0)); } if (a.t === "end") st.end = !st.end; return st; },
    sum(st, cfg) {
      const cs = criteria(cfg), per = st.j.slice(0, cfg.p.judges).map((j) => cs.reduce((x, c) => x + (Number(j[c.name]) || 0), 0));
      const full = st.j.slice(0, cfg.p.judges).every((j) => cs.every((c) => j[c.name] != null && j[c.name] !== ""));
      let use = [...per]; if (cfg.o.drop_extremes && use.length >= 5) { use.sort((a, b) => a - b); use = use.slice(1, -1); }
      const sum = use.reduce((a, b) => a + b, 0), n = use.length || 1;
      const total = Math.round(calc(cfg.f.total, V(cfg, { sum, avg: sum / n, n, best: Math.max(0, ...use), worst: use.length ? Math.min(...use) : 0 })) * 100) / 100;
      return { a: total, b: null, done: !!st.end && full, winner: null, total, line: per.map((x, i) => `J${i + 1}: ${x}`).join(" · "), max: cs.reduce((x, c) => x + c.max, 0), criteria: cs };
    },
  };
  function init(cfg, fx) { return E[cfg.tpl].init(cfg, fx); }
  function act(st, a, cfg, fx) { return E[cfg.tpl].act(st || init(cfg, fx), a, cfg, fx); }
  function sum(st, cfg, fx) { try { return E[cfg.tpl].sum(st && Object.keys(st).length ? st : init(cfg, fx), cfg, fx); } catch (e) { return { a: "?", b: "?", line: "Formula error: " + e.message, done: false, winner: null, err: e.message }; } }
  // a one-line text kept in ev_fixtures.score for lists, printouts and old screens
  function scoreText(st, cfg, fx) { const s = sum(st, cfg, fx); if (cfg.tpl === "judges") return `${s.total} / ${s.max}`; return s.line || `${s.a}–${s.b}`; }
  // "A+7 · B+3" / "T1 A:2" → use short team / player names
  const shortN = (n) => String(n || "").split(/\s+/).slice(0, 2).join(" ").slice(0, 14);
  function nameLine(line, a, b) { return String(line || "").replace(/\b([AB])(?=[+:])/g, (m) => shortN(m === "A" ? a : b) + " "); }
  return { nameLine, TPL, PRESETS, presetFor, cfgOf, init, act, sum, scoreText, calc, compile, criteria };
})();
