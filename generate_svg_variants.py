import os
import subprocess
from PIL import Image, ImageDraw

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BROWSER = CHROME if os.path.exists(CHROME) else EDGE

def render_svg_to_png(svg_path, out_png_path, size=1024):
    abs_svg = os.path.abspath(svg_path).replace("\\", "/")
    abs_png = os.path.abspath(out_png_path)
    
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
    tmp_html = os.path.abspath("temp_render.html")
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

print("Rendering candidate...")
im = render_svg_to_png("scratch_icon_candidate.svg", "cand.png", 1024)
bbox = im.getbbox()
print("Raw bounding box:", bbox)
width = bbox[2] - bbox[0]
height = bbox[3] - bbox[1]
print(f"Raw dimensions: {width}x{height}")

# We want the symbol to fill ~97% of 1024x1024 canvas.
# Target dimension on max side: 1024 * 0.97 = 993 pixels.
TARGET_SIZE = 993.0
scale = TARGET_SIZE / max(width, height)
print(f"Scale factor: {scale:.4f}")

# Desired center is (512, 512). Current center is:
curr_cx = (bbox[0] + bbox[2]) / 2.0
curr_cy = (bbox[1] + bbox[3]) / 2.0

dx = 512.0 - curr_cx * scale
dy = 512.0 - curr_cy * scale
print(f"Transform translate: ({dx:.2f}, {dy:.2f})")

# Let's write the scaled standalone SVG!
C_BOOK_FRONT_TOP = "#4ADE80"
C_BOOK_FRONT_BOT = "#16A34A"
C_BOOK_BACK_TOP = "#A7F3D0"
C_BOOK_BACK_BOT = "#4ADE80"
C_CHIP_TOP = "#4B5563"
C_CHIP_BOT = "#1F2933"
C_CHIP_RIM = "#6B7280"
C_D_TOP = "#D1FAE5"
C_D_BOT = "#4ADE80"
C_CURL_TOP = "#15803D"
C_CURL_BOT = "#14532D"
C_OUTLINE = "#1F2933"
STROKE = 66

