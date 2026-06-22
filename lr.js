/* ── Augmented grammar helper ── */
function augmentGrammar(g) {
    const newStart = g.start + "'";
    const lines = [`${newStart} -> ${g.start}`];
    for (const [lhs, rhs] of g.productions) {
        lines.push(`${lhs} -> ${rhs.join(' ')}`);
    }
    const ag = new Grammar(lines.join('\n'));
    ag.start = newStart;
    return ag;
}

function arrEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function isEps(rhs)   { return rhs.length === 1 && rhs[0] === EPSILON; }

/* ── Frozen-set helpers (sets of tuples stored as JSON keys) ── */
function setKey(items) {
    return JSON.stringify([...items].sort());
}

/* ══════════════════════════════════════════════════════════════
   LR(0) Automaton
   ══════════════════════════════════════════════════════════════ */
class LR0Automaton {
    constructor(grammar) {
        this.g = augmentGrammar(grammar);
        this.states = [];
        this.gotoMap = {};
        this._build();
    }

    closure(items) {
        const set = new Map();
        for (const it of items) set.set(`${it[0]},${it[1]}`, it);

        let changed = true;
        while (changed) {
            changed = false;
            for (const [, [pidx, dot]] of [...set]) {
                const [, rhs] = this.g.productions[pidx];
                if (isEps(rhs) || dot >= rhs.length) continue;
                const B = rhs[dot];
                if (!this.g.nonterminals.includes(B)) continue;
                for (const [j, [lhs2, rhs2]] of this.g.numberedProductions()) {
                    if (lhs2 !== B) continue;
                    const ni = isEps(rhs2) ? [j, 1] : [j, 0];
                    const k = `${ni[0]},${ni[1]}`;
                    if (!set.has(k)) { set.set(k, ni); changed = true; }
                }
            }
        }
        return [...set.values()];
    }

    gotoSet(items, symbol) {
        const moved = [];
        for (const [pidx, dot] of items) {
            const [, rhs] = this.g.productions[pidx];
            if (isEps(rhs)) continue;
            if (dot < rhs.length && rhs[dot] === symbol) {
                moved.push([pidx, dot + 1]);
            }
        }
        return moved.length ? this.closure(moved) : [];
    }

    _build() {
        const I0 = this.closure([[0, 0]]);
        this.states = [I0];
        const index = new Map();
        index.set(setKey(I0), 0);
        const symbols = [...this.g.nonterminals, ...this.g.terminals];
        const worklist = [0];

        while (worklist.length) {
            const si = worklist.shift();
            const I = this.states[si];
            for (const X of symbols) {
                const J = this.gotoSet(I, X);
                if (!J.length) continue;
                const k = setKey(J);
                if (!index.has(k)) {
                    index.set(k, this.states.length);
                    this.states.push(J);
                    worklist.push(this.states.length - 1);
                }
                this.gotoMap[`${si},${X}`] = index.get(k);
            }
        }
    }
}

/* ══════════════════════════════════════════════════════════════
   LR(1) Automaton  (for CLR & LALR)
   ══════════════════════════════════════════════════════════════ */
class LR1Automaton {
    constructor(grammar) {
        this.g = augmentGrammar(grammar);
        this.states = [];
        this.gotoMap = {};
        this._build();
    }

    closure(items) {
        const set = new Map();
        for (const it of items) set.set(`${it[0]},${it[1]},${it[2]}`, it);

        let changed = true;
        while (changed) {
            changed = false;
            for (const [, [pidx, dot, la]] of [...set]) {
                const [, rhs] = this.g.productions[pidx];
                if (isEps(rhs) || dot >= rhs.length) continue;
                const B = rhs[dot];
                if (!this.g.nonterminals.includes(B)) continue;
                const beta = rhs.slice(dot + 1).concat([la]);
                const lookaheads = this.g.firstOfSequence(beta);
                for (const [j, [lhs2, rhs2]] of this.g.numberedProductions()) {
                    if (lhs2 !== B) continue;
                    for (const b of lookaheads) {
                        if (b === EPSILON) continue;
                        const d = isEps(rhs2) ? 1 : 0;
                        const k = `${j},${d},${b}`;
                        if (!set.has(k)) { set.set(k, [j, d, b]); changed = true; }
                    }
                }
            }
        }
        return [...set.values()];
    }

