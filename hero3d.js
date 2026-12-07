/* Arclap site 3D scenes — rising building left, tower crane right, terrain band, red mouse-flare. Engine: wf2.js (WF2). */
(function(){var W=window.WF2;if(!W)return;
function siteScene(cvId,hostSel,theme,transparent,ink,wide){
  var cv=document.getElementById(cvId);if(!cv)return;
  var full=!cv.closest('.page-hero')&&cvId!=='cta3d'&&cvId!=='finder3d'&&cvId!=='adv3d';
  var cam={yaw:0,pitch:0.02,R:58,cy:4.5,cx:0,fov:0.45};
  var bl=W.building({w:5.5,d:5.5,floors:13,fh:1.25,seed:4});
  W.run(cvId,{theme:theme,transparent:transparent,ink:ink,build:function(){
    return {frame:function(t,mx,my){
      var asp=(cv.clientWidth||1200)/(cv.clientHeight||560),k=Math.max(1,Math.min(1.7,asp/2.14));if(wide)k=k*1.9;
      var m=new W.Model();
      m.append(W.terrain({seed:6,nx:Math.round(30*k),nz:6,w:48*k,d:10}),0,0,-2.0,3);
      var prog=Math.min(1,(t%10)/7);
      if(full){
      var off=m.append(bl,0.25,-17*k,-5.6,0);
      for(var i=off;i<m.V.length;i++){var n=m.V[i];if(n.br==null)continue;var ap=Math.max(0,Math.min(1,(prog-n.br*0.92)*3));n.a=(n.a==null?1:n.a)*ap;var d=Math.abs(n.br*0.92-prog+0.08);n.c=Math.max(0,1-d*9)*0.85;n.y-=(1-ap)*0.5;}
      m.append(W.crane({slew:2.8+Math.sin(t*0.12)*0.1,hookY:5+Math.sin(t*0.45)*2.5}),0,18*k,-5.6,-1);
      }
      var bx=(mx-0.5)*44*k,bw=4.5*Math.max(1,k*0.85);
      for(var i=0;i<m.V.length;i++){var n=m.V[i];var g=Math.max(0,1-Math.abs(n.x-bx)/bw);if(g>(n.c||0))n.c=g;}
      cam.yaw=(mx-0.5)*0.08;cam.pitch=0.02+(my-0.5)*0.03;
      return {V:m.V,E:m.E,cam:cam};}};}});
  var host=cv.closest(hostSel)||document.querySelector(hostSel);
  if(host)host.addEventListener('mousemove',function(e){cv.dispatchEvent(new MouseEvent('mousemove',{clientX:e.clientX,clientY:e.clientY}));});
}
siteScene('hero3d','.hero,.page-hero','light',false);
siteScene('cta3d','.cta-band','dark',true,[1,1,1]);
(function(){var cv=document.getElementById('notify3d');if(!cv)return;
var cam={yaw:0,pitch:0.16,R:21,cy:0.5,cx:0,fov:0.85};
W.run('notify3d',{theme:'dark',transparent:true,ink:[1,1,1],build:function(){
 return {frame:function(t,mx,my){
  var m=new W.Model();var NX=56,NZ=24,Wd=50,D=40;
  for(var r=0;r<=NZ;r++){var prev=-1;for(var c=0;c<=NX;c++){var x=-Wd/2+Wd*c/NX,z=-D/2+D*r/NZ;
   var y=Math.sin(x*0.3+t*0.6+r*0.18)*1.5+Math.cos(z*0.34-t*0.2)*1.1+Math.sin((x+z)*0.15)*0.8;
   var i=m.v(x,y,z,{s:1.3,a:0.5,dot:c%3===0});if(prev>=0)m.e(prev,i,0.3);prev=i;}}
  cam.yaw=t*0.05+(mx-0.5)*0.1;cam.pitch=0.12+(my-0.5)*0.03;
  return {V:m.V,E:m.E,cam:cam};}};
}});
var host=document.querySelector('.notifyb');
if(host)host.addEventListener('mousemove',function(e){cv.dispatchEvent(new MouseEvent('mousemove',{clientX:e.clientX,clientY:e.clientY}));});
})();
(function(){var cv=document.getElementById('herowave');if(!cv)return;
var cam={yaw:0,pitch:0.14,R:24,cy:0.5,cx:0,fov:0.8};
W.run('herowave',{theme:'light',transparent:true,build:function(){
 return {frame:function(t,mx,my){
  var m=new W.Model();var NX=64,NZ=20,Wd=64,D=34;
  for(var r=0;r<=NZ;r++){var prev=-1;for(var c=0;c<=NX;c++){var x=-Wd/2+Wd*c/NX,z=-D/2+D*r/NZ;
   var y=Math.sin(x*0.3+t*0.6+r*0.18)*1.5+Math.cos(z*0.34-t*0.2)*1.1+Math.sin((x+z)*0.15)*0.8;
   var i=m.v(x,y,z,{s:1.3,a:0.5,dot:c%3===0});if(prev>=0)m.e(prev,i,0.3);prev=i;}}
  cam.yaw=t*0.05+(mx-0.5)*0.1;cam.pitch=0.12+(my-0.5)*0.03;
  return {V:m.V,E:m.E,cam:cam};}};
}});
var host=document.querySelector('.page-hero');
if(host)host.addEventListener('mousemove',function(e){cv.dispatchEvent(new MouseEvent('mousemove',{clientX:e.clientX,clientY:e.clientY}));});
})();
/* pixel trail on hero: grid cells flash brand-red under the cursor and fade */
(function(){var cv=document.getElementById('heropix');if(!cv)return;var hero=cv.closest('.hero,.page-hero');if(!hero)return;
var ctx=cv.getContext('2d'),dpr=Math.min(devicePixelRatio||1,2),CS=23,cells={},live=false,raf=0,last=0;
function size(){cv.width=cv.clientWidth*dpr;cv.height=cv.clientHeight*dpr;}
addEventListener('resize',size);size();
function put(cx,cy,a){var k=cx+'_'+cy,c=cells[k];if(!c)cells[k]={x:cx,y:cy,a:a,l:1};else{c.a=Math.max(c.a,a);c.l=1;}}
hero.addEventListener('mousemove',function(e){var r=cv.getBoundingClientRect();if(e.clientY>r.bottom)return;
  var gx=Math.floor((e.clientX-r.left)/CS),gy=Math.floor((e.clientY-r.top)/CS);
  put(gx,gy,0.5+Math.random()*0.45);
  for(var i=0;i<3;i++)if(Math.random()<0.7)put(gx+((Math.random()*3)|0)-1,gy+((Math.random()*3)|0)-1,0.07+Math.random()*0.45);
  if(!live){live=true;last=performance.now();raf=requestAnimationFrame(tick);}});
function tick(now){var dt=Math.min(0.05,(now-last)/1000);last=now;
  ctx.clearRect(0,0,cv.width,cv.height);var any=false;
  for(var k in cells){var c=cells[k];c.l-=dt*1.15;if(c.l<=0){delete cells[k];continue;}any=true;
    ctx.fillStyle='rgba(229,33,60,'+(c.a*c.l*c.l).toFixed(3)+')';
    ctx.fillRect(c.x*CS*dpr+dpr,c.y*CS*dpr+dpr,CS*dpr-2*dpr,CS*dpr-2*dpr);}
  if(any)raf=requestAnimationFrame(tick);else{live=false;ctx.clearRect(0,0,cv.width,cv.height);}}
})();
})();
