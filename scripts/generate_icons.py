"""
Generate crisp, anti-aliased Anchor PNG icons (16, 32, 48, 128px) using Python stdlib only.
"""
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS_DIR = os.path.join(ROOT, "icons")


def write_png(path, width, height, rgba_bytes):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def dist_segment(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    c1 = vx * wx + vy * wy
    if c1 <= 0:
        return math.hypot(px - ax, py - ay)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - bx, py - by)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def sample_pixel(u, v):
    # u, v in [0, 1]
    # Rounded square mask
    r = 0.22
    cx = max(r, min(1.0 - r, u))
    cy = max(r, min(1.0 - r, v))
    edge_dist = math.hypot(u - cx, v - cy) - r
    # Inset slightly
    pad = 0.045
    bx = max(pad + r, min(1.0 - pad - r, u))
    by = max(pad + r, min(1.0 - pad - r, v))
    box_dist = math.hypot(u - bx, v - by) - r
    if box_dist > 0.0:
        return (0, 0, 0, 0)

    # Dark obsidian gradient background
    bg_r = int(28 - 10 * v)
    bg_g = int(31 - 11 * v)
    bg_b = int(39 - 13 * v)

    # Subtle amber border ring
    if box_dist > -0.025:
        bg_r = int(bg_r * 0.6 + 224 * 0.4)
        bg_g = int(bg_g * 0.6 + 164 * 0.4)
        bg_b = int(bg_b * 0.6 + 88 * 0.4)

    # Anchor glyph in normalized coords
    stroke = 0.036
    # Ring at top
    d_ring = abs(math.hypot(u - 0.50, v - 0.27) - 0.082)
    # Vertical shaft
    d_shaft = dist_segment(u, v, 0.50, 0.35, 0.50, 0.77)
    # Crossbar
    d_bar = dist_segment(u, v, 0.34, 0.45, 0.66, 0.45)
    # Bottom U-arc (semicircle centered at (0.5, 0.59) radius 0.21, bottom half v >= 0.58)
    ang = math.atan2(v - 0.57, u - 0.50)
    if 0.08 <= ang <= math.pi - 0.08:
        d_arc = abs(math.hypot(u - 0.50, v - 0.57) - 0.23)
    else:
        d_left_tip = math.hypot(u - (0.50 - 0.23 * math.cos(0.08)), v - (0.57 + 0.23 * math.sin(0.08)))
        d_right_tip = math.hypot(u - (0.50 + 0.23 * math.cos(0.08)), v - (0.57 + 0.23 * math.sin(0.08)))
        d_arc = min(d_left_tip, d_right_tip)

    d = min(d_ring, d_shaft, d_bar, d_arc)
    if d <= stroke:
        # Warm amber gradient
        ar = int(242 - 24 * v)
        ag = int(186 - 38 * v)
        ab = int(112 - 36 * v)
        return (ar, ag, ab, 255)

    return (bg_r, bg_g, bg_b, 255)


def render_icon(size):
    ss = 4  # 4x4 supersampling for crisp edges
    buf = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            tr = tg = tb = ta = 0
            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) / ss) / size
                    v = (y + (sy + 0.5) / ss) / size
                    r, g, b, a = sample_pixel(u, v)
                    tr += r * a
                    tg += g * a
                    tb += b * a
                    ta += a
            samples = ss * ss
            avg_a = ta / samples
            idx = (y * size + x) * 4
            if avg_a > 0:
                buf[idx] = min(255, int(round(tr / ta)))
                buf[idx + 1] = min(255, int(round(tg / ta)))
                buf[idx + 2] = min(255, int(round(tb / ta)))
                buf[idx + 3] = min(255, int(round(avg_a)))
            else:
                buf[idx : idx + 4] = b"\x00\x00\x00\x00"
    return bytes(buf)


def main():
    os.makedirs(ICONS_DIR, exist_ok=True)
    for sz in (16, 32, 48, 128):
        out = os.path.join(ICONS_DIR, f"icon-{sz}.png")
        write_png(out, sz, sz, render_icon(sz))
        print(f"Generated {out}")


if __name__ == "__main__":
    main()
