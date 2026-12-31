# Makes the font files of the app from the one file with every weight.
# Its letters are made of pieces that lie over each other, and Android draws the edge twice there: here the pieces become one.
#   pip install fonttools skia-pathops && python tool/font.py
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.varLib.instancer import instantiateVariableFont

here = Path(__file__).parent
for weight in (400, 500, 600, 700, 800):
    font = instantiateVariableFont(TTFont(here / 'BalooBhaijaan2.ttf'), {'wght': weight})
    removeOverlaps(font)
    font['OS/2'].usWeightClass = weight
    font.save(here.parent / 'fonts' / f'Baloo-{weight}.ttf')
