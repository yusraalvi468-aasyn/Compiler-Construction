let currentGrammar = null;
let builtResults = null;
window.currentGrammar = null;

const PRESETS = {
    expr: {
        grammar: "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id",
        tokens: "id + id * id"
    },
    simple: {
        grammar: "S -> A B\nA -> a A | a\nB -> b B | b",
        tokens: "a a b"
    },
    assign: {
        grammar: "S -> id = E\nE -> E + T | T\nT -> id | num",
        tokens: "id = id + num"
    },
    epsilon: {
        grammar: "S -> A B c\nA -> a | eps\nB -> b | eps",
        tokens: "a b c"
    }
};

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('buildBtn').addEventListener('click', build);
    document.getElementById('parseBtn').addEventListener('click', parse);
    document.getElementById('clearBtn').addEventListener('click', clearAll);

    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
    });

    document.querySelector('.tab-bar').addEventListener('click', handleTabClick);

    document.querySelectorAll('.output-block').forEach(b => {
        b.dataset.empty = b.innerHTML;
    });
});

function loadPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    document.getElementById('grammar').value = p.grammar;
    document.getElementById('tokens').value = p.tokens;
    toast('Preset loaded — click Build All Parsers', 'success');
}

function clearAll() {
    document.getElementById('grammar').value = '';
    document.getElementById('tokens').value = '';
    currentGrammar = null;
    builtResults = null;
    window.currentGrammar = null;
    document.querySelectorAll('.output-block').forEach(el => {
        el.innerHTML = el.dataset.empty || '';
    });
    switchTab('overview');
    toast('Cleared', 'success');
}

function switchTab(id) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === id));
    document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id === id));
}

function handleTabClick(e) {
    const btn = e.target.closest('.tab');
    if (btn) switchTab(btn.dataset.tab);
}

/* ── Build ── */
function build() {
    const grammarText = document.getElementById('grammar').value.trim();
    if (!grammarText) { toast('Enter a grammar first', 'error'); return; }

    try {
        currentGrammar = new Grammar(grammarText);
        window.currentGrammar = currentGrammar;

        builtResults = {
            lr0:  buildLR0Table(currentGrammar),
            slr:  buildSLRTable(currentGrammar),
            clr:  buildCLRTable(currentGrammar),
            lalr: buildLALRTable(currentGrammar),
        };

        renderGrammar(currentGrammar);
        renderFirstFollow(currentGrammar);
        renderLL1(currentGrammar, null);
        renderLR(builtResults.lr0,  'lr0Output',  'LR(0)',   false);
        renderLR(builtResults.slr,  'slrOutput',  'SLR(1)',  false);
        renderLR(builtResults.clr,  'clrOutput',  'CLR(1)',  true);
        renderLR(builtResults.lalr, 'lalrOutput', 'LALR(1)', true);
        renderComparison(currentGrammar);

        switchTab('grammar-tab');
        toast('All parsers built successfully', 'success');
    } catch (e) {
        toast(e.message, 'error');
    }
}

/* ── Parse ── */
function parse() {
    if (!currentGrammar || !builtResults) { toast('Build the grammar first', 'error'); return; }
    const raw = document.getElementById('tokens').value.trim();
    if (!raw) { toast('Enter an input string', 'error'); return; }

    const tokens = raw.split(/\s+/);

    renderLL1(currentGrammar, tokens);
    renderLR(builtResults.lr0,  'lr0Output',  'LR(0)',   false, tokens);
    renderLR(builtResults.slr,  'slrOutput',  'SLR(1)',  false, tokens);
    renderLR(builtResults.clr,  'clrOutput',  'CLR(1)',  true,  tokens);
    renderLR(builtResults.lalr, 'lalrOutput', 'LALR(1)', true,  tokens);
    renderComparison(currentGrammar);

    switchTab('ll1');
    toast('Parse complete', 'success');
}

/* ══════════════════════════════════════════════════════════════
   Renderers
   ══════════════════════════════════════════════════════════════ */

function renderGrammar(g) {
    let h = '<span class="hl">Productions</span>\n\n';
    for (const [idx, [lhs, rhs]] of g.numberedProductions()) {
        h += `<span class="dim">(${idx})</span>  ${esc(lhs)} → ${esc(rhs.join(' '))}\n`;
    }
    h += `\n<span class="hl">Start symbol</span>   ${esc(g.start)}`;
    h += `\n<span class="hl">Non-terminals</span>  ${esc(g.nonterminals.join(', '))}`;
    h += `\n<span class="hl">Terminals</span>      ${esc(g.terminals.join(', '))}`;
    el('grammarOutput').innerHTML = h;
}

