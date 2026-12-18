// Nachtpatrouille – Flugkamera, Palast und Ratskammer. Koordinaten in 680 × 320.
(function(){
  const {space,planet,glow,glyph,rnd}=ST.EventScenes.patrol;
  const {sin,cos,PI,exp}=Math, tau=2*PI, blue='99,196,255', gold='255,184,78';
  const unit=x=>Math.min(1,Math.max(0,x)), smooth=x=>unit(x)**2*(3-2*unit(x));
  const mix=(x,y,k)=>x+(y-x)*k;
  function paint(c,fill,edge,width=1){
    if(fill){c.fillStyle=fill;c.fill();}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke();}
  }
  function poly(c,points,fill,edge,w){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    if(fill)c.closePath();paint(c,fill,edge,w);
  }
  function line(c,x,y,u,v,col,w=1){poly(c,[[x,y],[u,v]],null,col,w);}
  function box(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
  function oval(c,x,y,r,h,col,edge,w){
    c.beginPath();c.ellipse(x,y,r,h,0,0,tau);paint(c,col,edge,w);
  }
  function grad(c,x,y,u,v,...cols){
    const g=c.createLinearGradient(x,y,u,v);cols.forEach((s,i)=>g.addColorStop(i/(cols.length-1),s));return g;
  }
  const cache=new Map();
  function layer(key,fn){
    if(!cache.has(key)){
      const cv=document.createElement('canvas');cv.width=1360;cv.height=640;
      const c=cv.getContext('2d');c.scale(2,2);fn(c);cache.set(key,cv);
    }
    return cache.get(key);
  }
  function surface(c){
    const grain=layer('grain',g=>{
      const r=rnd(703);
      for(let i=0;i<47000;i++)box(g,r()*680,r()*320,.5+r(),.5,r()<.5?'#00000026':'#ffffff21');
    });
    c.drawImage(grain,0,0,680,320);
  }
  // Ein Modell für Verfolgung und Anflug. +z zur Nase, +y nach oben.
  function fighter(c,x,y,size,yaw,roll,pitch,engine,gear,t,enemy=false){
    const color=enemy?'#d44637':'#248ac6', light=enemy?'255,80,40':blue;
    const faces=[], struts=[], lamps=[];
    function point([u,v,w]){
      const a=u*cos(roll)-v*sin(roll), b=v*cos(roll)+u*sin(roll);
      const h=b*cos(pitch)+w*sin(pitch), d=w*cos(pitch)-b*sin(pitch);
      const z=d*cos(yaw)-a*sin(yaw), k=size*10/(10+z);
      return [x+k*(a*cos(yaw)+d*sin(yaw)),y-k*h,z,k];
    }
    function face(col,...vertices){
      const pts=vertices.map(point);
      faces.push({pts,col,z:pts.reduce((a,p)=>a+p[2],0)/pts.length});
    }
    const steel=['#cedde7','#81a0bb','#314b67','#1a2637','#0e1728','#263648','#58738c','#ffd69b'];
    function hull(u,v,sections,colors){
      let prev;
      for(const [z,r,h,dy=0] of sections){
        const ring=steel.map((_,i)=>[u+sin(i*PI/4)*r,v+dy+cos(i*PI/4)*h,z]);
        for(let i=0;i<8;i++){
          const j=(i+1)%8;
          if(prev)face(colors[i],prev[i],prev[j],ring[j],ring[i]);
        }
        if(!prev)face('#122034',...ring);
        prev=ring;
      }
    }
    hull(0,0,[[-1.28,.32,.19],[-.65,.43,.32],[.56,.36,.25],[1.84,.045,.045,-.06]],steel);
    hull(0,.19,[[-.41,.2,.08],[.02,.25,.29],[.53,.19,.2],[.93,.03,.01,-.04]],
      ['#b2ffff','#429fc6','#16486e','#12334b','#12334b','#163250','#206080','#80bdcb']);
    for(const s of [-1,1]){
      const root=[s*.2,.04,.65], tip=[s*1.53,.12,-.86], back=[s*1.47,.12,-1.2], heel=[s*.24,-.07,-1.03];
      face('#89a1b4',root,tip,back,heel);
      face('#324157',heel,back,[s*1.47,.04,-1.2],[s*.22,-.16,-1.03]);
      face(color,[s*1.14,.11,-.39],tip,back,[s*1.02,.08,-1.14]);
      face('#ffc880',root,tip,[s*1.25,.12,-.59]);
      lamps.push(point(tip));
      const u=s*.61;
      hull(u,0,[[-1.52,.132,.132],[-1.32,.19,.19],[-1.21,.17,.17],[-1.15,.215,.21],[-.35,.21,.21],[.44,.09,.11]],steel);
      face('#455b72',[u,.11,-.47],[s*.85,.66,-1.23],[s*.86,.64,-1.46],[u,.1,-1.22]);
      face(color,[s*.85,.66,-1.23],[s*.86,.64,-1.46],[s*.83,.55,-1.41],[s*.81,.54,-1.06]);
      for(let j=0;j<4;j++)face('#162233',[u-.09,.19,-.45-j*.12],[u+.09,.19,-.45-j*.12],[u+.09,.19,-.51-j*.12],[u-.09,.19,-.51-j*.12]);
      const nozzle=point([u,0,-1.54]), tail=point([u,0,-1.54-engine*(.86+.12*sin(t*53))]);
      if(engine){
        const [X,Y,,k]=nozzle;
        glow(c,X,Y,k*.81,light,engine*.7);
        line(c,X,Y,...tail.slice(0,2),'rgba('+light+','+engine*.48+')',k*.17);
        line(c,X,Y,...tail.slice(0,2),'rgba(234,255,255,'+engine*.8+')',k*.067);
      }
      if(cos(yaw)>0)lamps.push(nozzle);
      struts.push([s*.61,-.58],[s*.2,.83]);
    }
    if(gear)for(const [u,z] of struts){
      const [a,b]=point([u,-.09,z]),[d,e,,k]=point([u*1.1,-.12-.49*gear,z-.23*(1-gear)]);
      line(c,a,b,d,e,'#0e1723',.083*k);line(c,a-1,b,d-1,e,'#b4b3b1',.026*k);
      oval(c,d,e,k*.113,k*.043,'#0f1422','#706960',.65);
    }
    faces.sort((a,b)=>b.z-a.z);
    for(const f of faces)poly(c,f.pts,f.col,'#09162d59',.38);
    for(const [X,Y,z,k] of lamps)if(z<0){
      const main=z< -1.32 && cos(yaw)>.86;
      glow(c,X,Y,k*(main?.44:.14),light,main?engine:.6);
      oval(c,X,Y,k*(main?.103:.028),k*(main?.108:.028),main&&!engine?'#202934':'#edffff');
    }
  }
  // Zwei unabhängige, zerklüftete Körper. Die Kamera kann zwischen ihnen hindurch,
  // darüber oder darunter fliegen. Die Form jedes Brockens bleibt beim Vorbeiflug erhalten.
  function rubble(seed,depth){
    const key='rock'+seed;
    if(cache.has(key))return cache.get(key);
    const r=rnd(seed), verts=[], faces=[], mid=new Map();
    function add(x,y,z,rough){
      const len=Math.hypot(x,y,z), f=1/len;
      const d=(1+rough*(r()-.5))*(.92+.094*sin(x*f*5+seed)*cos(y*f*6)+.069*sin(z*f*9+y*f*4));
      return verts.push([x*f*d,y*f*d,z*f*d])-1;
    }
    function half(a,b,n){
      const k=Math.min(a,b)*10000+Math.max(a,b);
      if(!mid.has(k)){
        const u=verts[a],v=verts[b];
        mid.set(k,add(u[0]+v[0],u[1]+v[1],u[2]+v[2],.053*n));
      }
      return mid.get(k);
    }
    function part(a,b,d,n){
      if(n){
        const u=half(a,b,n),v=half(b,d,n),w=half(d,a,n);
        part(a,u,w,n-1);part(b,v,u,n-1);part(d,w,v,n-1);part(u,v,w,n-1);
      }else faces.push([a,b,d,r()]);
    }
    for(const s of [-1,1]){add(s,0,0,.24);add(0,s,0,.24);add(0,0,s,.24);}
    for(let i=0;i<8;i++){
      const a=i&1?3:0,b=i&2?4:1,d=i&4?5:2;
      if([1,2,4,7].includes(i))part(a,b,d,depth);else part(a,d,b,depth);
    }
    const model={verts,faces};cache.set(key,model);return model;
  }
  function asteroid(c,model,x,y,z,w,h,d,angle,side){
    if(z+d*1.25<.35)return;
    const cs=cos(angle),sn=sin(angle);
    const pts=model.verts.map(([a,b,e])=>{
      const u=x+w*(a*cs-e*sn+.23*b),v=y+b*h,q=z+d*(a*sn+e*cs);
      const k=318/Math.max(.15,q);
      return [340+u*k,150+v*k,u,v,q];
    });
    const lit=[];
    for(const [i,j,k,tint] of model.faces){
      const a=pts[i],b=pts[j],e=pts[k];
      if(Math.max(a[4],b[4],e[4])<=.15 || Math.min(a[0],b[0],e[0])>690 || Math.max(a[0],b[0],e[0])<0 ||
        Math.min(a[1],b[1],e[1])>325 || Math.max(a[1],b[1],e[1])<0)continue;
      if((b[0]-a[0])*(e[1]-a[1])>(e[0]-a[0])*(b[1]-a[1]))continue;
      const u=b[2]-a[2],v=b[3]-a[3],g=b[4]-a[4],m=e[2]-a[2],n=e[3]-a[3],o=e[4]-a[4];
      const nx=v*o-g*n,ny=g*m-u*o,nz=u*n-v*m;
      const sun=unit((-.66*side*nx-.66*ny+.35*nz)/Math.hypot(nx,ny,nz));
      const l=.87+tint*.22;
      const col='rgb('+[19+sun*148,19+sun*126,34+sun*106].map(f=>Math.round(f*l)).join(',')+')';
      lit.push({a,b,e,col,z:a[4]+b[4]+e[4],tint});
    }
    lit.sort((a,b)=>b.z-a.z);
    for(const {a,b,e,col,tint} of lit){
      poly(c,[a,b,e],col,col,.68);
      if(d<1 || Math.abs((b[0]-a[0])*(e[1]-a[1])-(e[0]-a[0])*(b[1]-a[1]))<120)continue;
      const x=mix(a[0],b[0],tint),y=mix(a[1],b[1],tint);
      poly(c,[a,[x,y],[mix(x,e[0],.57),mix(y,e[1],.57)]],tint>.57?'#05082132':'#e7d2b618');
      if(tint>.69)line(c,a[0],a[1],x,y,'#ffe5bf48',.6);
    }
  }
  function passage(c,t,a,gap,split,turn){
    const k=gap?unit(a/3.04):0;
    const dist=12.8-18*k**1.36+(split?2.6:0);
    const offset=turn*(split?3:.42)+.18*sin(t*1.7);
    const r=rnd(953);
    glow(c,372,59,94,'250,193,129',.33);
    oval(c,372,59,3.8,3.8,'#fff5cf');
    for(let i=0;i<32;i++){
      const s=i%2?1:-1,z=dist+6+r()*21;
      const size=.06+r()**3*.72;
      asteroid(c,rubble(100+i,1),offset+s*(1.9+r()*14),r()*16-8,z,size,size*.84,size*.73,t*.1+i,s);
    }
    // Die unbewegte Ferne vor dem Manöver einmal berechnen. Im Spalt und
    // beim Ausweichen wird jede Fläche aus der neuen Kameraposition projiziert.
    function rocks(g,dx){
      asteroid(g,rubble(41,4),dx-6.49,1.39,dist+1.6,4.91,4.4,3.67,-.4,-1);
      asteroid(g,rubble(29,4),dx+6.21,-1.03,dist,4.76,3.84,3.32,0,1);
    }
    if(!gap&&!split)c.drawImage(layer('rocks',g=>rocks(g,0)),offset*22,0,680,320);
    else rocks(c,offset);
    for(let i=0;i<12;i++){
      const s=i%2?1:-1,z=dist-1-r()*5,sz=.05+r()*.21;
      asteroid(c,rubble(190+i,1),offset+s*(1.45+3.1*r()),r()*9-4.5,z,sz,sz*.72,sz*.86,t*.3+i,s);
    }
  }
  function flight(c,p,t,a){
    const id=p.scene, gap=id==='gap', loop=id==='loop', end=id==='break', signal=id==='answer';
    const split=id==='bait'||loop, hit=id!=='pirates', k=smooth(a/2.5);
    const page=Number(p.el.dataset.page);
    const second=loop?smooth((a-1.42)/2.22):0;
    const turn=loop?.86*(sin(PI*smooth(a/1.42))-sin(PI*second)):.18*sin(t*1.3);
    const divert=id==='bait'?smooth(a/2):loop?1:0;
    const join=loop?smooth((a-1.6)/1.14):0;
    c.save();c.translate(340,160);c.rotate(-turn*.23);c.scale(1.16,1.16);c.translate(-340,-160);
    space(c,680,320,t,803,[blue,'96,68,124']);
    if(!signal&&!end)passage(c,t,a,gap,split,turn);
    const r=rnd(837);
    for(let i=0;i<140;i++){
      const z=(r()+t*(gap?.77:.22))%1,q=tau*r(),h=z*z*390;
      line(c,340+cos(q)*h,144+sin(q)*h,340+cos(q)*(h+z*9),144+sin(q)*(h+z*9),'#d0e7ff63',.64);
    }
    const x=gap?344+sin(a*3.1)*7+15*(1-smooth(a/.85)):431+sin(t*1.4)*12, y=gap?128+13*cos(a*3):146+cos(t*2)*9;
    const retreat=end?smooth(a/1.6):0;
    const xx=gap?359+11*sin(a*2.35)-12*k:245+turn*98+13*cos(t)-divert*62+join*95;
    const yy=222+sin(t*2)*9-(gap?32*k:0)-divert*39;
    const escape=loop?smooth((a-.6)/2.2):0;
    const tx=mix(x,354,escape),ty=mix(y,106,escape);
    for(const s of [-1,1]){
      const pursuit=s<0?divert:join;
      const X=mix(340+s*(82+retreat*277)+turn*106,xx+s*62,pursuit);
      const Y=86+19*sin(t+s)+pursuit*13;
      if(!gap)fighter(c,X,Y,12-8*retreat,PI*(1-retreat)+s*.24,s*.41-turn*.48,.16,.85,0,t,true);
      if(!gap&&!signal&&!end && (hit || page===26)){
        const f=(t*1.75+s*.23)%1;
        const aim=id==='cover'?xx:mix(tx,xx,pursuit),height=id==='cover'?yy:mix(ty,yy,pursuit);
        line(c,mix(X,aim,f),mix(Y,height,f),mix(X,aim,f+.08),mix(Y,height,f+.08),'#ff7952',1.65);
      }
    }
    const size=gap?17-10*k:26-16*escape;
    fighter(c,tx,ty,size,.22*cos(t),-.26+.3*sin(t),-.18,hit?0:.93,0,t);
    if(hit&&!signal&&!end){
      for(let i=0;i<38;i++){
        const f=(t*1.4+r())%1;
        const dx=(r()-.5)*28,dy=12+27*r();
        line(c,tx+f*dx,ty+f*dy,tx+(f+.1)*dx,ty+(f+.1)*dy,'#ffb35a9c',.8);
      }
      glow(c,tx,ty,11+(id==='hit'?83*(1-smooth(a/.9)):0),gold,.86);
    }
    if(id==='cover'){
      const f=(t*2)%1;
      for(const s of [-1,1])line(c,mix(xx,340+s*82,f),mix(yy,86,f),mix(xx,340+s*82,f+.11),mix(yy,86,f+.11),'#8febff',1.8);
    }
    fighter(c,xx,yy,gap?32:48,.21*sin(t*1.5)+turn*.6,gap?-.66+.87*k+.08*sin(t*2):turn+.23*sin(t*2),-.29,.96,0,t);
    if(signal){
      // Zwei kurze Zeichen von Blau Eins, die lange Antwort kommt von Blau Zwei.
      const flash=(x,y,k)=>{
        glow(c,x,y,78,blue,k*.84);glow(c,x,y,13,'255,255,255',k);
        line(c,x-36,y,x+36,y,'rgba(188,236,255,'+.8*k+')',1.55);
      };
      flash(tx,ty,exp(-((a-.83)**2)*55)+exp(-((a-1.44)**2)*55));
      flash(xx,yy,smooth((a-1.97)/.19)*(1-smooth((a-2.95)/.24)));
    }
    if(end){
      const flash=smooth(a/.51);
      glow(c,340,125,255,gold,flash*.9);
      line(c,0,125,680,125,'rgba(255,230,160,'+flash*.76+')',1.5);
      glow(c,340,125,33,'255,255,243',flash);
    }
    c.restore();
  }
  function arch(c,x,y,w,h,fill,edge,width=.8){
    c.beginPath();c.moveTo(x-w,y);c.lineTo(x-w,y-h+w);
    c.arc(x,y-h+w,w,PI,tau);c.lineTo(x+w,y);paint(c,fill,edge,width);
  }
  function palace(c,day){
    const dark=day?'#4c3445':'#16172d',rim=day?'#fab679':'#b28b76';
    const metal=(x,w)=>grad(c,x-w,0,x+w,0,'#1c1b33',dark,'#826259',rim,'#503749');
    function tower(x,y,w,h){
      box(c,x-w,y,w*2,h,metal(x,w));
      for(let j=0;j<4;j++){
        box(c,x-w-2,y+j*h/4,2*w+4,2,'#251d34');
        for(let i=-2;i<=2;i++)arch(c,x+i*w*.35,y+j*h/4+h*.19,w*.085,h*.13,i%2?'#ffcd86':'#342439','#f6b98288');
      }
      c.beginPath();c.moveTo(x-w-3,y);
      c.bezierCurveTo(x-w-4,y-w*1.25,x-w*.25,y-w*.98,x,y-w*1.87);
      c.bezierCurveTo(x+w*.25,y-w*.98,x+w+4,y-w*1.25,x+w+3,y);
      paint(c,metal(x,w+3),rim);
      for(let i=-2;i<=2;i++)line(c,x,y-w*1.6,x+i*w*.36,y,'#ffdea45c',.68);
      line(c,x,y-w*1.4,x,y-w*2.35,rim,1.4);
      oval(c,x,y-w*2.35,1.4,1.4,'#ffe9b6');glow(c,x,y-w*2.35,9,gold,.74);
    }
    for(const s of [-1,1]){
      tower(340+147*s,131,12,135);
      tower(340+74*s,106,14,160);
    }
    tower(340,129,43,130);
    box(c,190,154,300,116,dark);
    for(let i=0;i<3;i++){
      const y=188+33*i;
      box(c,185,y-35,310,4,'#24192c');line(c,185,y-35,495,y-35,rim);
      for(let j=0;j<19;j++){
        const x=205+j*15;
        arch(c,x,y,5,26,grad(c,0,y-23,0,y,'#322339',j%3?'#d87b49':'#ffce87'),rim);
        line(c,x,y-25,x,y,'#493044');line(c,x-5,y-17,x+5,y-17,'#493044');
      }
    }
    for(const s of [-1,1])tower(340+s*111,92,19,179);
    arch(c,340,270,33,145,metal(340,34),rim,2);
    arch(c,340,270,23,96,'#161326','#c38f5b',2);
    arch(c,341,171,10,31,'#ffdc99','#e49857',2);
    for(let i=0;i<5;i++)box(c,293-i*4,252+i*3,94+i*8,2,rim);
  }
  function approach(c,t,a){
    const k=smooth(a/5.05), settle=unit((a-5.05)/1.1), wind=sin(t*1.4);
    const city=layer('dusk',g=>{
      box(g,0,0,680,320,grad(g,0,0,0,205,'#12162f','#4b4266','#b36868','#f4ac71'));
      const r=rnd(521);
      for(let i=0;i<170;i++)box(g,r()*680,r()*121,.8,.8,'#ffffe4b0');
      oval(g,489,116,43,43,'#ffdb98');glow(g,489,116,135,gold,.62);
      for(let i=0;i<100;i++)box(g,r()*680,r()*88+71,12+r()*90,r()*2,'#ffdc9d20');
      for(let j=0;j<3;j++)for(let i=0;i<54;i++){
        const x=i*13,y=114+r()*65+j*22;
        box(g,x,y,16,120,['#965768','#68425a','#392c46'][j]);
        for(let l=0;l<12;l++)if(r()>.3)box(g,x+3+l%2*6,y+l*5,3,1.4,'#ffda967d');
      }
      g.translate(-41,-13);g.scale(.86,.86);palace(g,false);
    });
    c.drawImage(city,-12-24*k,-6,725,326);
    for(let i=0;i<6;i++){
      const x=(t*(6+i)+i*127)%720-20;
      line(c,x,105+9*i,x+13,105+9*i,'#ffebc397',.8);
    }
    const deck=layer('deck',g=>{
      box(g,0,205,680,115,grad(g,0,205,0,320,'#877078','#393649','#151827'));
      for(let j=-19;j<=19;j++)line(g,340+j*21,205,340+j*90,320,'#231d30',1.25);
      for(let i=1;i<12;i++)line(g,0,205+i*i,680,205+i*i,'#efa78856');
      for(const rad of [206,197,173,165,73])oval(g,348,257,rad,rad*.187,null,rad===197?'#ffca75':'#bd9671',rad===173?3:.86);
      for(let i=0;i<52;i++){
        const th=i*tau/52;
        line(g,348+181*cos(th),257+34*sin(th),348+191*cos(th),257+36*sin(th),'#eacda9',i%4?1:3.2);
      }
      for(let i=0;i<19;i++){
        const x=i*38;
        box(g,x-2,193,4,14,'#151727');box(g,x-2,193,4,2,'#ffdb8d');
        glow(g,x,194,10,gold,.65);
      }
      line(g,0,196,680,196,'#342640',2);
    });
    c.drawImage(deck,-34+34*k,0,680+34*(1-k),320);
    const scale=13+59*k, x=52+296*(1-(1-unit(a/5.05))**2), floor=209+48*k;
    const compression=sin(settle*PI*2)*exp(-settle*3)*.17;
    const h=161*(1-k), y=floor-h-scale*(.62-compression);
    const power=(1-smooth((a-4.9)/1.45))*.89;
    for(let j=0;j<9;j++)oval(c,x+54*(1-k),floor,scale*(1.19+j*(.065+.09*(1-k))),scale*(.18+j*.021), 'rgba(11,10,23,'+(.03+.16*k)+')');
    const dust=smooth((a-3.7)/1.25)*(1-smooth((a-5.25)/1.8));
    for(const s of [-1,1]){
      const gx=x+s*scale*.61;
      glow(c,gx,floor,53,blue,dust*.56);
      line(c,gx,y,gx,floor,'rgba(168,222,255,'+.44*dust+')',4);
    }
    fighter(c,x,y,scale,1.92+1.01*k,.41*(1-k),-.12+.27*(1-k),power,smooth((a-2.45)/1.72)-compression*2,t);
    const r=rnd(918);
    for(let i=0;i<175;i++){
      const f=(t*.63+r())%1, u=x+(i%2?1:-1)*(29+f*148), v=floor+5-r()*f*33;
      oval(c,u,v,3+f*23,1+f*4,'rgba(254,201,155,'+dust*(1-f)*.097+')');
    }
    for(const s of [-1,1]){
      const u=340+s*(275+22*k);
      box(c,u-7,248,14,72,'#161428');box(c,u-10,250,20,6,'#ab744f');
      glow(c,u,248,29,gold,.62+.2*wind);oval(c,u,248,5,2,'#ffe8b7');
    }
  }
  function metal(c,x,r){
    return grad(c,x-r,0,x+r,0,'#79431c','#f9b354','#fff2bc','#b57529','#794620','#ffdb77','#9f5d27');
  }
  function gem(c,x,y,r){
    poly(c,[[x,y-r],[x+r*.69,y],[x,y+r],[x-r*.69,y]],'#0b4961','#ffdc80',.8);
    poly(c,[[x,y-r],[x,y+r],[x-r*.69,y]],'#55dfde');
    line(c,x,y-r,x+r*.57,y,'#fff6bd',.76);
  }
  function diadem(c,x,y,t,power){
    c.save();c.translate(x,y);
    const alloy=metal(c,0,42);
    oval(c,0,-6,42,7,'#291c2b','#e6ac50',1.8);
    for(let i=-3;i<=3;i++){
      const u=i*11.4, h=20+(3-Math.abs(i))*3+(i===0?8:0), v=-u*u*.0028;
      poly(c,[[u-7,v-5],[u-4,v-h*.59],[u,v-h],[u+4,v-h*.59],[u+7,v-5]],alloy,'#ffec9d',.84);
      gem(c,u,v-h*.59,i?3.5:6.4);
      oval(c,u,v-h,1.3,1.3,'#fff3bb');
    }
    for(let i=0;i<82;i++){
      const u=i-41,v=-u*u*.0028;
      box(c,u,v-10,1.18,11,alloy);
      if(i%4===0)box(c,u,v-7,.85,4,'#563815');
    }
    for(const dy of [-10,-2,0]){
      c.beginPath();c.moveTo(-41,dy-4.7);c.quadraticCurveTo(0,dy+4.7,41,dy-4.7);paint(c,null,'#fff0ac',1);
    }
    gem(c,0,-8,8);
    glow(c,0,-9,24,blue,.25+power*.65);
    glow(c,29*sin(t*1.41),-8,8,'255,252,205',.7);
    c.restore();
  }
  function chamber(c){
    box(c,0,0,680,320,grad(c,0,0,0,264,'#040919','#24355a','#ae7950'));
    for(let i=0;i<8;i++){
      const w=278-i*24;
      arch(c,340,232,w,w+55,'#151c36','#976d47',2);
      arch(c,340,232,w-6,w+49,null,'#f8cb855e');
    }
    arch(c,340,226,100,213,grad(c,0,0,0,192,'#080e28','#395085','#ffb976'),'#fcc47d',2);
    for(let i=0;i<36;i++){
      const a=i*PI/18;
      line(c,340+72*cos(a),111+72*sin(a),340+95*cos(a),111+95*sin(a),'#ffd28966',i%3?.55:2);
    }
    for(const r of [69,74,89,95])oval(c,340,111,r,r,null,'#ffd484ad');
    for(const s of [-1,1])for(let i=0;i<4;i++){
      const x=340+s*(122+62*i),w=10+3*i;
      box(c,x-w,0,2*w,233,grad(c,x-w,0,x+w,0,'#05091b','#485071','#1c203a','#090b1b'));
      for(let j=-2;j<=2;j++)line(c,x+j*w*.34,0,x+j*w*.34,226,'#bf986652',.83);
      for(const y of [26,32,175,180,210,217,221])box(c,x-w-4,y,2*w+8,3,metal(c,x,w));
      const b=x+s*31;
      poly(c,[[b-14,0],[b+14,0],[b+14,109],[b,132],[b-14,109]],'#391934','#ce935a');
      gem(c,b,78,11);
      oval(c,b,78,10,19,null,'#ffdc8777');
    }
    box(c,0,229,680,91,grad(c,0,229,0,320,'#635470','#18152b','#070b17'));
    for(let i=-9;i<=9;i++)line(c,340+i*25,229,340+i*78,320,'#ffd58449');
    for(let i=0;i<4;i++){
      const w=112+i*43;
      box(c,340-w,236+i*13,2*w,13,grad(c,0,236+i*13,0,249+i*13,'#504159','#191727','#070919'));
      line(c,340-w,236+i*13,340+w,236+i*13,'#d7ad73');
    }
  }
  function courtier(c,x,y,h,s,bow,i){
    c.save();c.translate(x,y);c.scale(s*h/150,h/150);
    const v=bow*17;
    poly(c,[[-25,0],[-19,-104+v],[5,-126+v],[20,-94+v],[25,0]],grad(c,-24,0,22,0,'#070a19',i%2?'#271931':'#132339','#060919'),'#79553f');
    for(let j=-2;j<=2;j++)line(c,j*5,-88+v,j*8,0,'#ebaf6b24');
    c.save();c.translate(v*.86,v-131);c.rotate(bow*.85);
    oval(c,0,0,11,17,'#171221','#c48751');
    poly(c,[[7,-7],[14,2],[9,4],[8,11],[3,15]],'#8f5840');
    c.restore();
    poly(c,[[-18,-106+v],[5,-94+v],[18,-104+v]],null,'#dbad69',2);
    line(c,-13,-93+v,9,-67+v,'#563e44',10);gem(c,5,-91+v,4);
    c.restore();
  }
  function ritual(c,p,t,a){
    const id=p.scene, wide=id==='threshold'||id==='council', placed=id==='place', rise=id==='rise', lift=id==='crowned';
    const down=placed?smooth(a/1.48):lift||rise?1:0;
    const up=rise?1:lift?smooth(a/1.82):0, seat=rise?1:lift?smooth((a-1.82)/.72):0;
    const release=rise?1:lift?smooth((a-2.6)/1.27):0;
    const light=placed?smooth((a-1.41)/.8):lift||rise?1:0;
    const zoom=wide?(id==='threshold'?1+.11*smooth(a/4):1.13):1.48-.29*up-.10*release;
    c.translate(340,148);c.scale(zoom,zoom);c.translate(-340,-146+13*up*(1-release));
    c.drawImage(layer('hall',chamber),0,0,680,320);
    glow(c,340,111,125,gold,.3+light*.51);
    for(let i=0;i<30;i++){
      const ang=t*.034+i*tau/30;
      poly(c,[[340,111],[340+218*cos(ang),111+218*sin(ang)],[340+218*cos(ang+.072),111+218*sin(ang+.072)]],
        'rgba(255,230,151,'+(.022+.071*light)+')');
    }
    for(const s of [-1,1])for(let i=0;i<5;i++){
      const bow=rise?1-smooth(a/.91):lift?smooth((a-2.61-i*.18)/1.14):0;
      courtier(c,340+s*(97+i*46),234+16*i,118+i*16,s,bow,i);
    }
    const r=rnd(953);
    for(let j=0;j<93;j++){
      const u=162+r()*356+sin(t*.4+j)*7,v=230-(r()*230+t*(4+r()*8))%230;
      box(c,u,v,1,1,'#ffde9880');
    }
    // Schulter, Kopf und Diadem teilen sich denselben Bezugspunkt.
    c.translate(340,0);
    const breath=sin(t*1.95)*.85, head=94+breath;
    poly(c,[[-71,264],[-60,156],[-46,144],[-18,132],[18,132],[46,144],[60,156],[71,264]],
      grad(c,-72,0,72,0,'#181426','#473950','#12192f','#202442','#090f1f'),'#ffc47b',1.2);
    for(const s of [-1,1]){
      poly(c,[[s*16,132],[s*39,143],[s*17,190],[0,166]],'#311e31','#e5b467',1.6);
      for(let i=0;i<3;i++)line(c,s*42,149+i*4,s*54,157+i*4,'#f5c46e',2);
    }
    gem(c,0,169,9);
    c.save();c.translate(0,head);
    box(c,-13,22,26,23,'#693b34');
    oval(c,0,6,25,32,'#201424','#f7b976',1.7);
    poly(c,[[-20,-1],[-13,-11],[13,-8],[20,-3],[18,22],[6,37],[-5,37],[-18,22]],
      grad(c,-19,0,20,0,'#f4af71','#9c5744','#663533','#37202b','#ad6647'));
    for(const s of [-1,1]){
      line(c,s*5,10,s*15,8,'#251422',2.45);
      line(c,s*7,13,s*13,12,'#ffc78c',.84);
      line(c,s*18,-9,s*21,14,'#291929',3);
    }
    poly(c,[[0,13],[-3,22],[2,22]],null,'#d68c5e',1);
    line(c,-5,28,5,28,'#441d26',1.4);
    c.restore();
    // Sockel mit passgenauer Fassung, danach berühren nur die Finger den Reif.
    const accepting=wide?(Number(p.el.dataset.page)===77?smooth((p.still?8:t-(p.lineAt??p.since))/2.14):0):1;
    const y=mix(mix(178,211,down),head-30,up)+30*seat;
    const present=1-accepting;
    const fit=1-.28*up, hx=40*fit+release*39, hy=mix(y-9,207,release);
    for(const s of [-1,1]){
      const elbow=57+22*up*(1-release),ey=mix(199,133,up)+release*65;
      c.lineCap='round';
      const pts=[[s*46,157],[s*elbow,ey],[s*hx,hy+present*31]];
      for(const [color,w] of [['#c99860',22],['#19172e',20],['#373148',13]])poly(c,pts,null,color,w);
      c.lineCap='butt';
      oval(c,s*hx,hy+present*31,8,11,'#aa6347','#ffcf89');
    }
    box(c,-56,215,112,92,grad(c,-56,0,56,0,'#141224','#545064','#1a2032','#0f0b20','#39354b'));
    for(let i=-2;i<=2;i++)line(c,i*19,225,i*19,300,'#e1ae6e88',1.5);
    oval(c,0,217,63,12,metal(c,0,63));
    oval(c,0,213,59,11,'#292438','#fcdb94',2);
    oval(c,0,210,43,6,'#0c0b1c','#936642',1.5);
    if(light){
      glow(c,0,209,71,blue,light*.87);
      for(let i=0;i<13;i++)line(c,-41+i*6.8,209,-53+i*8.9,173+12*sin(i+t*2),'rgba(136,221,255,'+.44*light+')',.86);
    }
    if(wide && present>0){
      const dx=-127*present;
      c.save();c.translate(dx,0);
      c.globalAlpha=1-smooth((accepting-.8)/.2);
      for(const s of [-1,1]){
        line(c,-82,159+s*10,s*41,190,'#2d1730',17);
        oval(c,s*41,190,10,6,'#ac6748');
      }
      oval(c,0,185,55,9,'#75213c','#ffc973',1);
      c.restore();
    }
    c.save();c.translate(-127*present,0);c.scale(fit,1);diadem(c,0,y,t,light);c.restore();
    c.save();c.translate(0,present*31);
    for(const s of [-1,1])for(let i=0;i<4;i++){
      line(c,s*(hx+3),hy-5+3*i,s*(hx-6+i*.7),hy-4+3*i,'#573231',3.3);
      line(c,s*(hx+3),hy-5+3*i,s*(hx-6+i*.7),hy-4+3*i,'#e19763',2.2);
    }
    c.restore();
    gem(c,0,240,12);
    if(seat)glow(c,0,head-9,80,gold,seat*.48);
  }
  // Die acht Stadtviertel teilen sich eine Perspektive. Jede Straße, jedes
  // Fenster und auch der Ratssaal haben ihren eigenen Stromkreis.
  function metropolis(c,t,black,zoom){
    box(c,0,0,680,320,grad(c,0,0,0,320,'#080e20','#152239','#070c19'));
    c.save();
    c.translate(340,166+zoom*25);c.scale(1+zoom*1.35,1+zoom*1.35);
    const r=rnd(278),rot=.025*sin(t*.23);
    const districts=[];
    for(let i=0;i<8;i++){
      const theta=tau*i/8+rot, power=1-smooth((black-.045*i)/.63);
      districts.push(power);
      const arc=(radius,f)=>[radius*cos(theta+f),radius*sin(theta+f)*.49];
      const sector=[];
      for(let n=0;n<=14;n++)sector.push(arc(268,-.365+n*.73/14));
      for(let n=14;n>=0;n--)sector.push(arc(53,-.34+n*.68/14));
      poly(c,sector,'#222e42','#50617c',.85);
      for(const rad of [63,104,161,214,258]){
        const pts=[];
        for(let n=0;n<=25;n++)pts.push(arc(rad,-.35+n*.7/25));
        poly(c,pts,null,'rgba(255,201,129,'+power*.87+')',.9);
      }
      for(const a of [-.32,-.13,.1,.31]){
        const [x,y]=arc(61,a),[u,v]=arc(260,a);
        line(c,x,y,u,v,'rgba(163,215,255,'+.64*power+')',1);
      }
      glow(c,...arc(176,0),87,i%2?gold:blue,.16*power);
    }
    const towers=[];
    for(let i=0;i<8;i++)for(let row=0;row<5;row++){
      const count=3+row*2;
      for(let j=0;j<count;j++){
        const a=tau*i/8+rot+.61*((j+.5)/count-.5),d=81+row*40+r()*12;
        towers.push({x:d*cos(a),y:d*sin(a)*.49,w:3+r()*5,h:5+r()**3*29,i,lit:r()});
      }
    }
    function hall(){
      const power=1-smooth(black/.86);
      for(let i=0;i<4;i++)oval(c,0,14-i*3,49-i*4,15-i,'#141829','#a29380',.82);
      arch(c,0,5,29,55,'#252742','#c29c73',1.25);
      for(let i=-4;i<=4;i++){
        box(c,i*6-1,-29,2,34,'#797181');
        box(c,i*6+1,-25,2,25,'rgba(255,204,115,'+power+')');
      }
      oval(c,0,-29,32,7,'#262b3c','#beab90');
      c.beginPath();c.arc(0,-29,30,PI,tau);paint(c,metal(c,0,32),'#c99663');
      for(let i=-3;i<=3;i++)line(c,0,-58,7*i,-29,'#403854',.8);
      line(c,0,-58,0,-69,'#e1bd79',1.2);
      glow(c,0,-64,21,gold,.74*power);

    }
    towers.sort((a,b)=>a.y-b.y);
    let above=false;
    for(const {x,y,w,h,i,lit} of towers){
      if(!above&&y>12){hall();above=true;}
      const power=districts[i];
      box(c,x-w,y-h,w*2,h,'#10182b');
      box(c,x,y-h,w,h,'#1c2436');
      poly(c,[[x-w,y-h],[x,y-h-w*.38],[x+w,y-h],[x,y-h+w*.38]],'#45516a');
      for(let j=3;j<h;j+=3.6){
        box(c,x-w+1,y-j,w-1,1.24,'rgba(255,197,122,'+power*(.48+.5*lit)+')');
        if(lit>.32)box(c,x+1,y-j,w*.62,1,'rgba(160,218,248,'+.7*power+')');
      }
    }
    c.restore();
    box(c,0,0,680,320,'rgba(2,7,24,'+black*.29+')');
  }
  function blackout(c,p,t,a){
    const u=p.still?8:Math.max(0,t-(p.lineAt??p.since));
    const dark=p.scene==='underhall',returning=p.scene==='allclear';
    const black=dark?1:returning?1-smooth(a/1.94):Number(p.el.dataset.page)===105?smooth((u-1.42)/1.82):0;
    const descent=dark?smooth(a/2.42):0;
    c.save();c.translate(0,-descent*320);
    if(descent<1)metropolis(c,t,black,dark?descent:0);
    if(dark){
      c.translate(0,320);
      box(c,0,0,680,320,grad(c,0,0,0,320,'#070d19','#2c2230','#0c101c'));
      const r=rnd(943);
      for(let i=0;i<350;i++){
        const x=r()*680,y=r()*320,w=4+r()*62;
        poly(c,[[x-w,y+8],[x,y-w*.62],[x+w,y],[x+w*.61,y+14]],i%2?'#383044':'#211f31','#101723',.6);
      }
      const power=smooth((a-1.64)/1.62);
      for(let i=0;i<5;i++)arch(c,340,260,131-i*10,240-i*11,i%2?'#212331':'#121523','#796a66',1.4);
      line(c,340,60,340,260,'#766774',2);
      for(let i=0;i<24;i++){
        const b=i*tau/24;
        glyph(c,340+72*cos(b),157+72*sin(b),6,.22+power*.77,41+i,'250,211,151');
      }
      const beam=power*(.86+.12*sin(4*t));
      glow(c,340,154,199,'170,132,255',beam*.86);
      c.save();c.globalAlpha=.18+.82*beam;ST.Patrol.insignia(c,340,154,1.63,'#fff5b9');c.restore();
      for(let i=0;i<7;i++){
        const w=108+i*17;
        box(c,340-w,260+i*10,w*2,11,'#1a1725');
        line(c,340-w,260+i*10,340+w,260+i*10,'rgba(243,192,132,'+.72*beam+')',1.45);
      }
      for(let i=0;i<65;i++)box(c,190+r()*300,242-(t*8+r()*174)%174,1.2,1.2,'rgba(255,243,210,'+beam+')');
      glow(c,340,258,84,gold,beam*.7);
    }
    c.restore();
  }
  // Zwei Entwürfe auf demselben Tisch. Erst die Wahl im Planetenfenster
  // beauftragt eine Schicht. Die Projektionen nehmen keinen Bau vorweg.
  function diorama(c,t,mode){
    const dig=mode==='dig';
    const hue=dig?blue:gold;
    const edge=dig?'#8cddff':'#ffce87';
    for(let i=0;i<4;i++)oval(c,0,7-i*3,107-i*4,24-i,'#14192b',i===3?edge:'#515573',1);
    for(let i=0;i<12;i++){
      const b=i*tau/12+t*.12;
      line(c,83*cos(b),-2+17*sin(b),92*cos(b),-2+20*sin(b),edge,.9);
    }
    const r=rnd(144);
    if(dig){
      arch(c,0,-8,59,135,'#131d30','#66aad2',2);
      arch(c,0,-8,50,126,'#101427','#587c9b',2);
      ST.Patrol.insignia(c,0,-88,1.08,'#ffe9a8');
      for(let i=0;i<68;i++){
        const x=r()*139-69,y=-53+44*i/68+Math.abs(x)*.19,w=5+r()*14;
        poly(c,[[x-w,y],[x-w*.44,y-12],[x+w*.64,y-9],[x+w,y+3],[x-w*.42,y+6]],
          i%2?'#203148':'#2e4861','#6b9bba',.8);
        line(c,x-w*.44,y-12,x-w*.14,y+3,'#8fbad1',.58);
      }
      for(let i=0;i<3;i++){
        const f=(t*.64+i/3)%1;
        oval(c,-4,-41,5+f*46,3+f*21,null,'rgba(162,244,255,'+.8*(1-f)+')',1.45);
      }
      glow(c,-4,-41,27,blue,.56+.2*sin(t*4));
    }else{
      // Bohrturm, Kreuzstreben, Förderkopf und Erzadern im Schnitt.
      for(let i=0;i<8;i++){
        const y=-13-i*17,w=47-i*4.6;
        box(c,-w,y,w*2,3,'#cb955c');
        for(const s of [-1,1]){
          line(c,s*w,y,s*(w-4.6),y-17,'#fada94',2.2);
          line(c,s*w,y,-s*(w-4.6),y-17,'#a98560',1.3);
        }
      }
      box(c,-18,-154,36,9,metal(c,0,18));
      const lift=sin(t*2.7)*11;
      line(c,0,-149,0,-19+lift,'#fce5a4',5);
      box(c,-11,-92+lift,22,32,metal(c,0,11));
      for(let i=0;i<6;i++)line(c,-6,-53+i*6+lift,6,-49+i*6+lift,'#e4be71',2.4);
      for(const s of [-1,1])for(let i=0;i<5;i++){
        const x=s*(50+7*i),y=-10+i*2,h=15+28*r();
        poly(c,[[x-7,y],[x-3,y-h],[x+5,y-h*.67],[x+8,y]],s<0?'#683e2f':'#333967',s<0?edge:'#b1c9ff');
        line(c,x-3,y-h,x+1,y,s<0?edge:'#b1c9ff');
      }
    }
    glow(c,0,-6,98,hue,.21);
  }
  function plans(c,p,t,a){
    const id=Number(p.el.dataset.page),u=p.still?8:Math.max(0,t-(p.lineAt??p.since));
    const showDrill=id>=107?(id===107?smooth(u/1.94):1):0;
    const focus=id===107?smooth(u/2.63):id===108?1:id===109?1-smooth(u/2.2):id===110?.5*smooth(u/1.8):0;
    const wide=id===110?smooth(u/2.2):0;
    const k=1.14-.14*wide;
    c.translate(340+122*(1-2*focus)*(1-wide),162);c.scale(k,k);c.translate(-340,-162);
    c.drawImage(layer('hall',chamber),0,0,680,320);
    box(c,-160,-30,1000,370,'rgba(3,8,24,.6)');
    courtier(c,278,223,174,1,.05+.015*sin(t),1);
    courtier(c,402,223,174,-1,.08+.02*sin(t+.6),0);
    // Die Vorsitzende deutet auf das zweite Modell.
    const hand=smooth(showDrill*2)*(1-wide);
    line(c,402,116,426,149,'#1c1730',13);
    line(c,426,149,423+47*hand,184-50*hand,'#58304c',11);
    oval(c,424+47*hand,184-50*hand,6,6,'#dd9b74');
    poly(c,[[-70,166],[750,166],[850,333],[-170,333]],grad(c,0,166,0,320,'#443347','#181d30','#0c1123'),'#bca171',2);
    for(let i=0;i<14;i++)line(c,55*i-15,167,84*i-175,320,'#fbe3af19');
    for(let i=0;i<6;i++)line(c,-120,176+i*25,800,176+i*25,'#fbe3af17');
    for(const s of [-1,1]){
      const alpha=s<0?1:showDrill;
      if(!alpha)continue;
      c.save();c.translate(340+s*157,241);
      c.globalAlpha=alpha*(.54+.46*(s<0?1-focus:focus)+wide*.1);
      const h=s<0?1:Math.max(.01,showDrill);
      c.scale(1,h);diorama(c,t,s<0?'dig':'mine');c.restore();
    }
    // Eine einzige Schichtmarke, am Schluss unentschieden in der Mitte.
    oval(c,340,271,31,13,'#231727','#ba8c53',2);
    oval(c,340,267,30,12,metal(c,340,30),'#ffeabc');
    gem(c,340,266,8);
  }
  function draw(c,p,t,a){
    c.save();
    switch(p.scene){
      case 'pirates':case 'hit':case 'cover':case 'gap':case 'bait':case 'loop':case 'answer':case 'break':
        flight(c,p,t,a);break;
      case 'landing':approach(c,t,a);break;
      case 'districts':case 'underhall':case 'allclear':blackout(c,p,t,a);break;
      case 'plans':plans(c,p,t,a);break;
      case 'threshold':case 'council':case 'socket':case 'place':case 'crowned':case 'rise':
        ritual(c,p,t,a);break;
      default:c.restore();return false;
    }
    c.restore();return true;
  }
  function retreat(c,p,picture,t,w,h){
    const box=picture.getBoundingClientRect(), fit=Math.min(box.width/680,box.height/320);
    const ox=box.left+box.width/2,oy=box.top+box.height/2;
    const target=p.match||{x:w/2,y:h/2,r:6};
    const blend=smooth((t-.32)/1.01), travel=smooth((t-.29)/4.59);
    const x=mix(ox,target.x,travel),y=mix(oy,target.y,travel);
    const r=h*.69*Math.pow(Math.max(1,target.r)/(h*.69),travel);
    c.save();
    c.globalAlpha=blend*(1-smooth((t-2.08)/2.31));
    c.drawImage(layer('stars',g=>space(g,680,320,1,883,[blue,'79,61,136'])),0,0,w,h);
    c.globalAlpha=blend*(1-smooth((t-4.39)/.94));
    glow(c,x,y,r*1.4,blue,.42);planet(c,x,y,r,p.planet,performance.now()/1000);
    if(blend<1){
      const k=fit*(1-.23*smooth(t/1.34));
      c.globalAlpha=1-blend;
      c.drawImage(picture,ox-k*340,oy-k*160,680*k,320*k);
    }
    c.restore();
  }
  ST.Film={draw,retreat,palace,surface,clear:()=>cache.clear()};
})();