standalone_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <!-- Gradients -->
    <linearGradient id="book-front-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="{C_BOOK_FRONT_TOP}" />
      <stop offset="100%" stop-color="{C_BOOK_FRONT_BOT}" />
    </linearGradient>

    <linearGradient id="book-back-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="{C_BOOK_BACK_TOP}" />
      <stop offset="100%" stop-color="{C_BOOK_BACK_BOT}" />
    </linearGradient>

    <linearGradient id="chip-body-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="{C_CHIP_TOP}" />
      <stop offset="100%" stop-color="{C_CHIP_BOT}" />
    </linearGradient>

    <linearGradient id="letter-d-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="{C_D_TOP}" />
      <stop offset="100%" stop-color="{C_D_BOT}" />
    </linearGradient>

    <linearGradient id="curl-wedge-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="{C_CURL_TOP}" />
      <stop offset="100%" stop-color="{C_CURL_BOT}" />
    </linearGradient>

    <linearGradient id="gloss-front-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.65" />
      <stop offset="85%" stop-color="#FFFFFF" stop-opacity="0.0" />
    </linearGradient>

    <linearGradient id="gloss-chip-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.0" />
    </linearGradient>
  </defs>

  <!-- Scaled and centered symbol with 97% canvas fill -->
  <g transform="translate({dx:.2f}, {dy:.2f}) scale({scale:.4f})">
    <!-- 1. Chip Pins (Chunky, behind chip body) -->
    <g id="chip-pins" fill="url(#chip-body-grad)" stroke="{C_OUTLINE}" stroke-width="{STROKE}" stroke-linejoin="round" stroke-linecap="round">
      <!-- Top Pins (2) -->
      <rect x="520" y="42" width="76" height="130" rx="36" />
      <rect x="730" y="42" width="76" height="130" rx="36" />

      <!-- Right Pins (4) -->
      <rect x="850" y="196" width="134" height="74" rx="36" />
      <rect x="850" y="336" width="134" height="74" rx="36" />
      <rect x="850" y="476" width="134" height="74" rx="36" />
      <rect x="850" y="616" width="134" height="74" rx="36" />

      <!-- Bottom Pins (2) -->
      <rect x="520" y="714" width="76" height="130" rx="36" />
      <rect x="730" y="714" width="76" height="130" rx="36" />
    </g>

    <!-- 2. Microchip Body -->
    <g id="chip-body">
      <!-- Chip Body with 66px bold outline -->
      <rect x="380" y="136" width="510" height="614" rx="84" fill="url(#chip-body-grad)" stroke="{C_OUTLINE}" stroke-width="{STROKE}" stroke-linejoin="round" />
      
      <!-- Chip Top Rim Light -->
      <path d="M 440 160 L 830 160" stroke="{C_CHIP_RIM}" stroke-width="7" stroke-linecap="round" opacity="0.85" />

      <!-- Chip Upper Gloss Highlight -->
      <rect x="404" y="152" width="462" height="160" rx="60" fill="url(#gloss-chip-grad)" pointer-events="none" />

      <!-- Bold Geometric Letter 'D' inside Chip -->
      <path id="letter-D" fill="url(#letter-d-grad)" stroke="{C_OUTLINE}" stroke-width="14" stroke-linejoin="round" fill-rule="evenodd" d="
        M 560 256
        L 680 256
        C 788 256, 846 328, 846 443
        C 846 558, 788 630, 680 630
        L 560 630
        Z
        M 636 338
        L 636 548
        L 676 548
        C 736 548, 772 506, 772 443
        C 772 380, 736 338, 676 338
        Z" />
    </g>

    <!-- 3. Book Back Cover (Behind Front Page, Overlapping Chip Left) -->
    <g id="book-back-cover">
      <rect x="42" y="270" width="340" height="530" rx="64" fill="url(#book-back-grad)" stroke="{C_OUTLINE}" stroke-width="{STROKE}" stroke-linejoin="round" />
      <path d="M 96 294 L 320 294" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.6" />
    </g>

    <!-- 4. Page Curl Wedge / Fold (Deep green shadow wedge giving tactile dimension) -->
    <path id="curl-wedge" fill="url(#curl-wedge-grad)" stroke="{C_OUTLINE}" stroke-width="{STROKE}" stroke-linejoin="round" stroke-linecap="round" d="
      M 310 820
      C 372 840, 448 830, 502 780
      C 482 710, 444 670, 396 662
      C 374 718, 342 776, 310 820
      Z" />

    <!-- 5. Book Front Page (Taller, overlapping Back Cover & Chip with turning swoosh) -->
    <g id="book-front-page">
      <path id="front-page-surface" fill="url(#book-front-grad)" stroke="{C_OUTLINE}" stroke-width="{STROKE}" stroke-linejoin="round" stroke-linecap="round" d="
        M 126 150
        C 126 94, 172 54, 230 54
        L 410 54
        C 468 54, 510 94, 510 150
        L 510 670
        C 510 710, 532 760, 560 804
        C 564 812, 560 822, 550 828
        C 518 842, 440 852, 350 820
        C 246 784, 126 730, 126 650
        Z" />

      <!-- Front Page Soft Gloss Highlight on Upper Third -->
      <path id="front-page-gloss" fill="url(#gloss-front-grad)" pointer-events="none" d="
        M 148 146
        C 148 106, 180 76, 226 76
        L 410 76
        C 456 76, 488 106, 488 146
        L 488 320
        C 416 360, 240 360, 148 310
        Z" />
    </g>
  </g>
