"""Render the recipe catalogue from its ingredient data into reproducible WebP still lifes."""

from hashlib import sha256
import json
import math
from pathlib import Path
import random

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / 'src' / 'assets' / 'recipe-art'
WIDTH, HEIGHT = 768, 480
TARGET_SIZE = (512, 320)
BASES = {'Carvão vegetal', 'Madeira neutra', 'Makko', 'Goma arábica'}
BOTANICALS = {
    'Alecrim': ('needle', '#577452'), 'Alho': ('root', '#e0c5a2'),
    'Anis-estrelado': ('star', '#9f6339'), 'Arruda': ('round', '#889761'),
    'Baunilha': ('bark', '#4e3027'), 'Benjoim': ('resin', '#d49551'),
    'Breu branco': ('resin', '#e2ccb0'), 'Cacau': ('seed', '#6c3b2c'),
    'Calêndula': ('daisy', '#e4a23f'), 'Camomila': ('daisy', '#eee0aa'),
    'Canela': ('bark', '#ae603c'), 'Capim-limão': ('blade', '#839865'),
    'Cardamomo': ('seed', '#a1a972'), 'Carvão vegetal': ('resin', '#413b34'),
    'Casca de banana': ('peel', '#b9984d'), 'Casca de laranja': ('citrus', '#df8e4e'),
    'Casca de limão': ('citrus', '#d8bf61'), 'Casca de maçã': ('peel', '#ba6556'),
    'Cedro': ('bark', '#ad7352'), 'Chá preto': ('shred', '#61493b'),
    'Chá verde': ('shred', '#78844c'), 'Cravo': ('clove', '#76432d'),
    'Erva-doce': ('seed', '#b5a071'), 'Eucalipto': ('round', '#79a095'),
    'Funcho': ('seed', '#8a9d6d'), 'Gengibre': ('root', '#b79058'),
    'Goma arábica': ('resin', '#e4bc7f'), 'Hibisco': ('rose', '#ab4b57'),
    'Hortelã': ('leaf', '#739a5b'), 'Jasmim': ('jasmine', '#ecdfbb'),
    'Lavanda': ('lavender', '#a88ab4'), 'Louro': ('leaf', '#a3a36a'),
    'Madeira neutra': ('bark', '#bea178'), 'Makko': ('shred', '#a98059'),
    'Manjericão': ('leaf', '#799750'), 'Mel em pó': ('resin', '#d8a452'),
    'Mirra': ('resin', '#ae5d40'), 'Noz-moscada': ('seed', '#a57651'),
    'Olíbano': ('resin', '#e1ae74'), 'Patchouli': ('leaf', '#737851'),
    'Rosa': ('rose', '#be7785'), 'Sálvia branca': ('leaf', '#a5a995'),
    'Sândalo': ('bark', '#ba946e'), 'Tomilho': ('needle', '#8e9562'),
    'Vetiver': ('blade', '#b3a373'),
}


def rgb(value):
    return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))


def tone(color, lift):
    return tuple(min(255, max(0, round(channel + lift))) for channel in color)


def rgba(color, alpha):
    return (*color, alpha)


def seed_for(text):
    return int.from_bytes(sha256(text.encode('utf-8')).digest()[:8], 'big')


def circle_points(cx, cy, rx, ry, angle=0, count=24):
    points = []
    cos, sin = math.cos(angle), math.sin(angle)
    for i in range(count):
        t = math.tau * i / count
        x, y = math.cos(t) * rx, math.sin(t) * ry
        points.append((cx + x * cos - y * sin, cy + x * sin + y * cos))
    return points