    gotoSet(items, symbol) {
        const moved = [];
        for (const [pidx, dot, la] of items) {
            const [, rhs] = this.g.productions[pidx];
            if (isEps(rhs)) continue;
            if (dot < rhs.length && rhs[dot] === symbol) {
                moved.push([pidx, dot + 1, la]);
            }
        }
        return moved.length ? this.closure(moved) : [];
    }

    _build() {
        const I0 = this.closure([[0, 0, END]]);
        this.states = [I0];
        const index = new Map();
        index.set(setKey(I0), 0);
        const symbols = [...this.g.nonterminals, ...this.g.terminals];
        const worklist = [0];

        while (worklist.length) {
            const si = worklist.shift();
            const I = this.states[si];
            for (const X of symbols) {
                const J = this.gotoSet(I, X);
                if (!J.length) continue;
                const k = setKey(J);
                if (!index.has(k)) {
                    index.set(k, this.states.length);
                    this.states.push(J);
                    worklist.push(this.states.length - 1);
                }
                this.gotoMap[`${si},${X}`] = index.get(k);
            }
        }
    }
}

/* ══════════════════════════════════════════════════════════════
   LR Parse Table
   ══════════════════════════════════════════════════════════════ */
class LRTable {
    constructor(grammarAug, nStates) {
        this.g = grammarAug;
        this.nStates = nStates;
        this.action = Array.from({length: nStates}, () => ({}));
        this.gotoTbl = Array.from({length: nStates}, () => ({}));
        this.conflicts = [];
        this.conflictKinds = new Set();
    }

    setAction(state, term, value) {
        const existing = this.action[state][term];
        if (existing && JSON.stringify(existing) !== JSON.stringify(value)) {
            this.conflicts.push([state, term, existing, value]);
            const types = new Set([existing[0], value[0]]);
            if (types.has('s') && types.has('r')) this.conflictKinds.add('shift/reduce');
            if (types.size === 1 && types.has('r')) this.conflictKinds.add('reduce/reduce');
            if (existing[0] === 's' || value[0] === 's') {
                this.action[state][term] = existing[0] === 's' ? existing : value;
            } else {
                this.action[state][term] = existing[1] < value[1] ? existing : value;
            }
        } else {
            this.action[state][term] = value;
        }
    }

    parse(tokens) {
        const toks = [...tokens, END];
        const stack = [0];
        let pos = 0;
        const trace = [];
        while (true) {
            const state = stack[stack.length - 1];
            const cur = toks[pos];
            const act = this.action[state] ? this.action[state][cur] : undefined;
            trace.push([stack.slice(), toks.slice(pos), act]);
            if (!act) return [false, trace];
            if (act[0] === 'acc') return [true, trace];
            if (act[0] === 's') {
                stack.push(cur);
                stack.push(act[1]);
                pos++;
            } else if (act[0] === 'r') {
                const [lhs, rhs] = this.g.productions[act[1]];
                if (!isEps(rhs)) { for (let i = 0; i < 2 * rhs.length; i++) stack.pop(); }
                const top = stack[stack.length - 1];
                stack.push(lhs);
                stack.push(this.gotoTbl[top][lhs]);
            }
        }
    }
}

/* ══════════════════════════════════════════════════════════════
   Table Builders
   ══════════════════════════════════════════════════════════════ */

function buildLR0Table(grammar) {
    const auto = new LR0Automaton(grammar);
    const g = auto.g;
    const table = new LRTable(g, auto.states.length);
    const allTerms = [...g.terminals, END];

    for (let i = 0; i < auto.states.length; i++) {
        for (const [pidx, dot] of auto.states[i]) {
            const [lhs, rhs] = g.productions[pidx];
            const complete = isEps(rhs) || dot === rhs.length;
            if (!complete) {
                const X = rhs[dot];
                const tgt = auto.gotoMap[`${i},${X}`];
                if (tgt !== undefined) {
                    if (g.terminals.includes(X)) table.setAction(i, X, ['s', tgt]);
                    else table.gotoTbl[i][X] = tgt;
                }
            } else {
                if (pidx === 0) {
                    table.setAction(i, END, ['acc', 0]);
                } else {
                    for (const t of allTerms) table.setAction(i, t, ['r', pidx]);
                }
            }
        }
    }
    return { auto, table };
}

