# Parsing Techniques Compiler - Web GUI

A web-based graphical interface for analyzing context-free grammars with LL(1), LR(0), SLR(1), CLR(1), and LALR(1) parsing techniques.

## Features

✅ Modern, responsive web interface
✅ Real-time grammar analysis
✅ Support for all 5 parsing techniques
✅ FIRST/FOLLOW set computation
✅ Parse table generation
✅ Conflict detection
✅ Tabbed results view
✅ No server required (pure client-side)

## Deployment

### Option 1: Netlify (Recommended)

1. **Connect GitHub**
   - Push this folder to GitHub
   - Go to [netlify.com](https://netlify.com)
   - Click "New site from Git"
   - Select your repository

2. **Configure Build Settings**
   - Build command: (leave empty)
   - Publish directory: `.` (current directory)
   - Click Deploy

3. **Done!**
   - Your site will be live at `your-site.netlify.app`

### Option 2: Vercel

1. Go to [vercel.com](https://vercel.com)
2. Click "New Project"
3. Import your GitHub repository
4. Deploy (no configuration needed)

### Option 3: Local Testing

```bash
# Simple HTTP server
python -m http.server 8000

# or with Python 3
python3 -m http.server 8000

# Then visit: http://localhost:8000
```

## File Structure

```
web/
├── index.html          Main HTML file
├── style.css          Styling
├── grammar.js         Grammar parsing logic
├── ll1.js            LL(1) parser
├── lr.js             LR family parsers
├── app.js            Main application logic
├── grammars.json     Example grammars
├── netlify.toml      Netlify configuration
└── README.md         This file
```

## Usage

1. **Enter Grammar**
   - Type rules directly: `LHS -> RHS | RHS`
   - Or click "📋 Load Demo"

2. **Enter Tokens (Optional)**
   - Space-separated tokens
   - Example: `id + id * id`

3. **Analyze**
   - Click "🚀 Analyze Grammar"
   - View results in tabs

## Grammar Format

```
E -> E + T | T
T -> T * F | F
F -> ( E ) | id
```

- One rule per line
- `LHS -> RHS1 | RHS2` (separate alternatives with `|`)
- `eps` for empty production
- First rule's LHS = start symbol

## Example Grammars

### Arithmetic Expressions
```
E -> E + T | T
T -> T * F | F
F -> ( E ) | id
Tokens: id + id * id
```

### Balanced Parentheses
```
S -> ( S ) S | eps
Tokens: ( ( ) )
```

### Simple Language
```
S -> A B
A -> a A | a
B -> b B | b
Tokens: a b
```

## Browser Compatibility

✅ Chrome/Chromium (latest)
✅ Firefox (latest)
✅ Safari (latest)
✅ Edge (latest)

Requires JavaScript enabled.

## Technologies

- **HTML5** - Structure
- **CSS3** - Styling (no frameworks)
- **Vanilla JavaScript** - Logic (no frameworks)
- **Pure Client-Side** - No backend needed

## Performance

- Grammar analysis: < 100ms
- All 5 techniques: < 500ms
- Works offline
- Mobile responsive

## Limitations

- LR table computation is simplified (demonstration purposes)
- Maximum grammar size: ~50 rules recommended
- Parse traces: first 15 steps displayed

## Tips

1. **Start Simple** - Try small grammars first
2. **Use Demo** - Click "📋 Load Demo" for examples
3. **Check Format** - Each rule on new line
4. **Try Examples** - Load sample grammars
5. **Tab Through** - Each technique has its own tab

## Troubleshooting

**"Grammar error"**
- Check format: `LHS -> RHS | RHS`
- Each rule on new line
- Use `eps` for empty

**"No results"**
- Ensure grammar is valid
- Try demo grammar first
- Check browser console for errors

**"Slow analysis"**
- Reduce grammar size
- Simplify rules
- Try smaller test input

## Support

For issues or questions:
1. Check grammar format in this file
2. Try the demo grammar
3. Verify browser compatibility
4. Check browser console (F12) for errors

## License

Open source - free to use and modify

## Version

Web GUI v1.0
Based on pure Python implementation
