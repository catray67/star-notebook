// Three worlds from the plan: the far side of the moon (era 2), the red sail plain (era 3) and the harbour of first light (era 6).
export const THEMES={
  moon:{name:'月背星原',station:'北燈臺',flat:'礦谷・平路',hill:'環形山・近路',g:5.2,grip:1.35,
    sun:[-.52,.36,-.78],light:'#dfe9ff',power:3.7,env:.95,expo:1.12,ambient:['#7fa6e8','#3a3550',.75],
    sky:{Z:[.004,.007,.022],M:[.012,.026,.070],H:[.045,.115,.200],G:[.35,.55,.85],glow:.35,neb:1,cloud:0,aurora:.55,N1:[.10,.32,.55],N2:[.42,.12,.50]},
    fog:{far:[.030,.075,.140],sun:[.10,.20,.34],d:.0034},accent:'#5ff2ff',second:'#b98cff',stars:1,
    ground:{b1:[.075,.080,.092],b2:[.330,.335,.350],rock:[.62,.65,.74],edge:[.16,.17,.20],g1:[.030,.085,.075],g2:[.110,.330,.270],glow:.85},
    road:{base:[.052,.058,.070],seam:.35,edge:1.9,line:1.2,lineC:'#5ff2ff',dashC:'#ffc46b'},
    hull:'#dfe3e8',hull2:'#39424e',metal:'#a9b4bf',window:'hex',shape:'moon',sea:'mirror',peaks:'crater',cliff:[[.52,.56,.64],[.34,.37,.46],[.16,.24,.26]]},
  mars:{name:'赤帆原',station:'織風站',flat:'綠廊・平路',hill:'岩臺・近路',g:7,grip:1.18,
    sun:[.80,.27,-.54],light:'#ffd9bd',power:4.5,env:.80,expo:1.0,ambient:['#e8b7a4','#7a3420',.55],
    sky:{Z:[.155,.115,.150],M:[.50,.270,.215],H:[.93,.56,.40],G:[.45,.78,1.30],glow:1.0,neb:0,cloud:.0,aurora:0,dust:1,N1:[0,0,0],N2:[0,0,0]},
    fog:{far:[.74,.40,.275],sun:[.62,.72,.86],d:.0044},accent:'#ffb25a',second:'#69e3d0',stars:.35,
    ground:{b1:[.120,.038,.018],b2:[.520,.205,.095],rock:[.86,.46,.32],edge:[.36,.13,.065],g1:[.030,.060,.014],g2:[.170,.290,.070],glow:0},
    road:{base:[.230,.150,.115],seam:.30,edge:.85,line:.55,lineC:'#fff1dc',dashC:'#ffb25a'},
    hull:'#f0e7dc',hull2:'#8c3b24',metal:'#c9a184',window:'arch',shape:'mars',sea:'sand',peaks:'mesa',cliff:[[.60,.25,.135],[.36,.115,.06],[.20,.24,.08]]},
  dawn:{name:'初曦港',station:'初曦港',flat:'潮岸・平路',hill:'飛山・近路',g:8.2,grip:1.08,
    sun:[.50,.33,-.80],light:'#ffe3bd',power:4.2,env:.86,expo:.98,ambient:['#b9d9ff','#7f86a8',.6],
    sky:{Z:[.030,.105,.260],M:[.250,.440,.620],H:[1.02,.74,.60],G:[1.25,.92,.58],glow:.85,neb:.16,cloud:1,aurora:.35,N1:[.15,.50,.55],N2:[.55,.25,.55]},
    fog:{far:[.60,.66,.80],sun:[1.05,.84,.68],d:.0040},accent:'#7dffe6',second:'#ffd27a',stars:.55,
    ground:{b1:[.150,.140,.150],b2:[.520,.490,.480],rock:[.95,.90,.90],edge:[.40,.38,.42],g1:[.020,.085,.060],g2:[.120,.400,.260],glow:.16},
    road:{base:[.400,.375,.345],seam:.28,edge:1.0,line:.8,lineC:'#7dffe6',dashC:'#ffd27a'},
    hull:'#f5f0e6',hull2:'#c79a4a',metal:'#d8b874',window:'round',shape:'dawn',sea:'cloud',peaks:'pillar',cliff:[[.76,.71,.70],[.50,.46,.52],[.10,.30,.20]]}
};