function buildSLRTable(grammar) {
    const auto = new LR0Automaton(grammar);
    const g = auto.g;
    const follow = g.followSets();
    const table = new LRTable(g, auto.states.length);

    for (let i = 0; i < auto.states.length; i++) {
        for (const [pidx, dot] of auto.states[i]) {
            const [lhs, rhs] = g.productions[pidx];
            const complete = isEps(rhs) || dot === rhs.length;
            if (!complete) {
                const X = rhs[dot];
                const tgt = auto.gotoMap[`${i},${X}`];
                if (tgt !== undefined) {
                    if (g.terminals.includes(X)) table.setAction(i, X, ['s', tgt]);
                    else table.gotoTbl[i][X] = tgt;
                }
            } else {
                if (pidx === 0) {
                    table.setAction(i, END, ['acc', 0]);
                } else {
                    for (const t of (follow[lhs] || [])) table.setAction(i, t, ['r', pidx]);
                }
            }
        }
    }
    return { auto, table };
}

function buildCLRTable(grammar) {
    const auto = new LR1Automaton(grammar);
    const g = auto.g;
    const table = new LRTable(g, auto.states.length);

    for (let i = 0; i < auto.states.length; i++) {
        for (const [pidx, dot, la] of auto.states[i]) {
            const [lhs, rhs] = g.productions[pidx];
            const complete = isEps(rhs) || dot === rhs.length;
            if (!complete) {
                const X = rhs[dot];
                const tgt = auto.gotoMap[`${i},${X}`];
                if (tgt !== undefined) {
                    if (g.terminals.includes(X)) table.setAction(i, X, ['s', tgt]);
                    else table.gotoTbl[i][X] = tgt;
                }
            } else {
                if (pidx === 0 && la === END) {
                    table.setAction(i, END, ['acc', 0]);
                } else if (pidx !== 0) {
                    table.setAction(i, la, ['r', pidx]);
                }
            }
        }
    }
    return { auto, table };
}

function buildLALRTable(grammar) {
    const auto = new LR1Automaton(grammar);
    const g = auto.g;

    const coreKey = (state) => {
        return setKey(state.map(([p, d]) => [p, d]));
    };

    const coreToNew = new Map();
    const oldToNew = {};
    const merged = [];

    for (let i = 0; i < auto.states.length; i++) {
        const ck = coreKey(auto.states[i]);
        if (!coreToNew.has(ck)) {
            coreToNew.set(ck, merged.length);
            merged.push([...auto.states[i]]);
        } else {
            const mi = coreToNew.get(ck);
            const existing = new Set(merged[mi].map(it => `${it[0]},${it[1]},${it[2]}`));
            for (const it of auto.states[i]) {
                const k = `${it[0]},${it[1]},${it[2]}`;
                if (!existing.has(k)) { merged[mi].push(it); existing.add(k); }
            }
        }
        oldToNew[i] = coreToNew.get(ck);
    }

    const newGoto = {};
    for (const [key, j] of Object.entries(auto.gotoMap)) {
        const [iStr, X] = key.split(',');
        const ni = oldToNew[parseInt(iStr)];
        const nj = oldToNew[j];
        newGoto[`${ni},${X}`] = nj;
    }

    const table = new LRTable(g, merged.length);
    for (let i = 0; i < merged.length; i++) {
        for (const [pidx, dot, la] of merged[i]) {
            const [lhs, rhs] = g.productions[pidx];
            const complete = isEps(rhs) || dot === rhs.length;
            if (!complete) {
                const X = rhs[dot];
                const tgt = newGoto[`${i},${X}`];
                if (tgt !== undefined) {
                    if (g.terminals.includes(X)) table.setAction(i, X, ['s', tgt]);
                    else table.gotoTbl[i][X] = tgt;
                }
            } else {
                if (pidx === 0 && la === END) {
                    table.setAction(i, END, ['acc', 0]);
                } else if (pidx !== 0) {
                    table.setAction(i, la, ['r', pidx]);
                }
            }
        }
    }
    auto.mergedStates = merged;
    auto.mergedGoto = newGoto;
    return { auto, table };
}
