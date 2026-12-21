"""Run with python3 and fonttools[woff]. The game's original font stays untouched."""
from pathlib import Path
from math import hypot
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.svgLib.path import parse_path

ROOT = Path(__file__).resolve().parent
# A 470 × 720 drawing grid. Clockwise outer contours, counterclockwise holes.
digits = [
'M0 165V555Q0 720 165 720H334L470 584V165Q470 0 305 0H165Q0 0 0 165Z M130 175Q130 116 189 116H281Q340 116 340 175V535L271 604H189Q130 604 130 545Z',
'M38 562L210 720H332V116H462V0H46V116H196V548L108 475Z',
'M0 0V143Q0 237 100 302L305 435Q340 458 340 505V545Q340 604 281 604H189Q130 604 130 545V496H0V555Q0 720 165 720H305Q470 720 470 555V495Q470 393 378 332L164 192Q130 170 130 116H470V0Z',
'M0 165V213H130V175Q130 116 189 116H281Q340 116 340 175V243Q340 307 271 307H165V419H267Q332 419 332 482V545Q332 604 273 604H189Q130 604 130 545V518H0V555Q0 720 165 720H297Q462 720 462 555V485Q462 394 391 365Q470 332 470 241V165Q470 0 305 0H165Q0 0 0 165Z',
'M0 162V278L209 720H348L138 278H279V438H407V278H478V162H407V0H279V162Z',
'M0 165V206H130V175Q130 116 189 116H281Q340 116 340 175V281Q340 340 281 340H14V720H454V604H144V456H305Q470 456 470 291V165Q470 0 305 0H165Q0 0 0 165Z',
'M0 165V525Q0 720 203 720H419L372 604H211Q130 604 130 517V443Q158 464 219 464H305Q470 464 470 299V165Q470 0 305 0H165Q0 0 0 165Z M130 175Q130 116 189 116H281Q340 116 340 175V289Q340 348 281 348H189Q130 348 130 289Z',
'M0 604V720H470V598L218 0H73L329 604Z',
'M0 165V244Q0 328 74 364Q9 399 9 478V555Q9 720 174 720H296Q461 720 461 555V478Q461 399 396 364Q470 328 470 244V165Q470 0 305 0H165Q0 0 0 165Z M130 175Q130 116 189 116H281Q340 116 340 175V249Q340 308 281 308H189Q130 308 130 249Z M139 477Q139 418 198 418H272Q331 418 331 477V545Q331 604 272 604H198Q139 604 139 545Z',
None,
]
# Match the corner cut in zero on the title and driver initials.
caps = {
'P': (545,'M0 0V720H409L545 584V390Q545 215 370 215H143V0Z M143 343H337Q402 343 402 408V530L340 592H143Z'),
'R': (575,'M0 0V720H409L545 584V410Q545 284 429 251L575 0H412L279 232H143V0Z M143 358H337Q402 358 402 423V530L340 592H143Z'),
'G': (610,'M0 201V519Q0 720 201 720H474L610 584V502H467V530L405 592H223Q143 592 143 512V208Q143 128 223 128H391Q467 128 467 208V268H300V390H610V201Q610 0 409 0H201Q0 0 0 201Z'),
'B': (570,'M0 0V720H408L544 584V485Q544 396 479 366Q570 332 570 238V173Q570 0 397 0Z M143 124H360Q427 124 427 191V238Q427 303 360 303H143Z M143 422H341Q404 422 404 485V533L341 596H143Z'),
}

def add_weight(glyph, amount):
    """Offset the straight edges and their quadratic control polygons together."""
    points = glyph.coordinates
    start = 0
    for end in glyph.endPtsOfContours:
        ring = list(points[start:end+1])
        normals = []
        for (x,y),(u,v) in zip(ring,ring[1:]+ring[:1]):
            length = hypot(u-x,v-y)
            normals.append(((y-v)/length,(u-x)/length))
        for i, (x,y) in enumerate(ring):
            a,b = normals[i-1]
            c,d = normals[i]
            distance = amount / (1+a*c+b*d)
            points[start+i] = round(x+(a+c)*distance),round(y+(b+d)*distance)
        start = end+1

def fixed_spacing(f, tab):
    """Keep letter kerning. Use the tabular figures' spacing even without CSS."""
    for lookup in f['GPOS'].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            if sub.Format == 1:
                for left, pairs in zip(sub.Coverage.glyphs, sub.PairSet):
                    for pair in pairs.PairValueRecord:
                        if left in tab or pair.SecondGlyph in tab:
                            pair.Value1.XAdvance = 0
            else:
                for classes in (sub.ClassDef1.classDefs,sub.ClassDef2.classDefs):
                    for name, alternate in tab.items():
                        classes[name] = classes.get(alternate,0)

