"""Genera i ritagli trasparenti head_<chiave>_cut.png da locandina.jpg e aggiorna js/heads.js.

Uso:
  py assets/src/make_heads.py
  py assets/src/make_heads.py --dry-run --out-dir <cartella_temporanea>
"""
from __future__ import annotations

import argparse
import base64
import json
import math
import statistics
from collections import deque
from pathlib import Path
from PIL import Image


def is_bg_color(r: int, g: int, b: int, mode: str, border_rgb: tuple[int, int, int]) -> bool:
    if mode == "green":
        if g > r + 14 and g > b + 14:
            return True
        if g > 110 and g > r + 8 and b < 110:
            return True
        return False
    if mode == "pastel_green":
        # Sfondi verde salvia/menta (righe 2-3 Fauni) + palme/stadio in ombra; evita pelle calda (r > g+12)
        if g >= r - 2 and g >= b + 4 and (g > 105 or (g > r + 4 and b > 60)):
            return True
        if g > r + 10 and g > b + 2:
            return True
        return False
    if mode == "red":
        if r > g + 32 and r > 105 and g < 95 and b < 130:
            return True
        if r > g + 25 and r > 85 and g < 70 and b < 95:
            return True
        return False
    if mode == "pastel_red_strict":
        # Come pastel_red ma per teste con pelle in ombra rossastra: lo sfondo rosa ha blu >= verde, la pelle no
        if g > 150 and b < 115 and r > 180:
            return False
        return r > g + 22 and r > 100 and b >= g - 3
    if mode == "pastel_red":
        # Sfondi rosa/corallo/salmone (righe 2-4 Calonno) + skyline/stadio; evita pelle calda (g - b > 20) e oro aureola (g > 155, b < 110)
        if g > 150 and b < 115 and r > 180:
            return False  # oro dell'aureola
        if r > g + 22 and r > 115 and (b >= g - 16):
            return True
        if r > g + 28 and r > 90 and g < 110 and b >= g - 12:
            return True
        return False
    # Fallback "auto": distanza colore dallo sfondo campionato sui bordi
    dr, dg, db = r - border_rgb[0], g - border_rgb[1], b - border_rgb[2]
    return (dr * dr + dg * dg + db * db) < 42 * 42


def is_fringe_color(r: int, g: int, b: int, mode: str) -> bool:
    if mode in ("green", "pastel_green"):
        return g > r + 4 and g > b + 2
    if mode == "pastel_red_strict":
        return r > g + 18 and r > 90 and b >= g - 2
    if mode in ("red", "pastel_red"):
        if g > 150 and b < 115 and r > 180:
            return False
        return r > g + 14 and r > 75 and b >= g - 14
    return False


def is_forced_cut(x: int, y: int, entry: dict) -> bool:
    neck_y = entry.get("neck_cut_y")
    if neck_y is not None and y >= neck_y:
        return True
    keep = entry.get("_keep_mask")
    if keep is not None and keep[x, y] == 0:
        return True
    for rx0, ry0, rx1, ry1 in entry.get("exclude_rects", []):
        if rx0 <= x < rx1 and ry0 <= y < ry1:
            return True
    for ln in entry.get("cut_lines", []):
        y0, y1 = ln["y0"], ln["y1"]
        if y >= y0 and y1 > y0:
            t = min(1.0, (y - y0) / (y1 - y0))
            lx = ln["x0"] + t * (ln["x1"] - ln["x0"])
            if ln["side"] == "left" and x < lx:
                return True
            if ln["side"] == "right" and x > lx:
                return True
    return False


