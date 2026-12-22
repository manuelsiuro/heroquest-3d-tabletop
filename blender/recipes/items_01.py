"""Weapons, armour, shields and clothing."""

from families import armour, weapons
from lib.prop import Prop
from recipes import recipe

TILT = (0.0, -0.75, 0.35)


@recipe('oathblade')
def oathblade():
    it = Prop('oathblade', size=0.62, turn=TILT, fill=0.97)
    it.extend(weapons.sword(length=0.44, width=0.056, section='fuller', guard='flared', guard_w=0.16, pommel='wheel'))
    it.finish()


@recipe('twinmoon_axe')
def twinmoon_axe():
    it = Prop('twinmoon_axe', size=0.72, turn=TILT, fill=0.95)
    it.extend(weapons.axe(length=0.6, blades=2, reach=0.135, height=0.25))
    it.finish()


@recipe('penitent_flail')
def penitent_flail():
    it = Prop('penitent_flail', size=0.42, turn=(0, -0.25, 0.3))
    it.extend(weapons.flail())
    it.finish()


@recipe('gatebreaker')
def gatebreaker():
    it = Prop('gatebreaker', size=0.5, turn=(0.45, -0.7, 0.25), fill=0.95)
    it.extend(weapons.crossbow())
    it.finish()


@recipe('cinderscale_cuirass')
def cinderscale_cuirass():
    it = Prop('cinderscale_cuirass', size=0.42, turn=(0, 0, 0.45))
    armour.scale_cuirass(it, ['#7d1410', '#64100f', '#a03c10'], rim='#1e1512', glow='#ff7a2a')
    it.finish()


@recipe('chevron_shield')
def chevron_shield():
    it = Prop('chevron_shield', size=0.48, turn=(0.05, 0, 0.4))
    it.extend(weapons.kite())
    it.finish()
