"""Fit the glove and the two rubber moulds in the same wheel coordinates (mm)."""
import numpy as np

def ramp(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def shoulder(p):
    # A narrower shoulder above the grip lets the index close over it.
    # Apply the same displacement to the load-bearing surface and glove.
    x,y,z=p.T
    u=ramp(0,20,y)*ramp(53,33,y)*ramp(112,133,abs(z))*ramp(155,139,abs(z))
    return 4.9*u*ramp(-29,-11,x)*ramp(14,1,x)*np.sign(z)

def seat(points):
    p=points.copy()
    x,y,z=p.T
    # Scoop the ridge under the web. Fade out before the carbon and switch housings.
    reach=ramp(60,76,abs(z))*ramp(139,112,abs(z))*ramp(7,-14,x)
    pocket=reach*ramp(-20,8,y)*ramp(42,22,y)
    x+=5.6*pocket
    y-=6.4*pocket
    z-=shoulder(p)
    return p

def grasp(p,rest,head,reach,wrap=1):
    x,y,z=rest.T
    q=p.copy()
    # Oppose the first ray about the basal joint. Roll the distal pad about
    # the proximal phalanx, releasing the roll as it leaves the rest.
    for pivot,axis,angle,weight in [
        (head[1],[1,0,0],-3.5,ramp(146,100,z)*ramp(-14,11,y)),
        (head[3],head[3]-head[2],7,ramp(121,86,z)*ramp(-6,12,y))]:
        a=np.array(axis)/np.linalg.norm(axis)
        theta=np.deg2rad(angle)*(1-reach)*weight*ramp(5,-14,x)
        u=q-pivot
        lateral=np.cross(a,u)
        q+=lateral*np.sin(theta[:,None])+np.cross(a,lateral)*(1-np.cos(theta[:,None]))
    # The space between index and thumb slopes toward the palm.
    web=np.exp(-((z-123)/17)**2)*ramp(-13,25,y)*ramp(-66,-34,x)*ramp(2,-21,x)
    q[:,1]-=14.5*web
    # Wrap the heel in a single continuous arc from the wrist to the pad.
    turn=ramp(-18,-49,x)*ramp(-103,-55,x)*ramp(176,124,z)*ramp(30,-26,y)
    q[:,2]-=(1+19*wrap)*turn
    q[:,0]-=5*wrap*turn
    # Broaden the base and flatten the pad against the grip.
    root=ramp(-13,-36,x)*ramp(-67,-40,x)*ramp(133,104,z)*ramp(77,94,z)
    q[:,1]-=4*wrap*root*ramp(21,-2,y)
    q[:,2]-=3*wrap*root*ramp(18,1,y)
    q[:,0]-=2.8*ramp(107,82,z)*ramp(-5,6,y)*ramp(2,-14,x)*(1-reach)
    base=ramp(-19,-38,x)*ramp(-66,-41,x)*ramp(145,116,z)*ramp(85,106,z)
    q[:,2]-=wrap*8*base*np.exp(-((y+1)/17)**2)
    q[:,1]-=4.2*np.exp(-((z-97)/12)**2)*ramp(9,29,y)*ramp(-10,-30,x)
    q[:,0]-=3*ramp(105,88,z)*ramp(3,-14,x)*ramp(-10,1,y)*(1-reach)
    # Blend the thenar eminence into the wrist instead of leaving a shelf.
    heel=ramp(-24,-45,x)*ramp(-98,-61,x)*ramp(154,113,z)
    q[:,2]+=wrap*heel*(6*np.exp(-((y+16)/13)**2)-8*np.exp(-((y+37)/12)**2))
    # Model the dorsal ridges along the four metacarpals. Each tendon
    # converges towards its own knuckle and fades before the wrist.
    back=ramp(139,158,z)*ramp(-76,-46,x)*ramp(25,2,x)
    ridge=np.zeros_like(x)
    for i in (4,8,12,16):
        a,b=head[i],head[i+1]
        u=np.clip((x-a[0])/(b[0]-a[0]),0,1)
        lateral=y-(a[1]+u*(b[1]-a[1]))
        ridge+=np.exp(-(lateral/5.2)**2)*(.95+1.85*u**3)
    q[:,2]+=back*(ridge-5.2)
    # Cup the heel around the grip, leaving the controls clear.
    q[:,2]-=wrap*5.5*ramp(-27,-49,x)*ramp(-102,-62,x)*ramp(150,112,z)*ramp(0,-22,y)
    # Open the web towards the index, with the distal cushion resting
    # on the inward face of the moulding. Keep the roller side fixed.
    dorsal=ramp(-13,-32,x)*ramp(-78,-42,x)
    bridge=dorsal*ramp(157,127,z)*ramp(94,115,z)*ramp(-4,22,y)
    q[:,2]-=6.5*bridge
    q[:,1]-=4.1*bridge
    q[:,2]-=wrap*4.8*dorsal*ramp(139,111,z)*ramp(-48,-27,y)*ramp(20,0,y)
    q[:,2]-=shoulder(q)
    return q
