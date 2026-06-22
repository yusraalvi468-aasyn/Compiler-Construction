const EPSILON = "eps";
const END = "$";

class Grammar {
    constructor(rulesText) {
        this.start = null;
        this.productions = [];
        this.nonterminals = [];
        this.terminals = [];
        this._parse(rulesText);
        this._classifySymbols();
        this._firstCache = null;
        this._followCache = null;
    }

    _parse(text) {
        const lines = text.trim().split('\n');
        for (let raw of lines) {
            const line = raw.trim();
            if (!line || line.startsWith('#')) continue;
            if (!line.includes('->')) {
                throw new Error(`Malformed rule: ${line}`);
            }

            const [lhs, rhs] = line.split('->');
            const lhsTrim = lhs.trim();

            if (this.start === null) {
                this.start = lhsTrim;
            }

            if (!this.nonterminals.includes(lhsTrim)) {
                this.nonterminals.push(lhsTrim);
            }

            for (let alt of rhs.split('|')) {
                const symbols = alt.trim().split(/\s+/).filter(s => s);
                if (symbols.length === 0) {
                    symbols.push(EPSILON);
                }
                this.productions.push([lhsTrim, symbols]);
            }
        }
    }

    _classifySymbols() {
        const nts = new Set(this.nonterminals);
        const seen = [];

        for (const [_, rhs] of this.productions) {
            for (const sym of rhs) {
                if (sym === EPSILON) continue;
                if (!nts.has(sym) && !seen.includes(sym)) {
                    seen.push(sym);
                }
            }
        }
        this.terminals = seen;
    }

    numberedProductions() {
        return this.productions.map((prod, idx) => [idx, prod]);
    }

    firstSets() {
        if (this._firstCache) return this._firstCache;

        const first = {};
        for (const t of this.terminals) {
            first[t] = new Set([t]);
        }
        first[END] = new Set([END]);

        for (const nt of this.nonterminals) {
            first[nt] = new Set();
        }

        let changed = true;
        while (changed) {
            changed = false;
            for (const [lhs, rhs] of this.productions) {
                const before = first[lhs].size;

                if (JSON.stringify(rhs) === JSON.stringify([EPSILON])) {
                    first[lhs].add(EPSILON);
                } else {
                    let nullablePrefix = true;
                    for (const sym of rhs) {
                        const symFirst = first[sym] || new Set();
                        for (const f of symFirst) {
                            if (f !== EPSILON) first[lhs].add(f);
                        }
                        if (!symFirst.has(EPSILON)) {
                            nullablePrefix = false;
                            break;
                        }
                    }
                    if (nullablePrefix) {
                        first[lhs].add(EPSILON);
                    }
                }

                if (first[lhs].size !== before) {
                    changed = true;
                }
            }
        }

        this._firstCache = first;
        return first;
    }

    firstOfSequence(symbols) {
        const first = this.firstSets();
        const result = new Set();
        let nullable = true;

        for (const sym of symbols) {
            if (sym === EPSILON) {
                result.add(EPSILON);
                break;
            }
            const symFirst = first[sym] || new Set();
            for (const f of symFirst) {
                if (f !== EPSILON) result.add(f);
            }
            if (!symFirst.has(EPSILON)) {
                nullable = false;
                break;
            }
        }

        if (nullable) {
            result.add(EPSILON);
        }

        return result;
    }

    followSets() {
        if (this._followCache) return this._followCache;

        const first = this.firstSets();
        const follow = {};

        for (const nt of this.nonterminals) {
            follow[nt] = new Set();
        }
        follow[this.start].add(END);

        let changed = true;
        while (changed) {
            changed = false;
            for (const [lhs, rhs] of this.productions) {
                if (JSON.stringify(rhs) === JSON.stringify([EPSILON])) continue;

                for (let i = 0; i < rhs.length; i++) {
                    const sym = rhs[i];
                    if (!this.nonterminals.includes(sym)) continue;

                    const before = follow[sym].size;
                    const beta = rhs.slice(i + 1);
                    const fb = beta.length > 0 ? this.firstOfSequence(beta) : new Set([EPSILON]);

                    for (const f of fb) {
                        if (f !== EPSILON) follow[sym].add(f);
                    }

                    if (fb.has(EPSILON) || beta.length === 0) {
                        for (const f of follow[lhs]) {
                            follow[sym].add(f);
                        }
                    }

                    if (follow[sym].size !== before) {
                        changed = true;
                    }
                }
            }
        }

        this._followCache = follow;
        return follow;
    }

    toString() {
        return this.productions
            .map(([lhs, rhs]) => `${lhs} -> ${rhs.join(' ')}`)
            .join('\n');
    }
}