def build(cut, weight):
    f = TTFont(ROOT.parent / 'fonts/SpearsSans.woff2')
    instantiateVariableFont(f, {'wght': weight}, inplace=True)
    cmap = f.getBestCmap()
    gs = f['GSUB'].table
    def substitutions(tag):
        feature = next(r.Feature for r in gs.FeatureList.FeatureRecord if r.FeatureTag == tag)
        return gs.LookupList.Lookup[feature.LookupListIndex[0]].SubTable[0].mapping
    tab, case = substitutions('tnum'), substitutions('case')
    fixed_spacing(f,tab)
    width, scale, lean = {'A':(550,.94,0),'B':(664,1.08,.19),'C':(624,1,0)}[cut]
    drawings = {}
    def draw(char, advance, path, sx=1, dx=0, sy=1, dy=0):
        n = cmap[ord(char)]
        for name in {n,tab.get(n,n),case.get(n,n)}:
            drawings[name] = (advance,path,sx,dx,sy,dy)
    for i, path in enumerate(digits):
        if cut == 'C' and i != 1:
            name = cmap[ord(str(i))]
            drawings[name] = drawings[tab[name]] = (width,tab[name],1,0,1,0)
            continue
        x = (width-86)/470
        if i == 9:
            draw('9',width,digits[6],-x,width-43,-1,720)
        else:
            draw(str(i),width,path,x,43)
    if cut != 'C':
        for char,(w,path) in caps.items():
            draw(char,round((w+120)*scale),path,scale,60*scale)
    draw('−',552,'M46 300V420H506V300Z')
    draw('+',552,'M46 300V420H216V590H336V420H506V300H336V130H216V300Z')
    dot = 'M50 0V166H174L216 124V0Z'
    draw('.',266,dot)
    draw(':',266,'M50 112V278H174L216 236V112Z M50 442V608H174L216 566V442Z')
    source = f.getGlyphSet()
    replacements = {}
    for name in f.getGlyphOrder():
        advance = f['hmtx'][name][0]
        new, path, sx, dx, sy, dy = drawings.get(name,(round(advance*scale),name,scale,0,1,0))
        if cut=='C' and name not in drawings:
            continue
        pen = TTGlyphPen(None)
        target = TransformPen(pen,(sx,0,lean*sy,sy,dx+lean*(dy-360),dy))
        if ' ' in path:
            parse_path(path,target)
        else:
            recording = DecomposingRecordingPen(source)
            source[path].draw(recording)
            recording.replay(target)
        glyph = pen.glyph()
        if ' ' in path:
            add_weight(glyph, 6 if weight == 700 else -4)
        replacements[name] = (glyph,new)
    for name,(glyph,advance) in replacements.items():
        f['glyf'][name] = glyph
        glyph.recalcBounds(f['glyf'])
        f['hmtx'][name] = (advance,glyph.xMin)
    family = 'RBGP Study '+cut
    style = 'Bold' if weight==700 else 'SemiBold'
    ps = family.replace(' ','')+'-'+style
    for key in [1,2,3,4,5,6,16,17]:
        f['name'].removeNames(nameID=key)
    for key,val in {1:family if weight==700 else family+' '+style,2:'Bold' if weight==700 else 'Regular',3:'0.100;RBGP;'+ps,4:family+' '+style,
                    5:'Version 0.100',6:ps,16:family,17:style}.items():
        f['name'].setName(val,key,3,1,1033)
    if weight == 700:
        f['head'].macStyle |= 1
        f['OS/2'].fsSelection = (f['OS/2'].fsSelection & ~64) | 32
    f['post'].italicAngle = -10.76 if lean else 0
    f['hhea'].caretSlopeRise = 1000
    f['hhea'].caretSlopeRun = round(lean*1000)
    f['head'].fontRevision = .1
    f['OS/2'].usWeightClass = weight
    f['OS/2'].recalcAvgCharWidth(f)
    del f['STAT']
    f.flavor='woff2'
    f.save(ROOT / f'{cut}-{weight}.woff2')

def export_hud():
    """Keep just the instrument labels, driver codes and timing characters."""
    from fontTools.subset import Subsetter
    for source, target, text in [
        ('A-600', 'Timing-SemiBold', '0123456789./:+−–ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz '),
        ('A-700', 'Timing-Bold', '0123456789 /ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'),
        ('B-700', 'Wide-Bold', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'),
    ]:
        font = TTFont(ROOT / f'{source}.woff2', recalcTimestamp=False)
        subset = Subsetter()
        subset.populate(text=text)
        subset.subset(font)
        font.save(ROOT.parent / 'fonts' / f'Sprint{target}.woff2')


if __name__ == '__main__':
    for cut in 'ABC':
        for weight in (600,700):
            build(cut,weight)
    export_hud()
