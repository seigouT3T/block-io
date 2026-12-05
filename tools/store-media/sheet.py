import sys, glob
from PIL import Image, ImageDraw
out, cols, *pats = sys.argv[1:]
fs=[f for p in pats for f in sorted(glob.glob(p))]
W,H=200,435
ims=[Image.open(f).resize((W,H)) for f in fs]
cols=int(cols); rows=(len(ims)+cols-1)//cols
o=Image.new('RGB',(cols*(W+6),rows*(H+22)),'white'); d=ImageDraw.Draw(o)
for i,(f,im) in enumerate(zip(fs,ims)):
  x,y=(i%cols)*(W+6),(i//cols)*(H+22); o.paste(im,(x,y+20)); d.text((x+2,y+3),f.split('/')[-1],fill='black')
o.save(out)