function renderFirstFollow(g) {
    const first = g.firstSets();
    const follow = g.followSets();
    let h = '';
    for (const nt of g.nonterminals) {
        const f  = Array.from(first[nt]  || []).sort().join(', ');
        const fl = Array.from(follow[nt] || []).sort().join(', ');
        h += `<span class="hl">FIRST</span>(${esc(nt)})   =  { ${esc(f)} }\n`;
        h += `<span class="hl">FOLLOW</span>(${esc(nt)})  =  { ${esc(fl)} }\n\n`;
    }
    el('firstFollowOutput').innerHTML = h;
}

function renderLL1(g, tokens) {
    const parser = new LL1Parser(g);
    let h = '<span class="hl">Predictive Parse Table  M[A, a]</span>\n\n';

    const cells = Object.entries(parser.table).sort();
    if (!cells.length) {
        h += '<span class="dim">  (empty table)</span>\n';
    } else {
        for (const [key, idx] of cells) {
            const [lhs, rhs] = g.productions[idx];
            h += `  M[${esc(key)}]  =  ${esc(lhs)} → ${esc(rhs.join(' '))}\n`;
        }
    }

    h += '\n';
    if (parser.conflicts.length > 0) {
        h += `<span class="err">✗ NOT LL(1) — ${parser.conflicts.length} conflict(s)</span>\n`;
        for (const [key, a, b] of parser.conflicts.slice(0, 6)) {
            h += `<span class="err">  ${esc(key)}: productions ${a} vs ${b}</span>\n`;
        }
    } else {
        h += '<span class="ok">✓ Grammar is LL(1) — no conflicts</span>\n';
    }

    if (tokens && parser.isLL1) {
        h += renderParseTrace_LL1(parser, g, tokens);
    }

    el('ll1Output').innerHTML = h;
}

function renderParseTrace_LL1(parser, g, tokens) {
    const [ok, trace] = parser.parse(tokens);
    let h = `\n<span class="hl">Parse Trace</span>  input: ${esc(tokens.join(' '))}\n\n`;
    h += `${'STACK'.padEnd(30)}INPUT\n`;
    h += `${'─'.repeat(30)}${'─'.repeat(20)}\n`;
    for (const [stack, rest] of trace.slice(0, 30)) {
        h += `${esc(stack.join(' ').padEnd(30))}${esc(rest.join(' '))}\n`;
    }
    h += ok
        ? '\n<span class="ok">✓ ACCEPTED</span>\n'
        : '\n<span class="err">✗ REJECTED</span>\n';
    return h;
}

/* ── LR family renderer (states + table + trace) ── */
function renderLR(result, outputId, name, isLR1, tokens) {
    const { auto, table } = result;
    const g = table.g;
    let h = '';

    // States
    h += `<span class="hl">${esc(name)} Item Sets</span>\n\n`;
    const states = name === 'LALR(1)' && auto.mergedStates ? auto.mergedStates : auto.states;

    for (let i = 0; i < states.length; i++) {
        h += `<span class="hl">I${i}:</span>\n`;
        const items = [...states[i]].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        for (const item of items) {
            const pidx = item[0], dot = item[1];
            const la = isLR1 ? item[2] : null;
            const [lhs, rhs] = g.productions[pidx];
            const body = isEps(rhs) ? [] : [...rhs];
            body.splice(dot, 0, '•');
            const laStr = la != null ? `<span class="dim">, ${esc(la)}</span>` : '';
            h += `    ${esc(lhs)} → ${esc(body.join(' '))}${laStr}\n`;
        }
        h += '\n';
    }

    // ACTION / GOTO table
    h += `<span class="hl">ACTION / GOTO Table</span>  (${table.nStates} states)\n\n`;

    const terms = [...g.terminals, END];
    const nts = g.nonterminals.filter(n => n !== g.start);

    const cw = 7;
    h += `${'State'.padEnd(7)}`;
    for (const t of terms) h += `${esc(t.padStart(cw))}`;
    h += '  │';
    for (const n of nts) h += `${esc(n.padStart(cw))}`;
    h += '\n';
    h += `${'─'.repeat(7)}${'─'.repeat(terms.length * cw)}──┼${'─'.repeat(nts.length * cw)}\n`;

    const maxShow = Math.min(table.nStates, 20);
    for (let s = 0; s < maxShow; s++) {
        let row = `${String(s).padEnd(7)}`;
        for (const t of terms) {
            const act = table.action[s] ? table.action[s][t] : undefined;
            let cell = '';
            if (act) {
                if (act[0] === 's') cell = `s${act[1]}`;
                else if (act[0] === 'r') cell = `r${act[1]}`;
                else cell = 'acc';
            }
            row += cell.padStart(cw);
        }
        row += '  │';
        for (const n of nts) {
            const tgt = table.gotoTbl[s] ? table.gotoTbl[s][n] : undefined;
            row += (tgt !== undefined ? String(tgt) : '').padStart(cw);
        }
        h += esc(row) + '\n';
    }
    if (table.nStates > maxShow) {
        h += `<span class="dim">  ... ${table.nStates - maxShow} more states</span>\n`;
    }

    // Conflicts
    h += '\n';
    if (table.conflicts.length > 0) {
        const kinds = Array.from(table.conflictKinds).sort().join(', ');
        h += `<span class="err">✗ ${table.conflicts.length} conflict(s): ${esc(kinds)}</span>\n`;
        for (const [s, t, a, b] of table.conflicts.slice(0, 8)) {
            const aStr = a[0] === 's' ? `shift ${a[1]}` : a[0] === 'r' ? `reduce ${a[1]}` : 'accept';
            const bStr = b[0] === 's' ? `shift ${b[1]}` : b[0] === 'r' ? `reduce ${b[1]}` : 'accept';
            h += `<span class="err">  state ${s}, '${esc(t)}': ${aStr} vs ${bStr}</span>\n`;
        }
    } else {
        h += `<span class="ok">✓ No conflicts — grammar is ${esc(name)}</span>\n`;
    }

    // Parse trace
    if (tokens && table.conflicts.length === 0) {
        h += renderParseTrace_LR(table, tokens);
    }

    el(outputId).innerHTML = h;
}

