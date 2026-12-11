"""Generate the required Roku icon/splash PNGs without fonts or image dependencies."""
import math
import struct
import zlib

SIZES = {'icon-fhd.png': (540,405), 'icon-hd.png': (290,218),
         'splash-hd.png': (1280,720), 'splash-sd.png': (720,480), 'splash-fhd.png': (1920,1080)}

def png(width, height):
    pixels = bytearray(bytes((7,29,66)) * width * height)
    cx, cy = width / 2, height / 2
    radius = min(width,height) * .26
    stroke = max(2, int(radius * .045))
    white, teal = bytes((236,255,255)), bytes((114,233,223))
    def dot(x,y,color):
        for yy in range(max(0,int(y)-stroke),min(height,int(y)+stroke+1)):
            for xx in range(max(0,int(x)-stroke),min(width,int(x)+stroke+1)):
                if (xx-x)**2 + (yy-y)**2 <= stroke**2:
                    pos = (yy*width+xx)*3
                    pixels[pos:pos+3] = color
    for step in range(720):
        theta = step * math.pi / 360
        dot(cx + radius*math.cos(theta), cy + radius*math.sin(theta), white)
    for seam in range(3):
        angle = seam * 2 * math.pi / 3 - math.pi / 2
        end = (cx + radius*math.cos(angle),cy + radius*math.sin(angle))
        bend = (cx + radius*.7*math.cos(angle+.9),cy + radius*.7*math.sin(angle+.9))
        for step in range(180):
            t = step / 179
            x = (1-t)**2*cx + 2*(1-t)*t*bend[0] + t*t*end[0]
            y = (1-t)**2*cy + 2*(1-t)*t*bend[1] + t*t*end[1]
            dot(x,y,teal)
    raw = b''.join(b'\x00'+pixels[y*width*3:(y+1)*width*3] for y in range(height))
    def chunk(kind,data):
        return struct.pack('!I',len(data))+kind+data+struct.pack('!I',zlib.crc32(kind+data)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',width,height,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')

def image_assets():
    return {'images/'+name:png(*size) for name,size in SIZES.items()}
