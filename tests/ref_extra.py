"""Spacetime Spaghetti — test suite, part 2b (Python): lens fields at random points over the whole slider ranges,
compared with astropy, lenstronomy and a direct integration of the 3-D density of the NFW halo."""
import warnings; warnings.filterwarnings('ignore')
import logging; logging.disable(logging.WARNING)
import json,numpy as np
from astropy.cosmology import FlatLambdaCDM
from scipy.integrate import quad
from lenstronomy.LensModel.lens_model import LensModel
C=FlatLambdaCDM(H0=67.4,Om0=.315,Tcmb0=0); W=np.radians(1/3600)
err={}
def e(k,a,b): err.setdefault(k,[]).append(abs(a/b-1))
G=6.6743e-11;c=299792458.;Ms=1.98841e30;kpc=3.0856775814913673e19
def ell(e_):
    q=1-abs(e_);phi=0 if e_>0 else np.pi/2;f=(1-q)/(1+q);return f*np.cos(2*phi),f*np.sin(2*phi)
for r in json.load(open('out/random_lenses.json')):
    z1,z2=r['cs']['zl'],r['cs']['zs'];DL=C.angular_diameter_distance(z1).to_value('kpc');DS=C.angular_diameter_distance(z2).to_value('kpc');DLS=C.angular_diameter_distance(z1,z2).to_value('kpc')
    e('D_L',r['cs']['DL']*1e3,DL);e('D_LS',r['cs']['DLS']*1e3,DLS)
    e('days per arcsec2',r['d'],(1+z1)*DL*DS/DLS*kpc/c/86400*W*W)
    Scr=c*c/(4*np.pi*G)*DS/(DL*DLS)*kpc/Ms;e('Sigma_cr',r['Scr'],Scr)
    p=r['par'];x,y=np.array([r['x']]),np.array([r['y']])
    if r['t']=='point':
        e('thE point',r['thE'],np.sqrt(4*G*10**p['logM']*Ms/c**2*DLS/(DL*DS)/kpc)/W);m=LensModel(['POINT_MASS']);k=[dict(theta_E=r['thE'],center_x=0,center_y=0)]
    elif r['t']=='sis':
        e('thE SIS/SIE',r['thE'],4*np.pi*(p['sig']*1e3/c)**2*DLS/DS/W)
        m=LensModel(['SIE' if p['eSIS'] else 'SIS']);k=[dict(theta_E=r['thE0'],center_x=0,center_y=0)]
        if p['eSIS']:
            a,b=ell(p['eSIS']);k[0].update(e1=a,e2=b)
    else:
        rc=C.critical_density(z1).to_value('Msun/kpc3');M=10**p['logM200'];r2=(3*M/(800*np.pi*rc))**(1/3);e('r200',r['r200'],r2)
        cc=p['conc'];rs=r2/cc;rho=M/(4*np.pi*rs**3*(np.log(1+cc)-cc/(1+cc)));e('NFW kappa_s',r['ks'],rho*rs/Scr)
        X=r['thE0']*W*DL/rs
        if X>1e-3:
            # projected mass straight from the 3-D density
            f=lambda l:(np.exp(2*l)/(1+np.exp(l))**2)*(1-(np.sqrt(max(0,1-X*X/np.exp(2*l))) if np.exp(l)>X else 0));a=np.log(X)
            I=quad(f,a-20,a,epsrel=1e-10)[0]+quad(f,a,a+.5,epsrel=1e-10)[0]+quad(f,a+.5,a+25,epsrel=1e-10,limit=300)[0]
            e('NFW mean kappa(thE)=1, 3-D integral',4*np.pi*rho*rs**3*I/(np.pi*(X*rs)**2*Scr),1)
        if p['eNFW'] or X<1e-3:continue
        m=LensModel(['NFW']);k=[dict(Rs=r['ts'],alpha_Rs=r['ks']*4*r['ts']*(1+np.log(.5)),center_x=0,center_y=0)]
    ax,ay=m.alpha(x,y,k);e('alpha vs lenstronomy',1+np.hypot(ax[0]-r['a'][0],ay[0]-r['a'][1])/np.hypot(*r['a']),1)
    H=m.hessian(x,y,k);e('Hessian vs lenstronomy',1+max(abs(H[0][0]-r['h'][0]),abs(H[3][0]-r['h'][1]),abs(H[1][0]-r['h'][2]))/max(map(abs,r['h'])),1)
    dp=m.potential(x,y,k)[0]-m.potential(np.array([r['x2']]),np.array([r['y2']]),k)[0];e('psi difference vs lenstronomy',1+abs(dp-r['dpsi'])/r['thE']**2,1)
TOL = {'Hessian vs lenstronomy': 5e-4, 'NFW mean kappa(thE)=1, 3-D integral': 1e-4}
WHAT = {'D_L': 'angular-diameter distance to the lens vs astropy', 'D_LS': 'lens to source vs astropy', 'days per arcsec2': 'time-delay scale in SI units', 'Sigma_cr': 'critical density in SI units',
 'thE point': 'point mass, SI units', 'thE SIS/SIE': '4π(σ/c)² D_LS/D_S', 'r200': 'from astropy ρcrit(z)', 'NFW kappa_s': 'ρs rs / Σcr from first principles', 'NFW mean kappa(thE)=1, 3-D integral': 'projected mass from the 3-D density inside θE, divided by π θE² Σcr',
 'alpha vs lenstronomy': 'deflection', 'Hessian vs lenstronomy': 'second derivatives of the potential', 'psi difference vs lenstronomy': 'potential difference between two points (time delays)'}
NAME = {'days per arcsec2': 'days per arcsec²', 'Sigma_cr': 'Σcr', 'thE point': 'θE of the point mass', 'thE SIS/SIE': 'θE of the isothermal lens', 'NFW kappa_s': 'NFW κs', 'NFW mean kappa(thE)=1, 3-D integral': 'NFW θE from the 3-D density', 'alpha vs lenstronomy': 'α vs lenstronomy', 'psi difference vs lenstronomy': 'ψ differences vs lenstronomy'}
R = [dict(group='M Random lenses, whole slider range, vs independent codes', name=NAME.get(k, k), what=WHAT[k], value=float(max(v)), tol=TOL.get(k, 1e-5), pass_=bool(max(v) <= TOL.get(k, 1e-5)), n=len(v), kind='max |relative difference|', note='') for k, v in err.items()]
json.dump(R, open('out/ref_extra.json', 'w'), indent=1)
print(sum(r['pass_'] for r in R), 'of', len(R), 'checks passed')
for r in R:
    if not r['pass_']: print('FAIL', r['group'], '|', r['name'], '|', r['value'])
