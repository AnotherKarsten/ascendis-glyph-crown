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
  function elapsed(p,t){return p.still?8:Math.max(0,t-(p.lineAt??p.since));}
  function oval(c,x,y,w,h,ang,col){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,ang,0,Math.PI*2);c.fill();
  }
  // Gegenschuss auf die Hände. Der Daumen senkt sich mit jedem Atemzug.
  function clasp(c,t,a,step=false){
    c.save();
    const k=step?ease(a/1.48):1;
    const breath=step?0:(1-Math.cos(a*Math.PI*1.14))*.5;
    if(!step){
      const g=c.createLinearGradient(0,0,80,320);
      g.addColorStop(0,'#1b1116');g.addColorStop(.4,'#674133');g.addColorStop(1,'#271a23');
      rect(c,0,0,W,H,g);
      for(let i=0;i<34;i++){
        c.beginPath();c.moveTo(i*34-110,320);c.quadraticCurveTo(i*33-48,156+94*Math.sin(i),i*32,71);
        c.strokeStyle=i%2?'#140e1940':'#ffce8622';c.lineWidth=3+i%7;c.stroke();
      }
      glow(c,126,56,210,gold,.52);
      oval(c,105,46,16,24,0,'#ffe6b4');
      c.translate(335,174-5*breath);c.scale(1.37,1.37);
    }else{
      c.translate(340,207-32*k);c.rotate(-.43);c.scale(.79,.79);
    }
    const skin=c.createLinearGradient(0,-39,0,39);
    skin.addColorStop(0,'#ffd092');skin.addColorStop(.41,'#c67b51');skin.addColorStop(1,'#592d2b');
    c.lineCap='round';
    function finger(x,y,u,v,r){
      line(c,x,y+1,u,v+2,'#441e20',r+1);
      line(c,x,y,u,v,skin,r);
      line(c,x,y-r*.33,u,v-r*.33,'#ffdfa060',1);
      oval(c,u-(u-x)*.08,v-r*.09,r*.31,r*.21,0,'#edb08b95');
    }
    if(!step)oval(c,5,45,158,24,.04,'#1e121add');
    c.save();c.translate(-99*(1-k),0);
    line(c,-370,-84,-64,0,step?'#253348':'#704137',67);
    line(c,-108,-16,-98,-13,'#c28d50',67);
    line(c,-70,-7,-13,0,skin,51);
    oval(c,-12,0,49,32,.08,skin);
    for(let i=0;i<4;i++)finger(7,-17+i*13,57-i*5,-12+i*13,12);
    c.restore();
    c.translate(106*(1-k),3*(1-breath));
    line(c,378,105,79,14,'#151c2d',71);
    for(const x of [115,124])line(c,x, -8,x-14,57,'#d7a364',4);
    line(c,70,10,38,5,skin,51);
    oval(c,29,6,42,30,.19,skin);
    for(let i=0;i<4;i++)finger(26,3+i*8,-29+i*6,14+i*8,12);
    c.lineJoin='round';
    const y=-22+9*breath;
    line(c,55,-4,19,y,'#512622',22);
    finger(57,-6,19,y,19);finger(19,y,-10,y-1,18);
    c.restore();
  }
  function passageDoor(c,t,a,p){
    const open=ease((a-.34)/1.82);
    const rgb='195,154,255';
    c.save();
    glow(c,340,131,153,rgb,.52*open);
    for(const side of [-1,1]){
      c.save();c.translate(340+side*open*277,0);c.scale(side,1);
      const g=c.createLinearGradient(0,0,340,0);
      g.addColorStop(0,'#413758');g.addColorStop(.4,'#15162c');g.addColorStop(1,'#0c1024');
      rect(c,0,0,350,H,g);line(c,1,0,1,H,'#ffdd9f',2);
      for(const rad of [78,84,108,159,165]){
        c.beginPath();c.arc(0,157,rad,-Math.PI/2,Math.PI/2);c.strokeStyle='#c19a71';c.lineWidth=1.6;c.stroke();
      }
      for(let i=-6;i<=6;i++){
        const th=i*.22;glyph(c,134*Math.cos(th),157+134*Math.sin(th),9,.68,i+11,'225,197,255');
      }
      for(let i=0;i<14;i++)line(c,176+8*i,0,176+8*i,H,'#b898c827',1);
      c.beginPath();c.rect(0,0,350,H);c.clip();arch(c,0,157,2.52,'#dac2ff');
      light(c,10,112,(.52+.22*Math.sin(5*t))*(1-open),rgb);
      c.restore();
    }
    c.restore();
  }
  function bridge(c,p,t,a){
    const page=Number(p.el.dataset.page),u=elapsed(p,t);
    rect(c,0,205,W,120,'#0c1527');
    const r=rnd(395);
    for(let i=0;i<210;i++)rect(c,r()*W,205+r()*114,r()*24,1,'#f9b88230');
    rect(c,0,174,W,13,'#0d0a16');
    for(let i=0;i<7;i++){
      const x=i*115;
      c.beginPath();c.arc(x+57,228,54,Math.PI,Math.PI*2);c.lineWidth=8;c.strokeStyle='#151520';c.stroke();
      rect(c,x,180,13,51,'#090918');light(c,x,165,.32);
    }
    // Die Szene steht im dunklen Fensterrahmen des Kindes.
    rect(c,505,0,175,320,'#130f1d');rect(c,484,0,24,320,'#372333');
    rect(c,0,271,680,49,'#130e1d');line(c,0,272,505,272,'#956b52',3);
    person(c,483,329,197,'#100d17',-.07);
    line(c,465,196,408,159,'#100d17',14);
    rect(c,399,129,15,37,'#876044');rect(c,396,128,21,6,'#ffd484');
    const first=page===61, answer=page===63?pulse(u,.18,1.23):0;
    const send=first?two(u-.43):0;
    const progress=first?.56*ease(a/1.7):.56+.44*(page===62?ease(u/1.6):1);
    const x=44+242*progress;
    rect(c,x,157,42,15,'#151423');rect(c,x+7,150,26,10,'#343444');
    for(let j=0;j<3;j++)rect(c,x+9+j*8,152,6,6,'#deb675');
    for(const j of [8,33])oval(c,x+j,171,5,5,0,'#0b0d16');
    light(c,406,129,.15+send*.85);light(c,x+21,155,.16+answer*.84);
    if(answer)glow(c,x+21,239,35,gold,answer*.46);
  }
  function city(c,p,t,a){
    const id=p.scene, day=['square','child','reply','leave'].includes(id);
    const exit=id==='leave'?ease(a/1.6):0;
    sky(c,day);
    const r=rnd(71);
    for(let i=0;i<95;i++)rect(c,r()*W,r()*140,1,1,'#d7eaff66');
    glow(c,478,130,208,day?gold:ice,.43);
    c.fillStyle=day?'#ffd790':'#c3d6fd';c.beginPath();c.arc(478,125,day?34:15,0,Math.PI*2);c.fill();
    c.save();
    camera(c,335,168,1+(day?.22:0)*(1-exit));
    for(let j=0;j<3;j++){
      for(let i=-1;i<37;i++){
        const x=i*21+(j-1)*11, y=100+46*j+r()*68;
        rect(c,x,y,23,H-y,['#35334a','#201f36','#101426'][j]);
        rect(c,x+3,y-9,15,12,'#24223c');
        if(r()>.55)line(c,x+9,y-9,x+9,y-30,'#221c30',1.5);
        for(let l=0;l<7;l++)if(r()>.36)rect(c,x+3+(l%2)*8,y+5+l*7,4,2,'#efc89288');
      }
    }
    if(id==='bridge'){bridge(c,p,t,a);c.restore();return;}
    ST.Film.palace(c,day);
    const greet=id==='greet', child=id==='child', reply=id==='reply';
    if(day && !exit){
      c.save();c.translate(343+ease((a-1.6)/.55)*(reply?16:0),171);
      if(!reply||a<2.1) {
        person(c,0,0,20,'#281f2e',0);
        line(c,0,-10,5+Math.sin(t*12)*2,-17,'#281f2e',2);
      }
      c.restore();
    }
    const outgoing=greet?two(a-.24):0;
    light(c,341,155,day?(child?two(a%3):0):.24+.76*(greet?pulse(a,1.62,1.24):0));
    if(greet||id==='window'){
      const u=greet?ease(a/3.05):0;
      const x=103+493*u,y=81-37*Math.sin(Math.PI*u);
      ship(c,x,y,3.8,p.color,-.28+.57*u,'fighter',.73);
      light(c,x+12,y+5,.12+outgoing*.88,ice);
      if(outgoing)line(c,x+12,y+5,341,155,'rgba(188,226,255,'+.38*outgoing+')',1.45);
    }
    if(id==='impact'){
      const k=1-ease(a/2.2);glow(c,341,152,275,'225,200,255',k);
      line(c,400,0,341,155,'rgba(226,220,255,'+k+')',7);
    }
    rect(c,0,264,W,65,'#11101f');
    for(let i=0;i<23;i++)line(c,340,260,i*46-150,320,'#56404e');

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
      for(const x of [421,514]){
        rect(c,x-18,0,39,204,'#14152a');
        oval(c,x-14,205,36,13,-.09,'#080918');line(c,x-36,194,x+10,189,'#a67f51',2);
      }
      const roll=1-(1-clamp(a/1.76))**2;
      const X=49+298*roll;
      oval(c,X,215,58,8,0,'#100c18aa');
      c.save();c.translate(X,161-13*Math.abs(Math.sin(a*8))*(1-roll));
      c.rotate(-5.96*(1-roll)+.19*Math.sin(16*a)*(1-ease(a/2.1)));crownShape(c,0,43,100,.07,t);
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
    const scan=p.scene==='glyph'?1:Number(p.el.dataset.page)===19?ease(elapsed(p,t)/2.36):0;
    const x=104+63*scan,y=240-94*scan;
    const tx=213+118*scan,ty=191-64*Math.sin(scan*2.7);
    if(scan){
      const beam=c.createLinearGradient(x,y,tx,ty);
      beam.addColorStop(0,'#d9faffc4');beam.addColorStop(1,'#73bcff24');
      c.fillStyle=beam;c.beginPath();c.moveTo(x,y);c.lineTo(tx,ty-28);c.lineTo(tx,ty+28);c.fill();
      glow(c,tx,ty,77,ice,.78);light(c,tx,ty,.51,ice);
      if(scan>.7)arch(c,340,158,1.83,'#fff5b4');
    }
    ship(c,x,y,5,p.color,-.48+.65*scan,'fighter',.21+.46*Math.sin(scan*Math.PI));
    ship(c,544,79,4.1,p.color,2.84,'fighter',.25);
  }
  const stages={bed:1,door:1,farewell:2,stairs:3};
  function draw(c,p,now){
    const id=p.scene,a=p.still?8:Math.max(0,now-p.since),t=p.still?1:now;
    c.save();
    rect(c,0,0,W,H,'#050818');
    if(ST.Film.draw(c,p,t,a)){
      if(id==='threshold')passageDoor(c,t,a,p);
    }else if(id==='hands'){
      clasp(c,t,a);
    }else if(id in stages){
      const approach=id==='stairs'?.45:.09;
      camera(c,340,170,1+approach*ease(a/4));
      palace(c,W,H,t,p.planet,{kind:stages[id],age:a});
      if(id==='stairs' && Number(p.el.dataset.page)===69){
        rect(c,171,234,338,36,'#070613');
        for(let i=0;i<8;i++)rock(c,173+i*45,232+i%3*6,7+2*(i%3),i+78);
        clasp(c,t,a,true);
      }
      if(id==='stairs' && Number(p.el.dataset.page)===71){
        const u=elapsed(p,t);
        arch(c,340,109,1.16,'#e6ccff');
        light(c,343,89,.35+.61*pulse(u,.4,1.08),'218,171,255');
      }
      if(id==='door'||id==='farewell'){
        const k=id==='door'?ease(a/1.6):1;
        person(c,614-152*k,292,154,'#0c0910',-.09);
        rect(c,0,0,74*k,H,'#06040a');rect(c,W-100*k,0,100*k,H,'#06040a');
      }
      if(id==='bed'&&p.act===1&&Number(p.el.dataset.page)<2)rect(c,0,0,W,H,'rgba(2,2,6,'+(1-ease(a/2))+')');

    }else if(id==='orbit'){
      orbit(c,W,H,t,p.planet,{age:a+(Number(p.el.dataset.page)>=10?5:0),color:p.color});
    }else if(['window','greet','impact','bridge','square','child','reply','leave'].includes(id)){
      city(c,p,t,a);
    }else if(['stone','memory','glyph'].includes(id))stone(c,p,t,a);
    ST.Film.surface(c);
    vignette(c,W,H,.64);
    c.restore();
  }
  ST.Patrol={draw,insignia:arch};
})();
