"""Render the layered Celeste study from the supplied bare-hand JPEG.
Run with Python, Pillow, NumPy and FFmpeg: python scripts/media/celeste-flight.py scripts/media/celeste-bare-hand.jpg
"""
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

W, H, FPS = 1290, 860, 30
ROOT = Path('public')
plate = ImageOps.fit(Image.open(sys.argv[1]).convert('RGB'), (W, H))
# Warm the original studio white without flattening the hand photography.
plate = Image.fromarray((np.asarray(plate) * [0.981, 0.951, 0.912]).astype('uint8'))

def ease(x):
    x = np.clip(x, 0, 1)
    return x*x*(3-2*x)

def phase(t, start, stop):
    return float(np.clip((t-start)/(stop-start), 0, 1))

def paint(draw, vertices, faces, colors, skip=None):
    triangles = vertices[faces]
    keep = triangles[:, :, 0].max(1) >= 0
    keep &= triangles[:, :, 0].min(1) < W
    keep &= triangles[:, :, 1].max(1) >= 0
    keep &= triangles[:, :, 1].min(1) < H
    if skip is not None:
        keep &= ~skip
    indices = np.flatnonzero(keep)
    order = indices[np.argsort(triangles[indices, :, 2].mean(1))]
    xy = triangles[:, :, :2].astype(int).reshape(-1, faces.shape[1]*2).tolist()
    rgb = colors.clip(0,255).astype('uint8').tolist()
    for i in order:
        draw.polygon(xy[i], fill=tuple(rgb[i]))

def grid_faces(rows, cols):
    indices = np.arange(rows*cols).reshape(rows,cols)
    return np.stack([indices[:-1,:-1],indices[1:,:-1],indices[1:,1:],indices[:-1,1:]],-1).reshape(-1,4)

def normals(vertices, faces):
    a,b,c = vertices[faces[:,:3]].transpose(1,0,2)
    n = np.cross(b-a,c-a)
    return n / np.maximum(np.linalg.norm(n,axis=1,keepdims=True), 1e-7)

u,v = np.meshgrid(np.linspace(0,1,108), np.linspace(-1,1,37), indexing='ij')
cloth_faces = grid_faces(*u.shape)

def cloth(draw,t):
    travel = phase(t,1.5,3.5)
    settle = ease(phase(t,3.35,4.5))
    # A travelling fold follows the leading edge. Its amplitude decays as the silk lands.
    turn = 1.25*travel
    air_x = 1570-1570*travel+735*u
    air_y = -230 + 1080*travel - 555*u + 130*np.sin(u*6 + turn*3)
    end_x = -330 + 825*u
    end_y = 730 - 209*u + 30*np.sin(u*6)
    flutter = (1-.82*settle)
    twist = 1.03*np.sin(u*8-travel*6)*(1-settle)+.36*settle
    width = (104+60*np.sin(np.pi*u))*(1-settle*.83*u**5)
    folds = (25*np.sin(v*7.9+u*5+turn*2)+9*np.sin(v*16-u*11))*flutter
    x = (1-settle)*air_x+settle*end_x + 33*v*np.sin(u*7+turn)*(1-settle)
    y = (1-settle)*air_y+settle*end_y + width*v*np.cos(twist)+folds*np.sin(twist)
    z = 80*np.sin(u*9-turn*5)*(1-settle)+width*v*np.sin(twist)+folds+35*np.sin(u*6)
    mesh = np.stack([x,y,z],-1).reshape(-1,3)
    n = normals(mesh,cloth_faces)
    diffuse = np.abs(n @ np.array([-.29,-.35,.89]))
    stripe = np.abs(n @ np.array([.34,-.26,.90]))**10
    rim = np.abs(n @ np.array([.64,.18,.74]))**19
    color = np.array([24,4,11])+diffuse[:,None]*[59,15,25]+stripe[:,None]*[85,33,47]+rim[:,None]*[37,14,17]
    paint(draw,mesh,cloth_faces,color)

def torus(radius,tube):
    a,b=np.meshgrid(np.linspace(0,2*np.pi,88),np.linspace(0,2*np.pi,20),indexing='ij')
    return np.stack([(radius+tube*np.cos(b))*np.cos(a),(radius+tube*np.cos(b))*np.sin(a),tube*np.sin(b)],-1).reshape(-1,3),grid_faces(*a.shape)