def process_head(
    locandina: Image.Image,
    entry: dict,
    outline_r: float,
    aa_w: float,
    margin_px: int,
) -> tuple[Image.Image, dict]:
    x0, y0, x1, y1 = entry["crop"]
    crop = locandina.crop((x0, y0, x1, y1)).convert("RGBA")
    rot = float(entry.get("rotate_deg", 0))
    if rot != 0:
        crop = crop.rotate(rot, resample=Image.Resampling.BICUBIC, expand=True)

    w, h = crop.size
    px = crop.load()
    bg_mode = entry.get("bg_mode", "auto")

    # Poligono di contenimento opzionale (coordinate del crop): fuori = sfondo forzato.
    # Serve dove lo sfondo ha elementi scuri attaccati alla testa (palme, palazzi, felpe).
    entry = dict(entry)
    if entry.get("keep_poly"):
        from PIL import ImageDraw
        km = Image.new("L", (w, h), 0)
        ImageDraw.Draw(km).polygon([tuple(p) for p in entry["keep_poly"]], fill=255)
        entry["_keep_mask"] = km.load()

    # Campiona colore medio del bordo superiore per eventuale bg_mode == "auto"
    top_samples = [px[x, 0][:3] for x in range(0, w, max(1, w // 12))]
    border_rgb = (
        int(statistics.median(c[0] for c in top_samples)),
        int(statistics.median(c[1] for c in top_samples)),
        int(statistics.median(c[2] for c in top_samples)),
    )

    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    for y in range(h):
        for x in range(w):
            is_border = x == 0 or x == w - 1 or y == 0 or y == h - 1
            r, g, b, _ = px[x, y]
            if is_forced_cut(x, y, entry) or (is_border and is_bg_color(r, g, b, bg_mode, border_rgb)):
                bg[y][x] = True
                q.append((x, y))

    # Semi interni opzionali (es. sfondo rosa dentro l'aureola di Padre Calonno)
    for sx, sy in entry.get("seed_points", []):
        if 0 <= sx < w and 0 <= sy < h and not bg[sy][sx]:
            bg[sy][sx] = True
            q.append((sx, sy))

    dirs = ((1, 0), (-1, 0), (0, 1), (0, -1))
    while q:
        cx, cy = q.popleft()
        for dx, dy in dirs:
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                r, g, b, _ = px[nx, ny]
                lum = (r + g + b) / 3.0
                if lum > 46 and (is_forced_cut(nx, ny, entry) or is_bg_color(r, g, b, bg_mode, border_rgb)):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Erosione 1 px sugli aloni colorati adiacenti allo sfondo
    bg2 = [row[:] for row in bg]
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                if any(0 <= x + dx < w and 0 <= y + dy < h and bg[y + dy][x + dx] for dx, dy in dirs):
                    r, g, b, _ = px[x, y]
                    if is_fringe_color(r, g, b, bg_mode):
                        bg2[y][x] = True
    bg = bg2

    # Rimuove eventuali isole/puntini isolati (bordi riquadro o frammenti di felpa)
    vis = [[False] * w for _ in range(h)]
    comps: list[list[tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            if not bg[y][x] and not vis[y][x]:
                comp: list[tuple[int, int]] = []
                cq: deque[tuple[int, int]] = deque([(x, y)])
                vis[y][x] = True
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for dx, dy in dirs:
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            cq.append((nx, ny))
                comps.append(comp)
    if comps:
        max_len = max(len(c) for c in comps)
        min_keep = int(entry.get("min_component_px", max_len))
        for comp in comps:
            if len(comp) < min_keep:
                for cx, cy in comp:
                    bg[cy][cx] = True

    neck_extend = int(entry.get("neck_extend_px", 20))
    pad = int(math.ceil(outline_r + aa_w)) + margin_px + 4
    cw = w + pad * 2
    ch = h + pad * 2 + neck_extend
    base = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bpx = base.load()

    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b, _ = px[x, y]
                lum = (r + g + b) / 3.0
                if lum < 65:
                    v = max(14, min(45, int(lum)))
                    bpx[x + pad, y + pad] = (v, v, v, 255)
                else:
                    bpx[x + pad, y + pad] = (r, g, b, 255)

    # Prolungamento pulito del collo (colore pelle campionato + ombreggiatura morbida, senza ripetere righe)
    neck_y = int(entry.get("neck_cut_y", h))
    sample_y0 = max(0, neck_y - 12)
    sample_y1 = max(sample_y0 + 1, neck_y - 2)
    neck_xs: list[int] = []
    skin_samples: list[tuple[int, int, int]] = []
    for sy in range(sample_y0, min(h, sample_y1)):
        row_xs = [x for x in range(w) if not bg[sy][x]]
        if row_xs:
            neck_xs.extend(row_xs)
            for sx in row_xs:
                r, g, b, _ = bpx[sx + pad, sy + pad]
                lum = (r + g + b) / 3.0
                if lum > 95 and r > b + 15:
                    skin_samples.append((r, g, b))

    if neck_extend > 0 and neck_xs and skin_samples:
        # Limiti orizzontali del collo sulla fascia inferiore reale
        bottom_xs = [x for x in range(w) if neck_y - 2 >= 0 and not bg[neck_y - 2][x]]
        nx_min = min(bottom_xs) if bottom_xs else min(neck_xs)
        nx_max = max(bottom_xs) if bottom_xs else max(neck_xs)
        # Colore pelle mediano + ombra morbida sul lato posteriore del collo
        sr = int(statistics.median(c[0] for c in skin_samples))
        sg = int(statistics.median(c[1] for c in skin_samples))
        sb = int(statistics.median(c[2] for c in skin_samples))
        facing = int(entry.get("head_facing", 1))
        neck_span = max(1, nx_max - nx_min)

        for dy in range(neck_extend):
            yy = neck_y - 3 + dy
            # Sfuma dolcemente nei primi 5 px con il collo reale per giunzione morbida
            blend = min(1.0, (dy + 1) / 5.0)
            for xx in range(nx_min, nx_max + 1):
                u = (xx - nx_min) / neck_span  # 0=sx, 1=dx
                # Lato in ombra opposto allo sguardo
                shade_u = (1.0 - u) if facing >= 0 else u
                shade = 1.0 - 0.10 * (shade_u ** 1.8)
                nr = max(0, min(255, int(sr * shade)))
                ng = max(0, min(255, int(sg * shade)))
                nb = max(0, min(255, int(sb * shade)))
                if dy < 5 and bpx[xx + pad, yy + pad][3] > 128:
                    or_, og, ob, _ = bpx[xx + pad, yy + pad]
                    nr = int(or_ * (1.0 - blend) + nr * blend)
                    ng = int(og * (1.0 - blend) + ng * blend)
                    nb = int(ob * (1.0 - blend) + nb * blend)
                bpx[xx + pad, yy + pad] = (nr, ng, nb, 255)

    outline_r = float(entry.get("outline_radius", outline_r))
    # Ripristino opzionale dell'arco superiore dell'aureola (coperto dalla scritta PADRE CALONNO nel poster)
    halo = entry.get("halo_arc")
    if halo:
        from PIL import ImageDraw
        hd = ImageDraw.Draw(base)
        hx0, hy0, hx1, hy1 = [v + pad for v in halo["box"]]
        # Disegna l'arco dorato dell'aureola inclinata tramite campioni lungo l'ellisse ruotata
        cx_h = (hx0 + hx1) / 2.0
        cy_h = (hy0 + hy1) / 2.0
        rx_h = (hx1 - hx0) / 2.0
        ry_h = (hy1 - hy0) / 2.0
        ang_r = math.radians(float(halo.get("tilt_deg", -14)))
        cos_a, sin_a = math.cos(ang_r), math.sin(ang_r)
        a0 = float(halo.get("start_deg", 225))
        a1 = float(halo.get("end_deg", 320))
        thick = float(halo.get("width", 5.5))
        pts = []
        steps = 40
        for i in range(steps + 1):
            th = math.radians(a0 + (a1 - a0) * (i / steps))
            ex = rx_h * math.cos(th)
            ey = ry_h * math.sin(th)
            px_h = cx_h + ex * cos_a - ey * sin_a
            py_h = cy_h + ex * sin_a + ey * cos_a
            pts.append((px_h, py_h))
        hd.line(pts, fill=(242, 198, 52, 255), width=int(round(thick)), joint="curve")

    # Mascherina medica chirurgica opzionale (es. SSTIGER) disegnata a 2x supersampling per tratto fumetto pulito
    mask_cfg = entry.get("medical_mask")
    if mask_cfg:
        from PIL import ImageDraw
        s = 2
        overlay = Image.new("RGBA", (cw * s, ch * s), (0, 0, 0, 0))
        md = ImageDraw.Draw(overlay)
        def pt(x, y):
            return ((x + pad) * s, (y + pad) * s)
        # Elastico bianco che gira dietro l'orecchio sinistro
        ear_top = pt(*mask_cfg["ear_top"])
        ear_bot = pt(*mask_cfg["ear_bot"])
        m_tl = pt(*mask_cfg["top_left"])
        m_bl = pt(*mask_cfg["bot_left"])
        # Contorno elastico + bianco interno
        for col, w_l in [((17, 17, 17, 255), 7), ((242, 248, 255, 255), 3)]:
            md.line([m_tl, ear_top], fill=col, width=w_l)
            md.line([m_bl, ear_bot], fill=col, width=w_l)
        # Sagoma mascherina chirurgica 3/4 (ponte nasale -> guance -> mento)
        poly = [pt(*p) for p in mask_cfg["poly"]]
        md.polygon(poly, fill=(134, 214, 248, 255))
        # Ombreggiatura leggera opaca sul lato sinistro del viso (niente trasparenza sul sorriso sotto)
        shade_poly = [pt(*p) for p in mask_cfg["shade_poly"]]
        md.polygon(shade_poly, fill=(104, 190, 232, 255))
        # Bordo superiore bianco morbido (ferretto nasale)
        top_edge = [pt(*p) for p in mask_cfg["poly"][:3]]
        md.line(top_edge, fill=(230, 248, 255, 235), width=6)
        # 3 pieghe orizzontali da mascherina chirurgica
        for pleat in mask_cfg.get("pleats", []):
            ppts = [pt(*p) for p in pleat]
            md.line(ppts, fill=(58, 145, 192, 220), width=3)
        # Contorno fumetto #111 attorno alla mascherina
        md.polygon(poly, outline=(17, 17, 17, 255), width=5)
        overlay_ds = overlay.resize((cw, ch), Image.Resampling.LANCZOS)
        base = Image.alpha_composite(base, overlay_ds)
        bpx = base.load()

    pre_scale = float(entry.get("pre_scale", 1.0))
    if pre_scale != 1.0:
        nw = max(1, int(round(cw * pre_scale)))
        nh = max(1, int(round(ch * pre_scale)))
        base = base.resize((nw, nh), Image.Resampling.LANCZOS)
        cw, ch = nw, nh
        bpx = base.load()

    # Campo distanza per contorno #111 con anti-alias morbido
    alpha_mask = [[bpx[x, y][3] > 128 for x in range(cw)] for y in range(ch)]
    out = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    opx = out.load()
    rad_i = int(math.ceil(outline_r + aa_w))
    min_x, max_x, min_y, max_y = cw, 0, ch, 0

    for y in range(ch):
        for x in range(cw):
            if alpha_mask[y][x]:
                opx[x, y] = bpx[x, y]
                if x < min_x: min_x = x
                if x > max_x: max_x = x
                if y < min_y: min_y = y
                if y > max_y: max_y = y
            else:
                min_d2 = 999.0
                y_lo = max(0, y - rad_i)
                y_hi = min(ch - 1, y + rad_i)
                x_lo = max(0, x - rad_i)
                x_hi = min(cw - 1, x + rad_i)
                for ny in range(y_lo, y_hi + 1):
                    dy2 = (ny - y) * (ny - y)
                    row = alpha_mask[ny]
                    for nx in range(x_lo, x_hi + 1):
                        if row[nx]:
                            d2 = (nx - x) * (nx - x) + dy2
                            if d2 < min_d2:
                                min_d2 = d2
                d = math.sqrt(min_d2)
                if d <= outline_r + aa_w:
                    a = 255 if d <= outline_r else int(round(255.0 * (1.0 - (d - outline_r) / aa_w)))
                    if a > 0:
                        opx[x, y] = (17, 17, 17, a)
                        if x < min_x: min_x = x
                        if x > max_x: max_x = x
                        if y < min_y: min_y = y
                        if y > max_y: max_y = y

    cx0 = max(0, min_x - margin_px)
    cy0 = max(0, min_y - margin_px)
    cx1 = min(cw, max_x + 1 + margin_px)
    cy1 = min(ch, max_y + 1 + margin_px)
    final = out.crop((cx0, cy0, cx1, cy1))

    # Stima iniziale di headAxisDeg, chinU (baricentro del cranio, NON mento) e chinV
    fw, fh = final.size
    fpx = final.load()
    skull_y_limit = int(fh * 0.70)
    sum_x = 0
    cnt = 0
    semi_aa = 0
    for y in range(fh):
        for x in range(fw):
            a = fpx[x, y][3]
            if 0 < a < 255:
                semi_aa += 1
            if y < skull_y_limit and a > 128:
                sum_x += x
                cnt += 1

    chin_u = round((sum_x / cnt) / fw, 3) if cnt else 0.5
    # Il mento si trova tipicamente subito sopra la zona collo (~77% dell'altezza con collo esteso)
    chin_v = round(max(0.65, min(0.84, (neck_y - 16 - (cy0 - pad)) / fh)), 3)
    meta = {
        "size": f"{fw}x{fh}",
        "semi_aa": semi_aa,
        "headAxisDeg": 0.0,
        "chinU": chin_u,
        "chinV": chin_v,
    }
    return final, meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Genera ritagli teste e js/heads.js da locandina.jpg")
    parser.add_argument("--config", default="heads.json", help="Percorso config JSON (relativo ad assets/src)")
    parser.add_argument("--out-dir", default=None, help="Cartella output PNG (default: assets/src)")
    parser.add_argument("--dry-run", action="store_true", help="Non aggiorna js/heads.js")
    args = parser.parse_args()

    src_dir = Path(__file__).resolve().parent
    cfg_path = Path(args.config)
    if not cfg_path.is_absolute():
        cfg_path = src_dir / cfg_path
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))

    loc_path = src_dir / cfg["source"]
    locandina = Image.open(loc_path)
    out_dir = Path(args.out_dir) if args.out_dir else src_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    outline_r = float(cfg.get("outline_radius", 4.5))
    aa_w = float(cfg.get("aa_width", 1.2))
    margin_px = int(cfg.get("margin_px", 4))

    b64_map: dict[str, str] = {}
    print("Stime INIZIALI per ROSTER (da rifinire a occhio in gioco; per 3/4 partire da headAxisDeg=0):")
    for entry in cfg["heads"]:
        key = entry["key"]
        custom_png = entry.get("custom_png")
        if custom_png:
            custom_path = src_dir / custom_png
            im_c = Image.open(custom_path).convert("RGBA")
            max_w = int(entry.get("max_width", 148))
            if im_c.width > max_w:
                nh = max(1, int(round(im_c.height * (max_w / im_c.width))))
                im_c = im_c.resize((max_w, nh), Image.Resampling.LANCZOS)
            import io
            buf = io.BytesIO()
            im_c.save(buf, format="PNG", optimize=True)
            b64_map[key] = base64.b64encode(buf.getvalue()).decode("ascii")
            print(f"  {key:12s} -> {im_c.width}x{im_c.height} (custom_png: {custom_png}, {len(buf.getvalue())//1024} KB)")
            continue
        img, meta = process_head(locandina, entry, outline_r, aa_w, margin_px)
        out_png = out_dir / f"head_{key}_cut.png"
        img.save(out_png, format="PNG")
        b64_map[key] = base64.b64encode(out_png.read_bytes()).decode("ascii")
        print(
            f"  {key:12s} -> {meta['size']} (AA={meta['semi_aa']}) | "
            f"headAxisDeg: {meta['headAxisDeg']}, chinU: {meta['chinU']}, chinV: {meta['chinV']}"
        )

    if not args.dry_run:
        js_path = src_dir.parent.parent / "js" / "heads.js"
        lines = [
            "// Generato da assets/src/make_heads.py (locandina.jpg -> head_*_cut.png, collo prolungato, contorno #111 AA)",
            "window.QF = window.QF || {};",
            "QF.HEAD_SRC = {",
        ]
        items = list(b64_map.items())
        for idx, (k, b64) in enumerate(items):
            comma = "," if idx < len(items) - 1 else ""
            lines.append(f"  {k}: 'data:image/png;base64,{b64}'{comma}")
        lines.append("};")
        js_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"Aggiornato {js_path}")


if __name__ == "__main__":
    main()