def leaf(draw, x, y, length, breadth, angle, color, jagged=False):
    cos, sin = math.cos(angle), math.sin(angle)

    def point(along, across):
        return x + along * cos - across * sin, y + along * sin + across * cos

    lengths = [n / 16 for n in range(17)]
    widths = [math.sin(math.pi * t) ** .76 * breadth * (1 if not jagged or i % 2 else .83) for i, t in enumerate(lengths)]
    left = [point(length * t, w) for t, w in zip(lengths, widths)]
    right = [point(length * t, -w) for t, w in zip(lengths, widths)]
    outline = left + right[::-1]
    draw.polygon([(a + 3, b + 4) for a, b in outline], rgba((23, 17, 12), 98))
    draw.polygon(outline, tone(color, -18), outline=tone(color, -33))
    draw.polygon(left + [point(length, 0), (x, y)], tone(color, 7))
    draw.line([(x, y), point(length * .94, 0)], rgba(tone(color, 45), 190), width=1)
    for i in range(2, 12, 2):
        t = lengths[i]
        for side in (-1, 1):
            draw.line([point(length * t, 0), point(length * (t + .1), widths[i + 1] * side * .86)], rgba(tone(color, 32), 134), width=1)


def branch(draw, x, y, length, angle, color, kind, rng):
    dx, dy = math.cos(angle), math.sin(angle)
    end = (x + dx * length, y + dy * length)
    draw.line([(x + 3, y + 4), (end[0] + 3, end[1] + 4)], (20, 15, 11, 135), width=3)
    draw.line([(x, y), end], (128, 137, 84), width=3)
    subdivisions = 13 if kind in {'needle', 'blade', 'lavender'} else 7
    for i in range(subdivisions):
        t = .17 + i / subdivisions * .8
        px, py = x + dx * length * t, y + dy * length * t
        for side in (-1, 1):
            angle_leaf = angle + side * rng.uniform(.52, 1.16)
            if kind == 'lavender' and t > .48:
                px2 = px + math.cos(angle_leaf) * rng.uniform(2, 6)
                py2 = py + math.sin(angle_leaf) * rng.uniform(2, 6)
                petals = circle_points(px2, py2, rng.uniform(4, 8), rng.uniform(3, 5), angle_leaf, 15)
                draw.polygon(petals, tone(color, rng.randrange(-21, 23)), outline=tone(color, -22))
                draw.line([petals[1], petals[4]], rgba(tone(color, 56), 155), width=1)
                continue
            spread = (1.06 - t) * length
            shape = {
                'needle': (.30, .024), 'blade': (.65, .021), 'lavender': (.18, .039),
                'round': (.29, .14), 'leaf': (.42, .12),
            }[kind]
            l = spread * shape[0] + 9
            b = spread * shape[1] + 1
            leaf(draw, px, py, l, b, angle_leaf, tone(color, rng.randrange(-18, 14)), kind == 'leaf')


def flower(draw, x, y, radius, color, kind, rng):
    shadow(draw, x + 6, y + 8, radius * 1.05, radius * .92, 90)
    if kind == 'rose':
        for ring in range(4, -1, -1):
            petals = 5 + ring
            for i in range(petals):
                a = math.tau * i / petals + ring * .36
                r = radius * (.12 + ring * .11)
                petals_outline = circle_points(x + math.cos(a) * r, y + math.sin(a) * r,
                                               radius * (.12 + .081 * ring), radius * (.28 + .03 * ring), a)
                draw.polygon(petals_outline, tone(color, rng.randrange(-23, 19) - (4 - ring) * 4), outline=tone(color, -32))
                draw.line(petals_outline[6:15], rgba(tone(color, 47), 170), width=2)
        return

    count = 16 if kind == 'daisy' else 6
    for i in range(count):
        a = math.tau * i / count + rng.uniform(-.05, .05)
        r = radius * .54
        petals = circle_points(x + math.cos(a) * r, y + math.sin(a) * r,
                               radius * .47, radius * (.13 if kind == 'daisy' else .27), a)
        draw.polygon(petals, tone(color, rng.randrange(-15, 12)), outline=tone(color, -28))
        draw.line(petals[0:8], rgba(tone(color, 40), 170), width=1)
    center = radius * (.27 if kind == 'daisy' else .16)
    draw.ellipse((x - center, y - center, x + center, y + center), fill=(171, 104, 34), outline=(111, 70, 23))
    for _ in range(int(center) * 5):
        t = rng.uniform(0, math.tau)
        r = math.sqrt(rng.random()) * center
        draw.point((x + math.cos(t) * r, y + math.sin(t) * r), fill=(255, rng.randrange(143, 209), 72))


