// Nachtpatrouille – Filmfenster. Alle Flugbahnen sind lokal, ohne Zugriff auf Flottenbefehle.
(function(){
  const W=680,H=320, gold='255,202,106', ice='126,208,255';
  const {space,glow,ship,planet,person,crownShape,glyph,rnd,orbit,palace,vignette}=ST.EventScenes.patrol;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const pulse=(t,start,length)=>ease((t-start)*12)*ease((start+length-t)*12);
  const two=t=>pulse(t,0,.37)+pulse(t,.56,.37);
  function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function line(c,x,y,u,v,col,w=1){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function light(c,x,y,k,rgb=gold){
    if(k<=0)return;
    glow(c,x,y,13+48*k,rgb,.84*k);
    glow(c,x,y,3+9*k,'255,251,225',k);
    line(c,x-27*k,y,x+27*k,y,'rgba('+rgb+','+k*.4+')');
  }
  function camera(c,x,y,z){c.translate(x,y);c.scale(z,z);c.translate(-x,-y);}
  function sky(c,day){
    const g=c.createLinearGradient(0,0,0,280);
    const colors=day?['#293458','#996577','#ffbd77']:['#02051a','#152449','#725065'];
    colors.forEach((v,i)=>g.addColorStop(i/2,v));rect(c,0,0,W,H,g);
  }
  function city(c,p,t,a){
    const id=p.scene, day=['square','child','reply','leave'].includes(id);
    const landing=id==='landing'?ease(a/3):0, exit=id==='leave'?ease(a/1.6):0;
    sky(c,day);
    const r=rnd(71);
    for(let i=0;i<95;i++)rect(c,r()*W,r()*140,1,1,'#d7eaff66');
    glow(c,478,130,208,day?gold:ice,.43);
    c.fillStyle=day?'#ffd790':'#c3d6fd';c.beginPath();c.arc(478,125,day?34:15,0,Math.PI*2);c.fill();
    c.save();
    camera(c,335,168,1+landing*.9+(day?.22:0)*(1-exit));
    for(let j=0;j<3;j++){
      for(let i=-1;i<37;i++){
        const x=i*21+(j-1)*11, y=100+46*j+r()*68;
        rect(c,x,y,23,H-y,['#35334a','#201f36','#101426'][j]);
        rect(c,x+3,y-9,15,12,'#24223c');
        if(r()>.55)line(c,x+9,y-9,x+9,y-30,'#221c30',1.5);
        for(let l=0;l<7;l++)if(r()>.36)rect(c,x+3+(l%2)*8,y+5+l*7,4,2,'#efc89288');
      }
    }
    if(id==='bridge'){
      rect(c,0,205,W,120,'#0c1527');
      for(let i=0;i<200;i++)rect(c,r()*W,205+r()*114,r()*24,1,'#f9b88230');
      rect(c,0,174,W,13,'#0d0a16');
      for(let i=0;i<7;i++){
        rect(c,i*115,180,13,51,'#090918');
        light(c,i*115,165,.36);
      }
      const x=75+260*ease(a/3);
      rect(c,x,163,36,11,'#12182a');rect(c,x+9,157,18,8,'#202740');
      light(c,x+35,164,.36+.64*pulse(a,3,1.3));c.restore();return;
    }
    const wall=day?'#443345':'#101526';
    rect(c,223,130,231,141,wall);
    for(const x of [214,427]){
      rect(c,x,90,35,181,wall);
      c.fillStyle=wall;c.beginPath();c.moveTo(x-3,92);c.lineTo(x+17,42);c.lineTo(x+38,92);c.fill();
      rect(c,x+15,30,3,28,wall);
      light(c,x+16,27,.42);
    }
    for(let i=0;i<5;i++){
      const x=265+i*35;
      rect(c,x-8,133,4,115,'#835f535c');
      for(let j=0;j<3;j++){
        const y=147+j*36;
        rect(c,x,y,16,24,i===2&&!j?'#ffd899':day?'#e1a56e66':'#57464a');
        rect(c,x+7,y,2,24,wall);
      }
    }
    const greet=id==='greet', child=id==='child', reply=id==='reply';
    if(day && !exit){
      c.save();c.translate(343+ease((a-1.6)/.55)*(reply?16:0),171);
      if(!reply||a<2.1) {
        person(c,0,0,20,'#281f2e',0);
        line(c,0,-10,5+Math.sin(t*12)*2,-17,'#281f2e',2);
      }
      c.restore();
    }
    light(c,341,155,day?(child?two(a%3):0):.38+.62*(greet?pulse(a,1,1.1):0));
    if(id==='impact'){
      const k=1-ease(a/2.2);glow(c,341,152,275,'225,200,255',k);
      line(c,400,0,341,155,'rgba(226,220,255,'+k+')',7);
    }
    rect(c,0,264,W,65,'#11101f');
    for(let i=0;i<23;i++)line(c,340,260,i*46-150,320,'#56404e');
    if(id==='landing'){
      const x=70+223*landing,y=32+211*landing;
      ship(c,x,y,2.4+landing*3,p.color,.16,'fighter',1-landing);
      glow(c,x-14,y+11,54,gold,.3+.5*landing);
      for(let i=0;i<28;i++)rect(c,x-18-r()*95,y+r()*26,4,1,'#efc78377');
    }
    c.restore();
    if(day){
      // Vordergrund bewegt sich schneller als der Platz.
      for(const x of [18,116,542,640])rect(c,x,0,21,H,'#0b0c1a');
      rect(c,0,274,W,46,'#100d17');
      const left=169-exit*210,right=511+exit*210;
      person(c,left,327,236,'#080a15',.013*Math.sin(t));
      person(c,right,327,236,'#080a15',-.018*Math.sin(t));
      // Kades Zopf und die Rangstreifen im Morgenlicht.
      c.fillStyle='#100e19';c.beginPath();c.ellipse(left-14,126,12,15,-.4,0,Math.PI*2);c.fill();
      line(c,left-19,131,left-17,166,'#100e19',11);
      for(const x of [left,right])for(let i=0;i<2;i++)line(c,x+17,153+i*4,x+32,160+i*4,'#ac8358',1.8);
      const handover=reply?ease(a/.9):0;
      if(child||reply){
        const x=child?210+127*ease(a/1.3):337+104*handover;
        c.lineCap='round';
        line(c,195,175,229,221,'#080a15',21);
        line(c,229,221,Math.min(x,337)-handover*79,208+handover*45,'#080a15',17);
        line(c,489,177,457,224,'#080a15',21);
        line(c,457,224,reply?x+5:453-111*ease(a/1.35),208,'#080a15',17);
        c.lineCap='butt';
        rect(c,x-7,181,14,34,'#343043');rect(c,x-10,178,20,7,'#c59459');
        light(c,x,179,reply?pulse(a,.94,.87):.18);
      }
    }
    const signal=greet?two(a):0;
    light(c,day?461:183,224,signal);
    if(exit){
      const pull=ease((a-1)/2.45);
      c.save();c.globalAlpha=ease((a-.75)/.8);
      space(c,W,H,t,883,[ice,'79,61,136']);
      const radius=382-343*pull;
      glow(c,340,160,radius*1.35,ice,.5);
      planet(c,340,160,radius,p.planet,t*.13);
      c.restore();
      rect(c,0,0,W,H,'rgba(2,5,14,'+ease((a-3.1)/.7)+')');
    }
  }
  function rock(c,x,y,size,seed){
    const r=rnd(seed),g=c.createLinearGradient(x-size,y-size,x+size,y+size);
    g.addColorStop(0,'#93829a');g.addColorStop(.28,'#393044');g.addColorStop(.6,'#211d31');g.addColorStop(1,'#080c19');
    c.save(); c.translate(x,y);c.scale(size,size);
    const pts=Array.from({length:13},(_,i)=>{
      const a=i/13*Math.PI*2,d=.78+.25*r();return [Math.cos(a)*d,Math.sin(a)*d];
    });
    c.beginPath();for(const pt of pts)c.lineTo(...pt);c.closePath();c.fillStyle=g;c.fill();
    for(let i=0;i<13;i++){
      c.beginPath();c.moveTo(...pts[i]);c.lineTo(...pts[(i+1)%13]);c.lineTo(.12,-.14);c.closePath();
      c.fillStyle='rgba(10,6,25,'+r()*.55+')';c.fill();
    }
    c.restore();
  }
  function arch(c,x,y,z,col){
    c.save();c.translate(x,y);c.scale(z,z);
    c.strokeStyle=col;c.lineWidth=3;c.beginPath();
    c.moveTo(-26,18);c.quadraticCurveTo(-24,-12,-6,-20);c.lineTo(0,-12);
    c.lineTo(6,-20);c.quadraticCurveTo(24,-12,26,18);c.stroke();
    line(c,0,-4,0,16,col,2);line(c,-9,6,9,6,col,2);c.restore();
  }
  function stone(c,p,t,a){
    if(p.scene==='memory'){
      sky(c,false);rect(c,0,208,W,112,'#261e29');
      c.save();c.translate(50+290*ease(a/1.26),163);
      c.rotate(-3+3*ease(a/1.24));crownShape(c,0,43,100,.07,t);
      arch(c,0,18,.62,'#623d19');c.restore();return;
    }
    space(c,W,H,t,142,['95,117,220','197,115,214']);
    camera(c,340,160,1+.12*ease(a/4));
    rock(c,340,155,157,57);
    for(let i=0;i<22;i++){
      const b=i/22*2*Math.PI;
      glyph(c,340+92*Math.cos(b),159+92*Math.sin(b),6,.7,7*i);
    }
    glow(c,340,158,115,'178,130,255',.5+.13*Math.cos(t*2));
    arch(c,340,158,1.83,'#eddbff');
    const x=190+186*ease(a/2);glow(c,x,172,90,ice,.32);
    ship(c,91,242,5,p.color,-.32,'fighter',.21);
    ship(c,544,79,4.1,p.color,2.84,'fighter',.25);
  }
  // Kubische Kurven für die Jäger. Die Tangente bestimmt den Kurs, der Nachlauf folgt derselben Kurve.
  function chase(c,p,t,a){
    const id=p.scene, r=rnd(521), pilot=p.color, red='#db5445';
    space(c,W,H,t,661,['110,95,170','156,101,128']);
    for(let i=0;i<38;i++)rock(c,((r()*780+780-t%390*2)%780)-30,r()*320,r()*12+2,i+1);
    const gap=['cover','gap','bait','loop','hit'].includes(id);
    if(gap){
      rock(c,465,-31,194,71);rock(c,470,356,200,39);
      glow(c,440,161,55,'170,134,255',.24);
    }
    function flight(col,points,seconds,delay=0,scale=4.5,broken=false){
      const [x0,y0,x1,y1,x2,y2,x3,y3]=points;
      const at=u=>{
        const v=1-u;
        return [v**3*x0+3*u*v*v*x1+3*u*u*v*x2+u**3*x3,
          v**3*y0+3*u*v*v*y1+3*u*u*v*y2+u**3*y3+Math.sin(t*1.6+x3)*2];
      };
      const u=clamp((a-delay)/seconds), [x,y]=at(u), [dx,dy]=at(u+.003);
      let prev=[x,y];
      for(let i=1;i<=16;i++){
        const next=at(Math.max(0,u-i*.006));
        line(c,...prev,...next,'rgba('+(col===red?'255,107,56':ice)+','+(.65-i*.04)+')',3-i*.14);prev=next;
      }
      ship(c,x,y,scale,col,Math.atan2(dy-y,dx-x),col===red?'gunboat':'fighter',broken?0:u===1?.26:1);
      if(broken)for(let i=0;i<16;i++){
        const k=(i*.27+t*.9)%1;glow(c,x-12-52*k,y+Math.sin(i*12)*13*k,4,gold,.85*(1-k));
      }
      return [x,y];
    }
    if(id==='pirates'){
      for(const i of [1,-1]){
        const [x,y]=flight(red,[-30,156+i*90,80,150+i*85,138,150+i*51,224,150+i*52],2.4,i*.35,6);
        const angle=i*Math.sin(t)*40;
        c.fillStyle='#ffdc921c';c.beginPath();c.moveTo(x,y);c.lineTo(620,y+angle-61);c.lineTo(620,y+angle+61);c.fill();
        if(i===1)for(const d of [1,-1]){
          line(c,x+22,y,x+42,y+d*12,'#ba7860',3);line(c,x+42,y+d*12,x+54,y+d*(3+7*ease(a)),'#d7ad87',2);
        }
      }
      ship(c,540,121,5,pilot,.08,'fighter',.3);ship(c,450,190,5,pilot,-.08,'fighter',.3);
    }else if(id==='hit'){
      flight(red,[0,100,35,135,58,150,102,156],1.2);
      flight(red,[0,255,42,235,88,215,146,209],1.45);
      flight(pilot,[208,140,242,219,311,224,323,179],1.5,0,5,true);
      ship(c,381,99,4.2,pilot,.32,'fighter',.27);
      glow(c,227,172,78,gold,1-ease(a/1.1));
    }else if(id==='cover'||id==='gap'){
      const pass=id==='gap';
      flight(red,[0,148,42,135,85,110,146,117],1.8);
      flight(red,[-48,242,71,219,103,251,171,222],2.4);
      if(!pass){
        flight(pilot,[323,179,379,192,406,161,457,161],2.8,0,3.8,true);
        flight(pilot,[381,99,251,45,202,163,276,162],2.3);
        if(a<2.1)line(c,112,135,356,114,'#ffb078',2);
      }else{
        flight(pilot,[457,161,521,164,580,164,741,90],1.4,0,3.6,true);
        flight(pilot,[276,162,362,157,450,163,546,164],2.15);
        for(let i=0;i<62;i++)glow(c,510+r()*160,r()*188+67,38,'157,132,142',.33);
      }
    }else if(id==='bait'||id==='loop'){
      const turn=id==='loop';
      flight(pilot,turn?[395,162,496,161,560,164,650,151]:[323,179,355,165,373,162,395,162],2,0,3.5,true);
      const lead=flight(pilot,turn?[162,59,645,-94,389,170,556,164]:[381,99,269,249,33,81,162,59],2.8);
      light(c,...lead,.84,ice);
      flight(red,turn?[95,64,200,13,390,25,550,48]:[102,156,21,133,51,60,95,64],2.65);
      flight(red,turn?[233,203,119,63,322,25,425,66]:[146,209,187,209,209,204,233,203],2.8);
    }else{
      const flee=id==='break', k=flee?ease(a/2.2):0;
      ship(c,289,145,5.1,pilot,.16,'fighter',.42);ship(c,396,189,4.6,pilot,-.08,'fighter',.16);
      if(flee){
        glow(c,364,160,301,gold,.62*k);arch(c,364,148,k*2.7,'#ffe9a7');
        for(const i of [-1,1])flight(red,[305+i*84,50,304+i*131,136,319+i*271,105,334+i*421,-60],2.4,.15*i);
        line(c,410+a*25,70+a*31,422+a*24,82+a*30,'#c09672',3);
      }else{light(c,395,181,two(a));light(c,283,137,pulse(a,1,1.15));}
    }
    rock(c,6,317,102,32);rock(c,674,0,72,17);
  }
  const stages={bed:1,door:1,farewell:2,stairs:3,threshold:4,council:5,socket:6,place:7,crowned:8,rise:10};
  function draw(c,p,now){
    const id=p.scene,a=p.still?6:Math.max(0,now-p.since),t=p.still?1:now;
    c.save();
    rect(c,0,0,W,H,'#050818');
    if(id in stages){
      const approach=id==='stairs'?.45:id==='socket'||id==='place'?.52:.09;
      camera(c,340,170,1+approach*ease(a/4));
      palace(c,W,H,t,p.planet,{kind:stages[id],age:a});
      if(id==='door'||id==='farewell'){
        const k=id==='door'?ease(a/1.6):1;
        person(c,614-152*k,292,154,'#0c0910',-.09);
        rect(c,0,0,74*k,H,'#06040a');rect(c,W-100*k,0,100*k,H,'#06040a');
      }
      if(id==='bed'&&p.act===1)rect(c,0,0,W,H,'rgba(2,2,6,'+(1-ease(a/2))+')');
      if(['threshold','council','socket'].includes(id))arch(c,340,91,.56,'#b899eb');
    }else if(id==='orbit'){
      orbit(c,W,H,t,p.planet,{age:a+(p.el.dataset.page==='10'||p.el.dataset.page==='12'?5:0),color:p.color});
    }else if(['window','greet','landing','impact','bridge','square','child','reply','leave'].includes(id)){
      city(c,p,t,a);
    }else if(['stone','memory','glyph'].includes(id))stone(c,p,t,a);
    else chase(c,p,t,a);
    vignette(c,W,H,.64);
    c.restore();
  }
  ST.Patrol={draw};
})();
