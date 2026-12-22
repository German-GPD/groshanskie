const ARCHETYPES=Object.freeze({
  butcher:{hp:250,speed:2,damage:25,armor:.20,scale:1.48},
  spitter:{hp:120,speed:2.5,damage:15,rangedDamage:30,armor:.10,scale:.94},
  burrower:{hp:68,speed:2.8,damage:18,scale:.92},
  knight:{hp:250,speed:1.15,damage:50,scale:1.12}
});
export function chooseCampaignZombieKind(score=0,roll=0.99){
  let cursor=0;
  if(score>=4){if(roll<.06)return 'butcher';cursor+=.06;}
  if(score>=2){if(roll<cursor+.08)return 'knight';cursor+=.08;}
  if(score>=1){if(roll<cursor+.12)return 'spitter';cursor+=.12;}
  if(score>=6){if(roll<cursor+.10)return 'burrower';cursor+=.10;}
  const normal=(roll-cursor)/Math.max(.0001,1-cursor);
  return normal<.18?'brute':normal<.48?'runner':'walker';
}
export function getZombieArchetype(kind){return ARCHETYPES[kind]||{};}