</svg>
"""

with open("app/src/assets/brand/icon-standalone.svg", "w", encoding="utf-8") as f:
    f.write(standalone_svg)
with open("app/public/icon-standalone.svg", "w", encoding="utf-8") as f:
    f.write(standalone_svg)

print("Saved icon-standalone.svg")

# Also create icon-small.svg (Flat fills, extra-thick strokes, larger D, no gradients or highlights)
small_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <g transform="translate({dx:.2f}, {dy:.2f}) scale({scale:.4f})">
    <!-- 1. Chip Pins (Chunky, flat solid) -->
    <g id="chip-pins" fill="#374151" stroke="#0F172A" stroke-width="82" stroke-linejoin="round" stroke-linecap="round">
      <rect x="520" y="42" width="76" height="130" rx="36" />
      <rect x="730" y="42" width="76" height="130" rx="36" />
      <rect x="850" y="196" width="134" height="74" rx="36" />
      <rect x="850" y="336" width="134" height="74" rx="36" />
      <rect x="850" y="476" width="134" height="74" rx="36" />
      <rect x="850" y="616" width="134" height="74" rx="36" />
      <rect x="520" y="714" width="76" height="130" rx="36" />
      <rect x="730" y="714" width="76" height="130" rx="36" />
    </g>

    <!-- 2. Microchip Body (Flat slate) -->
    <g id="chip-body">
      <rect x="380" y="136" width="510" height="614" rx="84" fill="#1F2937" stroke="#0F172A" stroke-width="82" stroke-linejoin="round" />
      <!-- Extra Large Heavy D for small size legibility -->
      <path id="letter-D" fill="#4ADE80" stroke="#0F172A" stroke-width="18" stroke-linejoin="round" fill-rule="evenodd" d="
        M 545 236
        L 695 236
        C 810 236, 866 316, 866 443
        C 866 570, 810 650, 695 650
        L 545 650
        Z
        M 632 328
        L 632 558
        L 688 558
        C 752 558, 788 512, 788 443
        C 788 374, 752 328, 688 328
        Z" />
    </g>

    <!-- 3. Book Back Cover (Flat light emerald) -->
    <rect x="42" y="270" width="340" height="530" rx="64" fill="#6EE7B7" stroke="#0F172A" stroke-width="82" stroke-linejoin="round" />

    <!-- 4. Book Front Page (Flat solid vivid emerald) -->
    <path id="front-page-surface" fill="#16A34A" stroke="#0F172A" stroke-width="82" stroke-linejoin="round" stroke-linecap="round" d="
      M 126 150
      C 126 94, 172 54, 230 54
      L 410 54
      C 468 54, 510 94, 510 150
      L 510 670
      C 510 710, 532 760, 560 804
      C 564 812, 560 822, 550 828
      C 518 842, 440 852, 350 820
      C 246 784, 126 730, 126 650
      Z" />
  </g>
</svg>
"""

with open("app/src/assets/brand/icon-small.svg", "w", encoding="utf-8") as f:
    f.write(small_svg)
with open("app/public/favicon.svg", "w", encoding="utf-8") as f:
    f.write(small_svg)

print("Saved icon-small.svg and favicon.svg")

# Also create monochrome template icon for tray / menu bar
mono_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <g transform="translate({dx:.2f}, {dy:.2f}) scale({scale:.4f})">
    <g id="chip-pins" fill="currentColor" stroke="none">
      <rect x="520" y="42" width="76" height="130" rx="36" />
      <rect x="730" y="42" width="76" height="130" rx="36" />
      <rect x="850" y="196" width="134" height="74" rx="36" />
      <rect x="850" y="336" width="134" height="74" rx="36" />
      <rect x="850" y="476" width="134" height="74" rx="36" />
      <rect x="850" y="616" width="134" height="74" rx="36" />
      <rect x="520" y="714" width="76" height="130" rx="36" />
      <rect x="730" y="714" width="76" height="130" rx="36" />
    </g>
    <rect x="380" y="136" width="510" height="614" rx="84" fill="currentColor" />
    <path id="letter-D" fill="#FFFFFF" fill-rule="evenodd" d="
      M 560 256 L 680 256 C 788 256, 846 328, 846 443 C 846 558, 788 630, 680 630 L 560 630 Z
      M 636 338 L 636 548 L 676 548 C 736 548, 772 506, 772 443 C 772 380, 736 338, 676 338 Z" />
    <rect x="42" y="270" width="340" height="530" rx="64" fill="currentColor" />
    <path id="front-page" fill="currentColor" stroke="#FFFFFF" stroke-width="24" stroke-linejoin="round" d="
      M 126 150 C 126 94, 172 54, 230 54 L 410 54 C 468 54, 510 94, 510 150 L 510 670
      C 510 710, 532 760, 560 804 C 564 812, 560 822, 550 828 C 518 842, 440 852, 350 820
      C 246 784, 126 730, 126 650 Z" />
  </g>
</svg>
"""

with open("app/src/assets/brand/icon-monochrome.svg", "w", encoding="utf-8") as f:
    f.write(mono_svg)

print("Saved icon-monochrome.svg")
