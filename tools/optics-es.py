# Optional Linux smoke test of the production GLSL helpers on surfaceless
# Mesa. This is OpenGL ES, not a substitute for the game's browser test.
from ctypes import *
import json, struct, subprocess, os
from pathlib import Path
os.environ.setdefault('EGL_PLATFORM','surfaceless')
data=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('optics-bench.mjs')),'--es']))
source=('#version 300 es\nprecision highp float;\nout vec4 result;\n'+data['shader']+'''
void main(){
    float z=(gl_FragCoord.x-128.)*.001;
    float y=.795+(gl_FragCoord.y-64.5)*.001;
    float a=binocularPost(vec3(.96,y,z));
    vec3 seal=shield(vec3(1.),vec2(0.),vec3(0.),vec2(0.,(gl_FragCoord.y-64.5)*.012));
    result=vec4(a,seal.y,0.,1.);
}
''').encode()
rows=struct.pack('=644f',*data['rows'])

E=CDLL('libEGL.so.1')
G=CDLL('libGLESv2.so.2')
P=c_void_p
def ptr(f,*args):
    f.restype=P
    v=f(*args)
    assert v,hex(E.eglGetError())
    return P(v)
def a(*args):return (c_int*len(args))(*args)
d=ptr(E.eglGetDisplay,0)
assert E.eglInitialize(d,None,None),hex(E.eglGetError())
config=P(); count=c_int()
assert E.eglChooseConfig(d,a(0x3033,1,0x3040,64,0x3024,8,0x3023,8,0x3022,8,0x3038),byref(config),1,byref(count)) and count.value
s=ptr(E.eglCreatePbufferSurface,d,config,a(0x3057,256,0x3056,128,0x3038))
c=ptr(E.eglCreateContext,d,config,None,a(0x3098,3,0x3038))
assert E.eglMakeCurrent(d,s,s,c)
G.glGetString.restype=c_char_p
print(G.glGetString(0x1F01),G.glGetString(0x1F02))
p=G.glCreateProgram()
status=c_int();buf=create_string_buffer(8192)
for stage,src in [(0x8B31,b'#version 300 es\nvoid main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'),(0x8B30,source)]:
    shader=G.glCreateShader(stage)
    G.glShaderSource(shader,1,byref(c_char_p(src)),None)
    G.glCompileShader(shader);G.glGetShaderiv(shader,0x8B81,byref(status))
    G.glGetShaderInfoLog(shader,8192,None,buf)
    assert status.value,buf.value
    G.glAttachShader(p,shader)
G.glLinkProgram(p);G.glGetProgramiv(p,0x8B82,byref(status));G.glGetProgramInfoLog(p,8192,None,buf)
assert status.value,buf.value
G.glUseProgram(p)
loc=G.glGetUniformLocation(p,b'postRows[0]')
assert loc>=0
G.glUniform4fv(loc,161,rows)
G.glViewport(0,0,256,128);G.glDrawArrays(4,0,3)
out=(c_ubyte*(256*128*4))()
G.glReadPixels(0,0,256,128,0x1908,0x1401,out)
assert G.glGetError()==0
red=lambda x,y:out[4*(256*y+x)]
green=lambda x,y:out[4*(256*y+x)+1]
print('post',[red(i,64) for i in (63,96,127,128,159,191)],'visor',[green(128,i) for i in (0,64,127)])
assert [red(i,64) for i in (63,96,127,128,159,191)]==[0,128,0,0,128,0]
assert green(128,0)<5 and green(128,64)>245 and green(128,127)<5
print('PASS')