function renderParseTrace_LR(table, tokens) {
    const [ok, trace] = table.parse(tokens);
    let h = `\n<span class="hl">Parse Trace</span>  input: ${esc(tokens.join(' '))}\n\n`;
    h += `${'STACK'.padEnd(34)}${'INPUT'.padEnd(20)}ACTION\n`;
    h += `${'─'.repeat(34)}${'─'.repeat(20)}${'─'.repeat(14)}\n`;
    for (const [stack, rest, act] of trace.slice(0, 40)) {
        const stackStr = stack.join(' ');
        const restStr = rest.join(' ');
        let actStr = '';
        if (act) {
            if (act[0] === 'acc') actStr = 'accept';
            else if (act[0] === 's') actStr = `shift ${act[1]}`;
            else if (act[0] === 'r') actStr = `reduce ${act[1]}`;
        }
        h += `${esc(stackStr.padEnd(34))}${esc(restStr.padEnd(20))}${esc(actStr)}\n`;
    }
    h += ok
        ? '\n<span class="ok">✓ ACCEPTED</span>\n'
        : '\n<span class="err">✗ REJECTED</span>\n';
    return h;
}

/* ── Comparison ── */
function renderComparison(g) {
    const ll1  = new LL1Parser(g);
    const lr0  = builtResults.lr0.table;
    const slr  = builtResults.slr.table;
    const clr  = builtResults.clr.table;
    const lalr = builtResults.lalr.table;

    const rows = [
        ['LL(1)',   'top-down',   ll1.isLL1,                  '—'],
        ['LR(0)',   'bottom-up',  lr0.conflicts.length === 0, lr0.nStates],
        ['SLR(1)',  'bottom-up',  slr.conflicts.length === 0, slr.nStates],
        ['CLR(1)',  'bottom-up',  clr.conflicts.length === 0, clr.nStates],
        ['LALR(1)', 'bottom-up',  lalr.conflicts.length===0,  lalr.nStates],
    ];

    let h = '<span class="hl">Technique Comparison</span>\n\n';
    h += `${'Technique'.padEnd(11)}${'Direction'.padEnd(13)}${'Works?'.padEnd(9)}States\n`;
    h += `${'─'.repeat(11)}${'─'.repeat(13)}${'─'.repeat(9)}${'─'.repeat(7)}\n`;

    for (const [name, dir, works, states] of rows) {
        const status = works
            ? '<span class="ok">  yes  </span>'
            : '<span class="err">  no   </span>';
        h += `${esc(name.padEnd(11))}${esc(dir.padEnd(13))}${status}${esc(String(states))}\n`;
    }

    h += `\n<span class="dim">Power:  LR(0) &lt; SLR(1) &lt; LALR(1) &lt; CLR(1)  ·  LL(1) is disjoint</span>\n`;
    el('comparisonOutput').innerHTML = h;
}

/* ── Helpers ── */
function el(id) { return document.getElementById(id); }
function esc(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function isEps(rhs) { return rhs.length === 1 && rhs[0] === EPSILON; }

function toast(msg, type) {
    const old = document.querySelector('.toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i> ${esc(msg)}`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3000);
}
