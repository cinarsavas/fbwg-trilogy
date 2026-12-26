# original icon medallions + title crop
import math
from PIL import Image,ImageDraw,ImageFilter
A=OUT+'/assets/'
N=256
def frame(atlas,name):
    im=Image.open(A+'atlasses/'+atlas+'.png').convert('RGBA')
    r=[x for x in json.load(open(A+'atlasses/'+atlas+'.json'))['frames'] if x['filename']==name][0]['frame']
    return im.crop((r['x'],r['y'],r['x']+r['w'],r['y']+r['h']))
def clean(im):
    al=im.getchannel('A').point(lambda v:0 if v<14 else v); im.putalpha(al); return im
def snow(fill,hi,lo):   # Ice shipped without a menu icon: same thick ink line, flat fill, offset shadow
    import random; rnd=random.Random(5); S=4; m=128*S; seg=[]
    for i in range(6):
        q=i*math.pi/3+math.pi/6+rnd.uniform(-.03,.03); L=(77+rnd.uniform(-3,3))*S; ca,sa=math.cos(q),math.sin(q)
        seg.append(((m,m),(m+L*ca,m+L*sa),17))
        for w in(-1,1):
            u=(46+rnd.uniform(-2,2))*S; v=q+w*.86; k=(26+rnd.uniform(-2,2))*S
            seg.append(((m+u*ca,m+u*sa),(m+u*ca+k*math.cos(v),m+u*sa+k*math.sin(v)),14))
    def lay(col,grow,dx=0,dy=0):
        im=Image.new('RGBA',(256*S,)*2); d=ImageDraw.Draw(im)
        for (x0,y0),(x1,y1),w in seg:
            w=(w+grow)*S; d.line((x0+dx*S,y0+dy*S,x1+dx*S,y1+dy*S),fill=col,width=int(w))
            for x,y in((x0,y0),(x1,y1)): d.ellipse((x+dx*S-w/2,y+dy*S-w/2,x+dx*S+w/2,y+dy*S+w/2),fill=col)
        return im
    out=lay((255,255,255,64),9,5,6)
    ink=lay((0,0,0,255),9); 
    if fill is None:
        hole=lay((0,0,0,255),0).getchannel('A'); al=ink.getchannel('A'); al.paste(0,(0,0),hole); ink.putalpha(al); out.alpha_composite(ink)
    else:
        out.alpha_composite(ink); body=lay(lo,0); mid=lay(fill,-3,-1.2,-1.2); top=lay(hi,-10,-2.4,-2.4)
        out.alpha_composite(body); out.alpha_composite(mid); out.alpha_composite(top)
    return out.resize((256,256),Image.LANCZOS)
ice=[snow(None,None,None),snow((96,196,250,255),(176,228,255,255),(52,150,214,255)),snow((84,180,232,255),(160,214,242,255),(44,136,196,255))]
at=Image.new('RGBA',(N*3+4,N*3)); fr=[{"filename":"_default0000","frame":{"x":N*3+1,"y":1,"w":2,"h":2},"rotated":False,"trimmed":False,"spriteSourceSize":{"x":0,"y":0,"w":2,"h":2},"sourceSize":{"w":2,"h":2}}]
for y,k in enumerate(('forest','light','ice')):
    for x in range(3):
        im=ice[x] if k=='ice' else clean(frame(f'Temples/{k}/TempleAssets',f'Icon000{x}'))
        at.paste(im,(x*N,y*N)); fr.append({"filename":f"{k}Icon000{x}","frame":{"x":x*N,"y":y*N,"w":N,"h":N},"rotated":False,"trimmed":False,"spriteSourceSize":{"x":0,"y":0,"w":N,"h":N},"sourceSize":{"w":N,"h":N}})
at.save(A+'atlasses/TempleIcons.png'); json.dump({"frames":fr,"meta":{"image":"TempleIcons.png","size":{"w":N*3+4,"h":N*3},"scale":"1"}},open(A+'atlasses/TempleIcons.json','w'))
# pieces of the game's own popups for the online screens
os.makedirs(OUT+'/ui',exist_ok=True)
for at_,n,o in(('PopupAssets','PopupBackground0000','board'),('MenuAssets','StoneButton0000','stone'),('MenuAssets','StoneButton0001','stone_down'),('PopupAssets','DeviceItemRenderer0000','slab'),('PopupAssets','TickIcon0000','tick')): frame(at_,n).save(f'{OUT}/ui/{o}.png')
for w,o in(('fire','fb'),('water','wg')):
    c=Image.new('RGBA',(130,200)); c.alpha_composite(frame('CharAssets',w+'_legs_idle0000').crop((0,0,130,172)),(0,0)); c.alpha_composite(frame('CharAssets',w+'_head_idle0000'),(0,5)); c.crop(c.getbbox()).save(f'{OUT}/ui/{o}.png')
for n in('LoaderBar0000','LoaderHolder0000'): frame('PreloaderAssets',n).save(f'{OUT}/ui/{n[:-4]}.png')
t=Image.open(A+'images/GameNameForest.png').convert('RGBA'); t.crop((0,0,860,125)).save(A+'images/GameNameElements.png')
# app icon: half fire / half water drop, original
def drop(sz):
    q=8; im=Image.new('RGBA',(256*4,256*4)); d=ImageDraw.Draw(im)
    d.rounded_rectangle((0,0,1023,1023),200,fill=(38,32,26,255)); d.rounded_rectangle((40,40,983,983),170,fill=(92,76,44,255)); d.rounded_rectangle((72,72,951,951),150,fill=(52,43,30,255))
    def shape(cx,sx,col,hi):
        pts=[]
        for i in range(61):
            t=i/60*2*math.pi; r0=170; x=math.sin(t); y=-math.cos(t); u=(1-math.cos(t))/2
            pts.append((cx+sx*r0*x*(.25+.75*u)**1,620+ (y*r0 if y>0 else y*r0*1.9)))
        d.polygon(pts,fill=col,outline=(20,16,12,255),width=18); d.ellipse((cx-70,600,cx+20,690),fill=hi)
    shape(345,1,(240,84,30,255),(255,206,70,255)); shape(680,1,(64,170,240,255),(200,240,255,255))
    return im.resize((sz,sz),Image.LANCZOS)
drop(256).save('/home/claude/w/app/icon.png'); drop(256).save('/home/claude/w/app/icon.ico',sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
