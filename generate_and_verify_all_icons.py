import os
import subprocess
from PIL import Image, ImageDraw, ImageFilter

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BROWSER = CHROME if os.path.exists(CHROME) else EDGE

def render_svg(svg_path, out_png, size):
    abs_svg = os.path.abspath(svg_path).replace("\\", "/")
    abs_png = os.path.abspath(out_png)
    
    html = f"""<!DOCTYPE html>
<html>
<head>
<style>
  html, body {{
    margin: 0;
    padding: 0;
    width: {size}px;
    height: {size}px;
    background: transparent !important;
    overflow: hidden;
  }}
  img {{
    width: {size}px;
    height: {size}px;
    display: block;
  }}
</style>
</head>
<body>
<img src="file:///{abs_svg}">
</body>
</html>
"""
    tmp_html = os.path.abspath(f"temp_render_{size}.html")
    with open(tmp_html, "w", encoding="utf-8") as f:
        f.write(html)
    
    cmd = [
        BROWSER,
        "--headless",
        "--disable-gpu",
        "--hide-scrollbars",
        f"--screenshot={abs_png}",
        f"--window-size={size},{size}",
        "--default-background-color=00000000",
        "file:///" + tmp_html.replace("\\", "/")
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    if os.path.exists(tmp_html):
        os.remove(tmp_html)
    
    im = Image.open(abs_png).convert("RGBA")
    return im

print("--- 1. RENDERING MASTER 1024x1024 ---")
master_1024 = render_svg("app/src/assets/brand/icon-standalone.svg", "icon_1024_master.png", 1024)

# Measure bounding box and canvas fill
bbox = master_1024.getbbox()
print(f"Master 1024 Bounding Box: {bbox}")
w = bbox[2] - bbox[0]
h = bbox[3] - bbox[1]
print(f"Symbol dimensions: {w}x{h}")
fill_pct = (max(w, h) / 1024.0) * 100.0
print(f"Canvas fill percentage (max dimension): {fill_pct:.2f}% (Target: 96-98%)")

# Alpha channel verification
c_tl = master_1024.getpixel((0, 0))
c_tr = master_1024.getpixel((1023, 0))
c_bl = master_1024.getpixel((0, 1023))
c_br = master_1024.getpixel((1023, 1023))

print("Corner Alpha Values:")
print(f"  Top-Left (0,0): {c_tl} -> Alpha = {c_tl[3]}")
print(f"  Top-Right (1023,0): {c_tr} -> Alpha = {c_tr[3]}")
print(f"  Bottom-Left (0,1023): {c_bl} -> Alpha = {c_bl[3]}")
print(f"  Bottom-Right (1023,1023): {c_br} -> Alpha = {c_br[3]}")
assert c_tl[3] == 0 and c_tr[3] == 0 and c_bl[3] == 0 and c_br[3] == 0, "Corners are not transparent!"
print("ALPHA CHANNEL VERIFICATION PASSED: 100% Transparent Corners.")

# Ensure directories exist
png_dir = "app/src/assets/brand/png"
os.makedirs(png_dir, exist_ok=True)
tauri_icons_dir = "app/src-tauri/icons"
os.makedirs(tauri_icons_dir, exist_ok=True)

# Export all standalone sizes: 1024, 512, 256, 128, 64, 48, 32, 24, 16
sizes = [1024, 512, 256, 128, 64, 48, 32, 24, 16]
images_by_size = {}

for s in sizes:
    if s <= 32:
        # Optical small variant for crisp legibility
        im_s = render_svg("app/src/assets/brand/icon-small.svg", f"temp_{s}.png", s)
    elif s == 1024:
        im_s = master_1024
    else:
        # Downsample with high-quality Lanczos resampling
        im_s = master_1024.resize((s, s), Image.Resampling.LANCZOS)
    
    # Save to png folder
    out_p = os.path.join(png_dir, f"icon-standalone-{s}.png")
    im_s.save(out_p, "PNG")
    images_by_size[s] = im_s
    if os.path.exists(f"temp_{s}.png"):
        os.remove(f"temp_{s}.png")
    print(f"Generated {out_p} ({s}x{s})")

# Export public favicons and touch icons
images_by_size[16].save("app/public/favicon-16.png", "PNG")
images_by_size[32].save("app/public/favicon-32.png", "PNG")
images_by_size[32].save("app/public/favicon.png", "PNG")
images_by_size[256].resize((192, 192), Image.Resampling.LANCZOS).save("app/public/favicon-192.png", "PNG")
images_by_size[256].resize((180, 180), Image.Resampling.LANCZOS).save("app/public/apple-touch-icon.png", "PNG")
images_by_size[256].resize((180, 180), Image.Resampling.LANCZOS).save("app/src/assets/brand/apple-touch-icon.png", "PNG")

# Generate multi-size 32-bit RGBA ICO
ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
ico_frames = [images_by_size[sz[0]] for sz in ico_sizes]

ico_targets = [
    "app/src/assets/brand/app.ico",
    "app/src/assets/brand/favicon.ico",
    "app/public/favicon.ico",
    "app/src-tauri/icons/icon.ico",
    "app/src-tauri/icons/app.ico"
]

for ico_path in ico_targets:
    # Save ICO with all 7 sizes in 32-bit RGBA
    images_by_size[256].save(
        ico_path,
        format="ICO",
        sizes=ico_sizes,
        append_images=ico_frames[:-1]
    )
    print(f"Saved multi-resolution 32-bit RGBA ICO: {ico_path}")

# Update Tauri icons
images_by_size[32].save("app/src-tauri/icons/32x32.png", "PNG")
images_by_size[64].save("app/src-tauri/icons/64x64.png", "PNG")
images_by_size[128].save("app/src-tauri/icons/128x128.png", "PNG")
images_by_size[256].save("app/src-tauri/icons/128x128@2x.png", "PNG")
images_by_size[256].save("app/src-tauri/icons/icon-256.png", "PNG")
images_by_size[512].save("app/src-tauri/icons/icon.png", "PNG")

# Windows tiles in src-tauri
tile_map = {
    "Square30x30Logo.png": 30,
    "Square44x44Logo.png": 44,
    "Square71x71Logo.png": 71,
    "Square89x89Logo.png": 89,
    "Square107x107Logo.png": 107,
    "Square142x142Logo.png": 142,
    "Square150x150Logo.png": 150,
    "Square284x284Logo.png": 284,
    "Square310x310Logo.png": 310,
    "StoreLogo.png": 50,
}
for name, sz in tile_map.items():
    p = os.path.join(tauri_icons_dir, name)
    resized = master_1024.resize((sz, sz), Image.Resampling.LANCZOS)
    resized.save(p, "PNG")

print("Updated all Tauri icons.")

# --- 2. GENERATE SCREENSHOT PROOFS (LIGHT DESKTOP, DARK DESKTOP, COLORFUL WALLPAPER) ---
# Create 1200x800 desktop wallpaper canvases
W, H = 1280, 800

# 1. Light Desktop (macOS/Win11 style light silver-blue gradient)
light_bg = Image.new("RGBA", (W, H))
for y in range(H):
    r = int(241 + (228 - 241) * (y / H))
    g = int(245 + (232 - 245) * (y / H))
    b = int(249 + (238 - 249) * (y / H))
    for x in range(W):
        light_bg.putpixel((x, y), (r, g, b, 255))

# 2. Dark Desktop (Modern slate-indigo dark desktop wallpaper)
dark_bg = Image.new("RGBA", (W, H))
for y in range(H):
    r = int(15 + (10 - 15) * (y / H))
    g = int(23 + (15 - 23) * (y / H))
    b = int(42 + (26 - 42) * (y / H))
    for x in range(W):
        dark_bg.putpixel((x, y), (r, g, b, 255))

# 3. Colorful Wallpaper (Vibrant sunrise / purple-orange gradient)
color_bg = Image.new("RGBA", (W, H))
for y in range(H):
    t = y / H
    r = int(79 + (236 - 79) * t)
    g = int(70 + (72 - 70) * t)
    b = int(229 + (153 - 229) * t)
    for x in range(W):
        color_bg.putpixel((x, y), (r, g, b, 255))

def compose_desktop(bg, label):
    comp = bg.copy()
    draw = ImageDraw.Draw(comp)
    # Header banner
    draw.rectangle([0, 0, W, 50], fill=(0, 0, 0, 140))
    # Draw desktop icon grid (16, 32, 64, 128, 256)
    sizes_to_show = [256, 128, 64, 32, 16]
    start_x = 80
    y_center = 420
    
    cur_x = start_x
    for sz in sizes_to_show:
        icon_im = images_by_size[sz]
        icon_y = y_center - sz // 2
        comp.alpha_composite(icon_im, (cur_x, icon_y))
        cur_x += sz + 60
    
    # Taskbar at bottom
    tb_h = 56
    draw.rectangle([0, H - tb_h, W, H], fill=(20, 24, 33, 220))
    # Taskbar icon (40px)
    tb_icon = images_by_size[48].resize((36, 36), Image.Resampling.LANCZOS)
    comp.alpha_composite(tb_icon, (W // 2 - 18, H - tb_h + 10))
    # Active indicator under taskbar icon
    draw.rectangle([W // 2 - 8, H - 4, W // 2 + 8, H - 2], fill=(34, 197, 94, 255))
    return comp

proof_light = compose_desktop(light_bg, "Light Desktop Proof")
proof_dark = compose_desktop(dark_bg, "Dark Desktop Proof")
proof_color = compose_desktop(color_bg, "Colorful Wallpaper Proof")

proof_dir = r"C:\Users\Behrudin\.gemini\antigravity\brain\99310223-5306-4124-adc0-09873c674f39"
proof_light.save(os.path.join(proof_dir, "icon_proof_light_desktop.png"), "PNG")
proof_dark.save(os.path.join(proof_dir, "icon_proof_dark_desktop.png"), "PNG")
proof_color.save(os.path.join(proof_dir, "icon_proof_colorful_desktop.png"), "PNG")

# Also save a comprehensive comparison sheet
sheet = Image.new("RGBA", (1400, 1000), (248, 250, 252, 255))
draw_s = ImageDraw.Draw(sheet)
# Draw 3 background blocks
block_w = 420
block_h = 860
sheet.paste(proof_light.crop((40, 60, 40 + block_w, 60 + block_h)), (30, 80))
sheet.paste(proof_dark.crop((40, 60, 40 + block_w, 60 + block_h)), (480, 80))
sheet.paste(proof_color.crop((40, 60, 40 + block_w, 60 + block_h)), (930, 80))

sheet.save(os.path.join(proof_dir, "icon_proof_comparison_sheet.png"), "PNG")
print("Saved all screenshot proof artifacts to brain directory.")
if os.path.exists("icon_1024_master.png"):
    os.remove("icon_1024_master.png")
if os.path.exists("cand.png"):
    os.remove("cand.png")