def citrus(draw, x, y, radius, color, rng):
    shadow(draw, x + 5, y + 7, radius, radius, 105)
    for i in range(5):
        r = radius * (1 - i * .031)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=tone(color, -50 + i * 23))
    segments = 9
    for i in range(segments):
        center = math.tau * i / segments
        arc = [center + (j / 15 - .5) * .64 for j in range(16)]
        r = radius * rng.uniform(.77, .84)
        wedge = [(x + math.cos(a) * r, y + math.sin(a) * r) for a in arc]
        draw.polygon([(x + math.cos(center) * 5, y + math.sin(center) * 5), *wedge], fill=tone(color, rng.randrange(-33, -3)), outline=tone(color, 18))
        for _ in range(20):
            a, dist = rng.uniform(arc[0], arc[-1]), rng.uniform(9, r - 1)
            draw.point((x + math.cos(a) * dist, y + math.sin(a) * dist), fill=rgba(tone(color, 35), rng.randrange(55, 150)))
    draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill=tone(color, 27))


def shadow(draw, x, y, rx, ry, alpha):
    for i in range(7, -1, -1):
        r = 1 + i * .07
        draw.ellipse((x - rx * r, y - ry * r, x + rx * r, y + ry * r), fill=(19, 15, 11, alpha // 8))


def bark(draw, x, y, length, angle, color, rng):
    dx, dy = math.cos(angle), math.sin(angle)
    end = x + dx * length, y + dy * length
    width = max(4, round(length * .15))
    draw.line([(x + 4, y + 5), (end[0] + 4, end[1] + 5)], (29, 16, 10, 115), width=width + 3)
    draw.line([(x, y), end], tone(color, -24), width=width)
    for i in range(-width // 2, width // 2):
        c = tone(color, rng.randrange(-32, 25) + round(i * .8))
        draw.line([(x + i * dy, y - i * dx), (end[0] + i * dy, end[1] - i * dx)], c, width=1)
    contour = circle_points(*end, width * .48, width * .3, angle + math.pi / 2)
    draw.polygon(contour, tone(color, 22), outline=tone(color, -13))
    draw.line(contour[3:15] + circle_points(*end, width * .22, width * .14, angle + math.pi / 2)[15:23],
              tone(color, -35), width=2)


def crystal(draw, x, y, radius, color, rng):
    n = 7
    center = (x + radius * rng.uniform(-.28, .2), y + radius * rng.uniform(-.28, .2))
    phases = [rng.uniform(.74, 1.13) for _ in range(n)]
    poly = [(x + math.cos(i * math.tau / n) * radius * phases[i],
             y + math.sin(i * math.tau / n) * radius * phases[i] * .75) for i in range(n)]
    draw.polygon([(a + 3, b + 4) for a, b in poly], (20, 13, 11, 118))
    for i in range(n):
        draw.polygon([center, poly[i - 1], poly[i]], tone(color, rng.randrange(-34, 38)))
    draw.line(poly + [poly[0]], rgba(tone(color, -22), 190), width=1)
    draw.line([poly[4], poly[5], center], rgba(tone(color, 52), 145), width=1)


def seed(draw, x, y, size, angle, color, kind):
    rx, ry = (size * 1.44, size * .59) if kind in {'seed', 'shred', 'clove'} else (size, size * .83)
    hull = circle_points(x, y, rx, ry, angle, 18)
    draw.polygon([(a + 2, b + 3) for a, b in hull], (26, 16, 11, 130))
    draw.polygon(hull, color, outline=tone(color, -35))
    for i in (-.35, 0, .35):
        dx, dy = math.cos(angle), math.sin(angle)
        draw.line([(x - dx * rx * .67 - dy * ry * i, y - dy * rx * .67 + dx * ry * i),
                   (x + dx * rx * .69 - dy * ry * i, y + dy * rx * .69 + dx * ry * i)], rgba(tone(color, 31), 180), width=1)
    if kind == 'clove':
        dx, dy = math.cos(angle), math.sin(angle)
        px, py = x + dx * rx * .84, y + dy * rx * .84
        draw.ellipse((px - ry, py - ry, px + ry, py + ry), fill=tone(color, 23), outline=tone(color, -29))


def ingredient(draw, name, x, y, scale, rng, angle=-1.8):
    kind, hex_color = BOTANICALS[name]
    color = rgb(hex_color)
    if kind in {'needle', 'round', 'blade', 'leaf', 'lavender'}:
        for i in range(3 if scale > 1.05 else 2):
            branch(draw, x + i * 6, y + i * 7, rng.uniform(68, 109) * scale,
                   angle + rng.uniform(-.36, .27), color, kind, rng)
    elif kind in {'daisy', 'rose', 'jasmine'}:
        for i in range(3 if scale > 1 else 2):
            px = x + (i - .7) * 38 * scale
            py = y + rng.uniform(-22, 22) * scale
            branch(draw, x + 10, y + 44 * scale, 55 * scale, math.atan2(py - y - 44 * scale, px - x), (100, 122, 69), 'leaf', rng)
            flower(draw, px, py, rng.uniform(16, 26) * scale, color, kind, rng)
    elif kind == 'citrus':
        for i in range(2):
            citrus(draw, x + i * 31 * scale, y - i * 19 * scale, rng.uniform(22, 31) * scale, color, rng)
    elif kind in {'bark', 'peel'}:
        for i in range(4):
            bark(draw, x + i * 13 * scale, y + i * 5 * scale, rng.uniform(42, 78) * scale, angle + i * .12, color, rng)
    elif kind == 'star':
        for i in range(3):
            px, py = x + (i - 1) * 29 * scale, y + rng.uniform(-16, 15) * scale
            for j in range(8):
                a = math.tau * j / 8 + i * .24
                seed(draw, px + math.cos(a) * 9 * scale, py + math.sin(a) * 9 * scale, 7 * scale, a, color, 'seed')
    elif kind == 'resin':
        for i in range(12):
            crystal(draw, x + rng.uniform(-31, 31) * scale, y + rng.uniform(-21, 21) * scale,
                    rng.uniform(4, 12) * scale, tone(color, rng.randrange(-9, 12)), rng)
    elif kind == 'root':
        for i in range(5):
            r = rng.uniform(9, 15) * scale
            px, py = x + rng.uniform(-29, 32) * scale, y + rng.uniform(-15, 17) * scale
            seed(draw, px, py, r, rng.uniform(0, math.tau), tone(color, -11), kind)
            draw.ellipse((px - .6 * r, py - .6 * r, px + .6 * r, py + .6 * r), fill=tone(color, 28), outline=tone(color, 8))
    else:
        for i in range(16 if kind == 'shred' else 11):
            seed(draw, x + rng.uniform(-34, 34) * scale, y + rng.uniform(-28, 28) * scale,
                 rng.uniform(3, 8) * scale, rng.uniform(0, math.tau), tone(color, rng.randrange(-18, 18)), kind)


def surface(rng, color):
    base = (53 + color[0] // 11, 43 + color[1] // 14, 32 + color[2] // 16)
    tile_size = 192
    texture = [rng.uniform(-6, 6) for _ in range(tile_size * tile_size)]
    pixels = []
    for y in range(HEIGHT):
        for x in range(WIDTH):
            warm = max(0, 1 - math.hypot((x - 301) / 670, (y - 108) / 490))
            grain = math.sin(y * .26 + math.sin(x * .007) * .6) * 2 + texture[(y % tile_size) * tile_size + x % tile_size]
            pixels.append(tone(base, 17 * warm + grain - 4))
    image = Image.new('RGB', (WIDTH, HEIGHT))
    image.putdata(pixels)
    return image


def tray(draw, x, y, rx, ry, tint, rng):
    shadow(draw, x + 18, y + 22, rx * .98, ry, 178)
    for i in range(13):
        r = 1 - .025 * i
        color = tone(tint, i * 3 if i < 5 else 19 - (i - 5) * 4)
        draw.ellipse((x - rx * r, y - ry * r, x + rx * r, y + ry * r), fill=color)
    for i in range(850):
        a = rng.uniform(0, math.tau)
        r = math.sqrt(rng.random()) * .96
        draw.point((x + math.cos(a) * rx * r, y + math.sin(a) * ry * r),
                   fill=rgba(tone(tint, rng.choice([-50, 44])), rng.randrange(17, 70)))
    for r, alpha in ((.91, 115), (.85, 51), (.73, 53)):
        bounds = (x - rx * r, y - ry * r, x + rx * r, y + ry * r)
        draw.arc(bounds, 195, 295, fill=rgba(tone(tint, 65), alpha), width=2)
        draw.arc(bounds, 15, 125, fill=rgba(tone(tint, -54), alpha), width=2)


def incense(draw, x, y, shape, color, rng):
    if shape == 'Vareta':
        for i in range(5):
            px, py = x - 67 + i * 8, y + 59 + i * 9
            dx, dy = x + 61 + i * 7, y - 58 + i * 5
            draw.line([(px + 3, py + 5), (dx + 3, dy + 5)], (29, 22, 17, 130), width=10)
            draw.line([(px, py), (dx, dy)], (183, 140, 94), width=3)
            start = (px + (dx - px) * .21, py + (dy - py) * .21)
            draw.line([start, (dx, dy)], tone(color, rng.randrange(-17, 11)), width=7)
            draw.line([(start[0] - 1, start[1] - 2), (dx - 1, dy - 2)], rgba(tone(color, 53), 110), width=1)
        return
    for dx, dy, s in [(-50, 25, .88), (34, 30, 1), (-5, -28, 1.04)]:
        px, py = x + dx, y + dy
        radius = 30 * s
        shadow(draw, px + 8, py + 7, radius, radius * .60, 135)
        for step in range(43):
            t = step / 43
            r = radius * (1 - t) ** .86
            tx, ty = px - 9 * t, py - 49 * t * s
            dark = tone(color, round(12 - 8 * t))
            draw.ellipse((tx - r, ty - r * .56, tx + r, ty + r * .56), fill=dark)
            draw.arc((tx - r, ty - r * .56, tx + r, ty + r * .56), 175, 277, fill=rgba(tone(color, 63), 145), width=2)
            draw.arc((tx - r, ty - r * .56, tx + r, ty + r * .56), 319, 61, fill=rgba(tone(color, -35), 95), width=1)
        for _ in range(25):
            a, r = rng.uniform(0, math.pi), math.sqrt(rng.random()) * radius * .87
            draw.point((px + math.cos(a) * r, py + math.sin(a) * r * .5), fill=rgba(tone(color, 42), 105))


def render(recipe):
    code = recipe['id']
    rng = random.Random(seed_for(code + recipe['name']))
    items = [name for name in recipe['items'] if name not in BASES]
    lead = rgb(BOTANICALS[items[0]][1])
    image = surface(rng, lead)
    draw = ImageDraw.Draw(image, 'RGBA')

    # Open tabletop and soft woven cloth run behind the ingredient arrangement.
    cloth = [(17, 355), (303, 202), (485, 469), (33, 489)]
    draw.polygon([(x + 5, y + 9) for x, y in cloth], fill=(31, 23, 15, 135))
    cloth_color = (50 + lead[0] // 9, 64 + lead[1] // 12, 45 + lead[2] // 14)
    draw.polygon(cloth, fill=rgba(cloth_color, 223))
    for i in range(275):
        x, y = rng.uniform(23, 420), rng.uniform(209, 480)
        if y > 356 - (x - 17) * .53 and y > 202 + (x - 303) * 1.48:
            draw.line([(x, y), (x + rng.uniform(4, 26), y - 4)], rgba(tone(cloth_color, rng.choice([-29, 31])), 76))

    ceramic = (143 + lead[0] // 5, 127 + lead[1] // 6, 100 + lead[2] // 8)
    cx, cy = 493 + rng.randrange(-12, 13), 245 + rng.randrange(-9, 10)
    tray(draw, cx, cy, 174, 143, ceramic, rng)
    # Powder specks and the off-centre finished product keep the lead botanicals distinct.
    for _ in range(170):
        px = rng.gauss(cx + 67, 22)
        py = rng.gauss(cy + 62, 18)
        if ((px - cx) / 163) ** 2 + ((py - cy) / 135) ** 2 < .92:
            size = rng.uniform(.3, 2.2)
            draw.ellipse((px, py, px + size, py + size), fill=rgba(tone(lead, rng.randrange(-65, 17)), 130))
    incense(draw, cx - 13, cy + 4, 'Vareta' if 'Makko' in recipe['items'] else 'Cone',
            (91 + lead[0] // 11, 57 + lead[1] // 14, 36 + lead[2] // 16), rng)

    for i, name in enumerate(items):
        if i == 0:
            point = (172 + rng.randrange(-11, 12), 252 + rng.randrange(-9, 10), 1.63)
        elif i == 1:
            point = (113 + rng.randrange(-10, 12), 353 + rng.randrange(-12, 13), 1.09)
        else:
            point = (665 + rng.randrange(-10, 12), 359 + rng.randrange(-12, 13), .85)
        ingredient(draw, name, *point, rng, -.85 if i == 2 else rng.uniform(-1.94, -1.3))

    # Make bases visible as a separate pinch near the vessel, without taking over the plate.
    base = next((name for name in recipe['items'] if name in BASES), None)
    if base:
        ingredient(draw, base, 633, 106, .56, rng, -2.6)

    return image.resize(TARGET_SIZE, Image.Resampling.LANCZOS)


def main():
    recipes = json.loads((ROOT / 'data' / 'recipes.json').read_text(encoding='utf-8'))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    recipes_by_id = {recipe['id']: recipe for recipe in recipes}
    for recipe in recipes:
        with render(recipe) as image:
            image.save(OUTPUT / f"{recipe['id']}.webp", quality=84, method=6)
    files = sorted(OUTPUT.glob('*.webp'))
    assert {file.stem for file in files} == recipes_by_id.keys()
    assets = []
    for file in files:
        with Image.open(file) as bitmap:
            bitmap.load()
            assert bitmap.size == TARGET_SIZE and bitmap.mode == 'RGB' and bitmap.format == 'WEBP'
        assets.append({
            'id': file.stem,
            'path': file.name,
            'ingredients': list(recipes_by_id[file.stem]['items']),
            'bytes': file.stat().st_size,
            'sha256': sha256(file.read_bytes()).hexdigest(),
            'technical_checks_passed': True,
        })
    assert len({asset['sha256'] for asset in assets}) == len(recipes)
    manifest = {
        'source': 'tools/generate-recipe-art.py, Pillow, data/recipes.json',
        'provenance': 'Original procedural illustrations authored for Ateliê dos Aromas. No third-party artwork.',
        'rights': 'Project artwork distributed with Ateliê dos Aromas.',
        'role': 'Catalogue illustration. No transparency, frame animation, collision or world scale.',
        'format': 'WebP RGB',
        'width': TARGET_SIZE[0],
        'height': TARGET_SIZE[1],
        'assets': assets,
    }
    (OUTPUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(files)} illustrations, {sum(file.stat().st_size for file in files):,} bytes')


if __name__ == '__main__':
    main()
