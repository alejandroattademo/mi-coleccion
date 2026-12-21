import cairocffi as cairo, glob, os
from PIL import Image
RES='/home/claude/apk/app/android/app/src/main/res'
BLUE=(0x23/255,0x40/255,0xd8/255); ORANGE=(1,0x6b/255,0x2c/255)
def disc(ctx,cx,cy,r):
    ctx.set_source_rgb(0.067,0.067,0.067); ctx.arc(cx,cy,r,0,6.2832); ctx.fill()
    ctx.set_source_rgba(1,1,1,.16); ctx.set_line_width(max(1,r*0.018))
    for k in (0.875,0.75,0.625,0.5): ctx.arc(cx,cy,r*k,0,6.2832); ctx.stroke()
    ctx.set_source_rgba(1,1,1,.38); ctx.set_line_width(r*0.065); ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.arc(cx,cy,r*0.9,-1.5708,-0.55); ctx.stroke()
    ctx.set_source_rgb(*ORANGE); ctx.arc(cx,cy,r*0.333,0,6.2832); ctx.fill()
    ctx.set_source_rgb(1,1,1); ctx.arc(cx,cy,r*0.055,0,6.2832); ctx.fill()
def render(path,w,h,bg,shape,rk):
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,h); c=cairo.Context(s)
    if bg:
        c.set_source_rgb(*BLUE)
        if shape=='full': c.paint()
        elif shape=='circle': c.arc(w/2,h/2,w/2,0,6.2832); c.fill()
        elif shape=='square':
            r=w*0.18; c.new_sub_path(); c.arc(w-r,r,r,-1.5708,0); c.arc(w-r,h-r,r,0,1.5708); c.arc(r,h-r,r,1.5708,3.1416); c.arc(r,r,r,3.1416,4.7124); c.close_path(); c.fill()
    disc(c,w/2,h/2,min(w,h)*rk)
    tmp=path+'.tmp.png'; s.write_to_png(tmp); Image.open(tmp).save(path); os.remove(tmp)
for f in glob.glob(RES+'/mipmap-*/ic_launcher_foreground.png'):
    w,h=Image.open(f).size; render(f,w,h,False,None,0.27)
for f in glob.glob(RES+'/mipmap-*/ic_launcher.png'):
    w,h=Image.open(f).size; render(f,w,h,True,'square',0.36)
for f in glob.glob(RES+'/mipmap-*/ic_launcher_round.png'):
    w,h=Image.open(f).size; render(f,w,h,True,'circle',0.36)
for f in glob.glob(RES+'/drawable*/splash.png'):
    w,h=Image.open(f).size; render(f,w,h,True,'full',0.16)
render('/home/claude/apk/tools/preview_icon.png',512,512,True,'circle',0.36)
print('ok')
