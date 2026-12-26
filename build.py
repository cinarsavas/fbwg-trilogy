import pickle,re,shutil,os,json
R=pickle.load(open('/home/claude/w/mods.pkl','rb'))
OUT='/home/claude/w/app/game'; X='/home/claude/x/'
shutil.rmtree(OUT,ignore_errors=True); os.makedirs(OUT)
s=open(X+'forest/fireboy-and-watergirl-forest-temple.min.js',encoding='utf8').read()
def sub(a,b,n=1):
    global s
    c=s.count(a); assert c==n,(c,a[:120]); s=s.replace(a,b)
# Slider: Light/Ice revision (Forest shipped an older one and has no sliders)
cut=lambda m:m[:m.index('}.call(this)')]
sub(cut(R['forest']['States/Level/Devices/Slider']),cut(R['light']['States/Level/Devices/Slider']))
# drop ad/branding libs
sub('define("h5branding",','define("h5branding_off",'); sub('define("h5ads",','define("h5ads_off",')
# engine hooks
sub('k=new g.Game(i)','FB.install(_),k=new g.Game(i),FB.onGame(k)')
sub('console.log=function(a){return function(){}}()','0')
i=s.index('define("States/Level/Level"'); j=s.index('}(Phaser.State)})}.call(this)',i)
assert s[j-2:j]==',m',s[j-9:j]; s=s[:j-1]+'FB.patchLevel(m),m'+s[j:]
# AdManager.showAd -> straight through
i=s.index('d.prototype.showAd=function(a,b){'); s=s[:i]+'d.prototype.showAd=function(a,b){return a&&a();'+s[i+len('d.prototype.showAd=function(a,b){'):]
sub('!this.game.config.devSkipAds)return this.provider','!1)return this.provider')
# input comes from the tick-sampled buttons
a=s.index('"wg"===this.id?(this.up=this.game.input.keyboard.addKey('); e=s.index('Phaser.Keyboard.RIGHT))',a)+len('Phaser.Keyboard.RIGHT))')
s=s[:a]+'(this.up=FB.btn[this.id].up,this.left=FB.btn[this.id].left,this.right=FB.btn[this.id].right)'+s[e:]
# desktop keyboard always
sub('b?a.settings=JSON.parse(b):','b?(a.settings=JSON.parse(b),a.settings.controls="keyboard"):')
# virtual 900-high screen
sub('k.width<d||k.height<c?k.camera.scale.set(Math.min(k.width/d,k.height/c)):k.camera.scale.set(1,1)','k.camera.scale.set(FB.viewScale(k.width,k.height))')
sub('(this.game.width<b||this.game.height<a)&&this.game.camera.scale.set(Math.min(this.game.width/b,this.game.height/a))','this.game.camera.scale.set(FB.viewScale(this.game.width,this.game.height))')
# camera zoom
m=re.search(r'h\*this\.game\.physics\.box2d\.mpx\(e\.width\)>this\.game\.realWidth&&\(.*?,null!=this\.userScale',s); assert m
s=s[:m.start()]+'h=FB.cameraScale(this,b),null!=this.userScale'+s[m.end():]
m=re.search(r'this\.minScale=(\w)=Math\.min\(\.9\*this\.game\.realWidth/this\.game\.level\.size\.width,\.9\*this\.game\.realHeight/this\.game\.level\.size\.height\)',s); assert m
s=s[:m.start()]+f'this.minScale={m[1]}=FB.cameraScale(this,{{x:0,y:1e4}})'+s[m.end():]
sub('this.icon_distance=256,','this.icon_distance=200,')
sub('c=this.backgroundImages[a.data.id],this.currentBkg!==c)','c=this.game&&this.backgroundImages[a.data.id],c&&this.currentBkg!==c)')
sub('this.image.filters=[c,d,f]','this.image.filters=FB.keep=[c,d,f]')
sub('d.drawRect(0,0,k.realWidth,k.realHeight)','d.drawRect(-4,-4,Math.max(k.width,window.innerWidth)+8,Math.max(k.height,window.innerHeight)+8)')
sub('Math.min(30,36/Math.max(1,k.resolution))','30*FB.viewScale(k.width,k.height)')
# multi temple start
sub('this.game.progress.get("temples")[0].levels[0].played?(this.game.state.add("levelMenu",c),this.game.state.start("levelMenu",!0,!1,this.game.progress.get("temples")[0])):(this.game.state.add("menu",e),this.game.state.start("menu"))','this.game.state.start("menu")')
m=re.search(r'return this\.game\.progress\.get\("temples"\)\[0\]\.levels\[0\]\.played\|\|\(.*?\),this\.templeData=a',s); assert m,1
s=s[:m.start()]+'return this.templeData=a'+s[m.end():]
# no store links; per-level diamond analytics removed
sub('k.getStoreObjects=function(){','k.getStoreObjects=function(){return[];')
i=s.index('this.game.diamondProgress.setDiamondProgress'); a=s.rindex('try{',0,i); e=s.index('Could not send event for Lagged")}',i)+len('Could not send event for Lagged")}')
print('cut',s[a:a+60],'...',s[e-60:e+40]); s=s[:a]+s[e:]
sub('locale=function(a){return this.dict[a]||','locale=function(a){return this.dict[a]||this.supported.en[a]||')
open(OUT+'/game.js','w',encoding='utf8').write(s)
# assets: forest is the superset, then per-temple files
for g in('light','ice','forest'):
    shutil.copytree(X+g+'/assets',OUT+'/assets',dirs_exist_ok=True); shutil.copytree(X+g+'/data',OUT+'/data',dirs_exist_ok=True)
shutil.copy(X+'light/data/tutorials/levels/light_01.json',OUT+'/data/tutorials/levels/light_01.json')
shutil.copy(X+'ice/data/tutorials/levels/light_01.json',OUT+'/data/tutorials/levels/light_01_ice.json')
for n,g in enumerate(('forest','light','ice')):
    p=f'{OUT}/data/{g}/temple.json'; t=json.load(open(p)); t['index']=n
    for l in t['levels']:
        if g=='ice' and l['filename'].endswith('light_01.json'): l['filename']='tutorials/levels/light_01_ice.json'
        assert os.path.exists(f"{OUT}/data/{l['filename']}"),l
    json.dump(t,open(p,'w'))
for junk in('images/stores/steam.png','images/branding','icon.jpeg','css','styles'):
    q=f'{OUT}/assets/{junk}'; shutil.rmtree(q,ignore_errors=True) if os.path.isdir(q) else None
json.dump({"id":"fbwg3","type":"multi","assets":["forest","light","ice"],"temples":["forest","light","ice"],"title":"Fireboy & Watergirl"},open(OUT+'/game.json','w'))
shutil.copy(X+'forest/bower_components/requirejs/require.js',OUT+'/require.js')
for f in('engine.js','net.js','ui.js','index.html','ui.css'): shutil.copy('/home/claude/w/src/'+f,OUT)
shutil.copy('/home/claude/w/app/node_modules/peerjs/dist/peerjs.min.js',OUT)
exec(open('/home/claude/w/art.py').read())
print('built',len(s))
