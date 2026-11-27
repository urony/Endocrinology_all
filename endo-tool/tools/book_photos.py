"""Crop clinical photos from the track book into art_book/ (local only, ignored by Git).

Usage: python tools/book_photos.py "<path to the track book PDF>"
A file here with the same name as one in art/ replaces it at build time.
Without art_book/ the build falls back to the illustrations.
"""
import io, os, sys
import pymupdf
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "art_book")

# name: (page, extracted image index in whole-book order, crop box as fractions)
PICKS = {
    "find_exoph": (64, (0.292, 0.00, 0.576, 0.83)),
    "find_goiter": (67, (0.000, 0.35, 0.840, 1.00)),
    "find_moon": (93, (0.000, 0.00, 1.000, 0.89)),
    "find_pigment": (102, (0.000, 0.00, 0.442, 0.33)),
    "find_acro": (43, (0.000, 0.09, 0.495, 1.00)),
    "ph_gigant": (42, (0.000, 0.00, 1.000, 0.93)),
    "ph_xray": (37, (0.000, 0.00, 1.000, 1.00)),
    "ph_cretin": (75, (0.000, 0.00, 1.000, 0.82)),
    "ph_retina": (149, (0.000, 0.00, 1.000, 0.93)),
    "info_prlsize": (15, (0.000, 0.00, 1.000, 1.00)),
    "info_vfield": (22, (0.000, 0.00, 1.000, 1.00)),
    "info_adh": (25, (0.000, 0.00, 1.000, 1.00)),
    "anat_parathyroid": (120, (0.000, 0.00, 0.630, 1.00)),
}


def book_images(doc):
    """Same numbering as the contact sheets: unique images, smallest side >= 150."""
    seen, n = set(), 0
    for page in doc:
        for info in page.get_images(full=True):
            if info[0] in seen:
                continue
            seen.add(info[0])
            try:
                im = Image.open(io.BytesIO(doc.extract_image(info[0])["image"])).convert("RGB")
            except Exception:
                continue
            if min(im.size) < 150:
                continue
            n += 1
            yield n, im


def main(pdf):
    os.makedirs(OUT, exist_ok=True)
    wanted = {num: (name, box) for name, (num, box) in PICKS.items()}
    done = 0
    for n, im in book_images(pymupdf.open(pdf)):
        if n in wanted:
            name, (l, t, r, b) = wanted[n]
            w, h = im.size
            crop = im.crop((round(l * w), round(t * h), round(r * w), round(b * h)))
            if name == "anat_parathyroid":
                # pointer lines on the right side give the answer away: mirror the clean left half
                cw, ch = crop.size
                cx = round(cw * 0.495)
                half = crop.crop((0, 0, cx, ch))
                crop = Image.new("RGB", (cx * 2, ch), "white")
                crop.paste(half, (0, 0))
                crop.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (cx, 0))
            crop.thumbnail((1100, 1500) if name.startswith("info_") else (900, 900))
            crop.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=84)
            done += 1
    print("written", done, "of", len(PICKS), "files to art_book/")


if __name__ == "__main__":
    main(sys.argv[1])
