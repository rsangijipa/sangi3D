from pathlib import Path
src = Path(__file__).parent / 'src'
js = '\n'.join(p.read_text() for p in sorted(src.glob('0*.js')))
html = (src / 'page.html').read_text().replace('/*CSS*/', (src / 'style.css').read_text()).replace('/*JS*/', js)
out = Path(__file__).parent / 'dist'; out.mkdir(exist_ok=True)
(out / 'index.html').write_text(html); (out / 'app.mjs').write_text(js)
print(len(html), 'bytes')