band,band_faces = torus(1,.105)
angles=np.linspace(0,2*np.pi,12,endpoint=False)
# Crown, girdle and pavilion, normal to the shank at its top.
gem=np.concatenate([
    np.stack([r*np.cos(angles),np.full(12,y),r*np.sin(angles)],axis=-1)
    for r,y in [(.28,1.58),(.45,1.37),(.035,1.02)]
])
gem_faces=[]
for row in range(2):
    for i in range(12):
        a=row*12+i;b=row*12+(i+1)%12
        gem_faces.extend([(a,b,a+12),(b,b+12,a+12)])
gem=np.vstack([gem,[0,1.59,0]])
gem_faces=np.array(gem_faces+[(36,i,(i+1)%12) for i in range(12)])

def rotate(x,y,z):
    c,s=math.cos,math.sin
    return np.array([[c(z),-s(z),0],[s(z),c(z),0],[0,0,1]]) @ np.array([[c(y),0,s(y)],[0,1,0],[-s(y),0,c(y)]]) @ np.array([[1,0,0],[0,c(x),-s(x)],[0,s(x),c(x)]])

def bezier(p,points):
    return sum(w*np.array(a) for w,a in zip([(1-p)**3,3*p*(1-p)**2,3*p*p*(1-p),p**3],points))

def ring(draw,t):
    flight=ease(phase(t,4.5,6.08))
    slide=ease(phase(t,6.08,6.5))
    finish=ease(phase(t,5.42,6.13))
    center=bezier(flight,[(1370,365),(1150,88),(965,468),(859,596)])
    center += slide*np.array([-26,-60])
    # The band tilts into the finger's axis; the crown remains on the visible side.
    rotation=rotate(1.23+(1-finish)*2.1*math.sin(flight*5), .10+(1-finish)*(2.9+flight*7.4), -.38+(1-finish)*4.6)
    scale=21+12*math.sin(math.pi*flight)**2-4*slide
    def transform(mesh):
        p=mesh@rotation.T
        perspective=1+p[:,2]*.07*(1-finish)
        p[:,:2] *= (scale*perspective)[:,None]
        p[:,:2] += center
        return p
    mesh=transform(band)
    n=normals(mesh,band_faces)
    light=np.abs(n @ np.array([-.58,-.32,.75]))**4
    sheen=np.abs(n @ np.array([.74,-.28,.61]))**17
    metal=np.array([62,30,12])+light[:,None]*[129,86,37]+sheen[:,None]*[100,98,81]
    contact=phase(t,6.04,6.32)
    hide=(mesh[band_faces,2].mean(1)<-(1-contact)*scale) & (contact>0)
    paint(draw,mesh,band_faces,metal,hide)
    mesh=transform(gem*np.array([.84,1,1.08]))
    n=normals(mesh,gem_faces)
    glint=np.abs(n @ np.array([math.sin(t*2)*.55,-.47,.76]))**3
    facet=(np.arange(len(gem_faces))*13%17)/17
    tones=105+116*glint+46*facet
    paint(draw,mesh,gem_faces,tones[:,None]*[1,.99,.95])

film = ROOT/'films/celeste-flight.mp4'
encoder=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(film)],stdin=subprocess.PIPE)
with encoder.stdin as pipe:
    for frame in range(FPS*8):
        t=frame/FPS
        image=plate.copy()
        draw=ImageDraw.Draw(image)
        if t>=1.5:
            cloth(draw,t)
        if t>=4.5:
            ring(draw,t)
        push=ease(phase(t,6.5,8))*.085
        if push:
            cw,ch=W/(1+push),H/(1+push)
            x,y=(W-cw)*.69,(H-ch)*.61
            image=image.resize((W,H),Image.Resampling.LANCZOS,box=(x,y,x+cw,y+ch))
        pipe.write(image.tobytes())
if encoder.wait():
    raise SystemExit('Film encoding failed')
plate.save(ROOT/'images/celeste-flight-start.webp',quality=92)
image.save(ROOT/'images/celeste-flight-final.webp',quality=92)
