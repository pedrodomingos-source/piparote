# Gera os ícones da app (só biblioteca padrão).
import zlib, struct
def png(n, path):
    S = 3
    def at(x, y):
        d = lambda cx, cy: ((x-cx)**2+(y-cy)**2)**.5
        if d(.67,.31) < .085: return (255,255,255)
        r = d(.43,.57)
        if r < .10: return (244,205,170)
        if r < .17: return (255,201,60)
        if r < .235: return (214,48,49)
        if r < .27: return (244,241,228)
        if abs(d(.5,.5)-.40) < .008: return (110,175,140)
        return (31,122,77)
    rows = b''
    for j in range(n):
        row = b'\0'
        for i in range(n):
            c = [at((i+(a+.5)/S)/n, (j+(b+.5)/S)/n) for a in range(S) for b in range(S)]
            row += bytes(sum(p[k] for p in c)//len(c) for k in range(3))
        rows += row
    ch = lambda t, d: struct.pack('>I', len(d))+t+d+struct.pack('>I', zlib.crc32(t+d))
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+ch(b'IDAT',zlib.compress(rows,9))+ch(b'IEND',b''))
for n in (192, 512): png(n, f'piparote/icons/icon-{n}.png')
