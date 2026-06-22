class LL1Parser {
    constructor(grammar) {
        this.g = grammar;
        this.table = {};
        this.conflicts = [];
        this._buildTable();
    }

    _buildTable() {
        const first = this.g.firstSets();
        const follow = this.g.followSets();

        for (const [idx, [lhs, rhs]] of this.g.numberedProductions()) {
            const firstRhs = this.g.firstOfSequence(rhs);

            for (const term of firstRhs) {
                if (term !== EPSILON) {
                    this._add(lhs, term, idx);
                }
            }

            if (firstRhs.has(EPSILON)) {
                for (const term of follow[lhs]) {
                    this._add(lhs, term, idx);
                }
            }
        }
    }

    _add(nonterminal, terminal, idx) {
        const key = `${nonterminal},${terminal}`;
        if (key in this.table && this.table[key] !== idx) {
            this.conflicts.push([key, this.table[key], idx]);
        } else {
            this.table[key] = idx;
        }
    }

    get isLL1() {
        return this.conflicts.length === 0;
    }

    parse(tokens) {
        const tokensWithEnd = [...tokens, END];
        const stack = [END, this.g.start];
        const trace = [];
        let pos = 0;

        while (stack.length > 0) {
            const top = stack[stack.length - 1];
            const cur = tokensWithEnd[pos];
            trace.push([stack.slice(), tokensWithEnd.slice(pos)]);

            if (top === END && cur === END) {
                return [true, trace];
            }

            if (this.g.terminals.includes(top) || top === END) {
                if (top === cur) {
                    stack.pop();
                    pos++;
                } else {
                    return [false, trace];
                }
            } else {
                const key = `${top},${cur}`;
                if (!(key in this.table)) {
                    return [false, trace];
                }
                stack.pop();
                const [, rhs] = this.g.productions[this.table[key]];
                if (JSON.stringify(rhs) !== JSON.stringify([EPSILON])) {
                    stack.push(...rhs.reverse());
                }
            }
        }

        return [tokensWithEnd[pos] === END, trace];
    }

    getTableOutput() {
        let output = "LL(1) PREDICTIVE PARSER\n";
        output += "=".repeat(50) + "\n\n";
        output += "Parse Table M[A, a]:\n";

        const cells = Object.entries(this.table).sort();
        if (cells.length === 0) {
            output += "  (empty)\n";
        } else {
            for (const [key, idx] of cells) {
                const [lhs, rhs] = this.g.productions[idx];
                output += `  M[${key}] = ${lhs} -> ${rhs.join(' ')}\n`;
            }
        }

        if (this.conflicts.length > 0) {
            output += `\n[!] NOT LL(1): ${this.conflicts.length} conflict(s)\n`;
            for (const [key, a, b] of this.conflicts.slice(0, 5)) {
                output += `    ${key}: productions ${a} vs ${b}\n`;
            }
        } else {
            output += "\n✓ Grammar IS LL(1)\n";
        }

        return output;
    }
}
