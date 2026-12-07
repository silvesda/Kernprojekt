/* Arclap Wireframe Heroes v2 — real-3D perspective wireframe engine + accurate models */
(function(){
'use strict';
var RED=[0.898,0.129,0.235];

/* ---------- mat4 (column-major) ---------- */
function mul(a,b){var o=new Float32Array(16);for(var c=0;c<4;c++)for(var r=0;r<4;r++){var s=0;for(var k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;}
function perspective(fov,asp,n,f){var t=1/Math.tan(fov/2),o=new Float32Array(16);o[0]=t/asp;o[5]=t;o[10]=(f+n)/(n-f);o[11]=-1;o[14]=2*f*n/(n-f);return o;}
function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function nrm(a){var l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];}
function crs(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function lookAt(eye,ctr,up){var z=nrm(sub(eye,ctr)),x=nrm(crs(up,z)),y=crs(z,x);var o=new Float32Array(16);
  o[0]=x[0];o[4]=x[1];o[8]=x[2];o[1]=y[0];o[5]=y[1];o[9]=y[2];o[2]=z[0];o[6]=z[1];o[10]=z[2];
  o[12]=-dot(x,eye);o[13]=-dot(y,eye);o[14]=-dot(z,eye);o[15]=1;return o;}

/* ---------- model helpers ---------- */
function Model(){this.V=[];this.E=[];}
Model.prototype.v=function(x,y,z,o){var i=this.V.length;var n={x:x,y:y,z:z,c:0,s:2.0,a:1};if(o)for(var k in o)n[k]=o[k];this.V.push(n);return i;};
Model.prototype.e=function(a,b,al,c){this.E.push({a:a,b:b,al:al==null?0.34:al,c:c||0});};
Model.prototype.append=function(m,rot,tx,ty,tz){ // rot=yaw about Y, translate
  var off=this.V.length,ca=Math.cos(rot||0),sa=Math.sin(rot||0);
  for(var i=0;i<m.V.length;i++){var p=m.V[i];var x=p.x*ca+p.z*sa,z=-p.x*sa+p.z*ca;
    this.V.push({x:x+(tx||0),y:p.y+(ty||0),z:z+(tz||0),c:p.c,s:p.s,a:p.a,tag:p.tag,br:p.br});}
  for(var i=0;i<m.E.length;i++)this.E.push({a:m.E[i].a+off,b:m.E[i].b+off,al:m.E[i].al,c:m.E[i].c});
  return off;
};
function box(m,x0,x1,y0,y1,z0,z1,al){ // 12-edge box, returns 8 idx
  var p=[m.v(x0,y0,z0),m.v(x1,y0,z0),m.v(x1,y0,z1),m.v(x0,y0,z1),m.v(x0,y1,z0),m.v(x1,y1,z0),m.v(x1,y1,z1),m.v(x0,y1,z1)];
  var E=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  for(var i=0;i<E.length;i++)m.e(p[E[i][0]],p[E[i][1]],al==null?0.4:al);return p;
}

/* ---------- TERRAIN (clean low-poly grid) ---------- */
function terrain(opt){opt=opt||{};var m=new Model();
  var NX=opt.nx||26,NZ=opt.nz||18,W=opt.w||34,D=opt.d||24,y0=opt.y||-4;
  var seed=opt.seed||3;function h(x,z){return Math.sin(x*0.28+seed)*1.2+Math.cos(z*0.32+seed*1.3)*1.0+Math.sin((x+z)*0.16)*1.4;}
  var idx=[];
  for(var r=0;r<=NZ;r++){var row=[];for(var c=0;c<=NX;c++){
    var x=-W/2+W*c/NX,z=-D/2+D*r/NZ,y=y0+h(x,z);
    row.push(m.v(x,y,z,{s:1.6,a:0.9,dot:(c+r)%2===0}));
  }idx.push(row);}
  for(var r=0;r<=NZ;r++)for(var c=0;c<=NX;c++){
    if(c<NX)m.e(idx[r][c],idx[r][c+1],0.22);
    if(r<NZ)m.e(idx[r][c],idx[r+1][c],0.22);
    if(c<NX&&r<NZ)m.e(idx[r][c],idx[r+1][c+1],0.12);
  }
  m.terrainH=h;m.y0=y0;return m;
}

/* ---------- TOWER CRANE (accurate 3D lattice) ---------- */
function crane(opt){opt=opt||{};var slew=opt.slew||0,hook=opt.hookY==null?6:opt.hookY;
  var m=new Model();var mw=0.7,H=15,seg=1.25,rings=Math.round(H/seg);
  // mast: 4 corner rails + rings + X-braces per face
  var cor=[[mw,mw],[mw,-mw],[-mw,-mw],[-mw,mw]];var lvl=[];
  for(var i=0;i<=rings;i++){var y=i*seg,row=[];for(var k=0;k<4;k++)row.push(m.v(cor[k][0],y,cor[k][1],{s:1.6}));lvl.push(row);}
  for(var i=0;i<=rings;i++)for(var k=0;k<4;k++)m.e(lvl[i][k],lvl[i][(k+1)%4],0.3); // rings
  for(var i=0;i<rings;i++)for(var k=0;k<4;k++){m.e(lvl[i][k],lvl[i+1][k],0.42);m.e(lvl[i][k],lvl[i+1][(k+1)%4],0.18);} // verticals+diag
  var top=lvl[rings];
  // rotating assembly (apex, jib, counter-jib, cathead) built local then rotated by slew
  var rot=new Model();var ap=rot.v(0,3.2,0,{s:2.4}); // cathead apex above mast top
  var mt=[[mw,mw],[mw,-mw],[-mw,-mw],[-mw,mw]].map(function(p){return rot.v(p[0],0,p[1]);});
  for(var k=0;k<4;k++)rot.e(ap,mt[k],0.4);
  // jib +X triangular truss (two bottom chords z=±0.55 at y=0.1, one top chord z=0 at y=0.9)
  var JL=13,js=1.3,jn=Math.round(JL/js);var bt=[],tp=[];
  for(var i=0;i<=jn;i++){var x=1.0+js*i;bt.push([rot.v(x,-0.1,0.55),rot.v(x,-0.1,-0.55)]);tp.push(rot.v(x,0.7,0));}
  for(var i=0;i<=jn;i++)rot.e(bt[i][0],bt[i][1],0.28);
  for(var i=0;i<jn;i++){rot.e(bt[i][0],bt[i+1][0],0.42);rot.e(bt[i][1],bt[i+1][1],0.42);rot.e(tp[i],tp[i+1],0.42);
    rot.e(tp[i],bt[i][0],0.2);rot.e(tp[i],bt[i][1],0.2);rot.e(tp[i+1],bt[i][0],0.14);rot.e(tp[i+1],bt[i][1],0.14);}
  rot.e(tp[0],mt[0],0.3);rot.e(tp[0],mt[1],0.3);rot.e(bt[0][0],mt[0],0.3);rot.e(bt[0][1],mt[1],0.3);
  // tie bars apex -> top chord
  [Math.round(jn*0.45),Math.round(jn*0.75),jn].forEach(function(i){rot.e(ap,tp[i],0.3);});
  // counter-jib -X + counterweight
  var CL=4.5,cs=1.5,cn=3,cb=[];for(var i=0;i<=cn;i++){var x=-1.0-cs*i;cb.push([rot.v(x,-0.1,0.55),rot.v(x,-0.1,-0.55)]);}
  for(var i=0;i<=cn;i++)rot.e(cb[i][0],cb[i][1],0.28);
  for(var i=0;i<cn;i++){rot.e(cb[i][0],cb[i+1][0],0.42);rot.e(cb[i][1],cb[i+1][1],0.42);rot.e(cb[i][0],cb[i+1][1],0.16);}
  rot.e(ap,cb[cn][0],0.3);rot.e(ap,cb[cn][1],0.3);
  box(rot,-6.0,-4.6,-1.1,0.0,-0.7,0.7,0.4); // counterweight block
  // trolley + hoist + hook load
  var trx=1.0+js*Math.round(jn*0.62);var tr0=rot.v(trx,-0.1,0.55),tr1=rot.v(trx,-0.1,-0.55);rot.e(tr0,tr1,0.4);
  var hk=rot.v(trx,-0.1-hook,0,{s:2.2,tag:'hook'});rot.e(rot.v(trx,-0.1,0),hk,0.5);
  var lb=box(rot,trx-0.7,trx+0.7,-0.1-hook-1.0,-0.1-hook,-0.7,0.7,0.45);
  m.append(rot,slew,0,H,0);
  return m;
}

/* ---------- EXCAVATOR (accurate 3D) ---------- */
function excavator(opt){opt=opt||{};var swing=opt.swing||0,b1=opt.boom==null?0.85:opt.boom,b2=opt.stick==null?1.25:opt.stick,b3=opt.bucket==null?0.7:opt.bucket;
  var m=new Model();
  // tracks (two loops z=±1.5)
  [1.5,-1.5].forEach(function(z){
    var pr=[[-2.4,0.15],[2.4,0.15],[2.9,0.55],[2.4,0.95],[-2.4,0.95],[-2.9,0.55]];
    var id=pr.map(function(p){return m.v(p[0],p[1],z,{s:1.6});});
    for(var i=0;i<id.length;i++)m.e(id[i],id[(i+1)%id.length],0.42);
    for(var i=0;i<5;i++){var wx=-2.0+i*1.0;m.e(m.v(wx,0.2,z),m.v(wx,0.5,z),0.2);}
  });
  // undercarriage frame
  box(m,-2.2,2.2,0.9,1.3,-1.5,1.5,0.3);
  // rotating house + arm (swing about Y through center, y pivot ~1.3)
  var rot=new Model();
  box(rot,-2.6,1.8,0.0,1.7,-1.35,1.35,0.42); // house body
  box(rot,-2.9,-2.4,0.0,1.2,-1.2,1.2,0.4);   // counterweight rear
  // cab (front-left)
  box(rot,0.4,1.7,0.0,1.9,0.2,1.3,0.4);
  // boom pivot at front-center
  var px=1.6,py=1.0;var L1=3.4,L2=2.6,L3=1.1;
  var e1=[px+Math.cos(b1)*L1,py+Math.sin(b1)*L1];
  var a2=b1-b2;var e2=[e1[0]+Math.cos(a2)*L2,e1[1]+Math.sin(a2)*L2];
  var a3=a2-1.6-b3;var e3=[e2[0]+Math.cos(a3)*L3,e2[1]+Math.sin(a3)*L3];
  function beam(x0,y0,x1,y1,w){ // thin 3D beam (two rails z=±w) 
    var A0=rot.v(x0,y0,w),B0=rot.v(x1,y1,w),A1=rot.v(x0,y0,-w),B1=rot.v(x1,y1,-w);
    rot.e(A0,B0,0.5);rot.e(A1,B1,0.5);rot.e(A0,A1,0.3);rot.e(B0,B1,0.3);rot.e(A0,B1,0.14);return [B0,B1];}
  beam(px,py,e1[0],e1[1],0.28);beam(e1[0],e1[1],e2[0],e2[1],0.22);
  // bucket (curved profile, both sides)
  [0.4,-0.4].forEach(function(z){
    var bpts=[[e2[0],e2[1]],[e3[0],e3[1]],[e3[0]+0.5,e3[1]-0.5],[e3[0]+0.1,e3[1]-1.0],[e2[0]-0.2,e2[1]-0.7]];
    var id=bpts.map(function(p){return rot.v(p[0],p[1],z);});
    for(var i=0;i<id.length-1;i++)rot.e(id[i],id[i+1],0.45);
  });
  m.append(rot,swing,0,1.3,0);
  return m;
}

/* ---------- BUILDING / SCAFFOLD (clean lattice) ---------- */
function building(opt){opt=opt||{};var m=new Model();
  var w=opt.w||6,d=opt.d||6,fl=opt.floors||10,fh=opt.fh||1.4,seed=opt.seed||1;
  var cx=[[w/2,d/2],[w/2,-d/2],[-w/2,-d/2],[-w/2,d/2]];var lvl=[];
  for(var f=0;f<=fl;f++){var y=f*fh,row=[];for(var k=0;k<4;k++)row.push(m.v(cx[k][0],y,cx[k][1],{s:1.6,br:f/fl}));lvl.push(row);}
  for(var f=0;f<=fl;f++)for(var k=0;k<4;k++)m.e(lvl[f][k],lvl[f][(k+1)%4],0.3,0);
  for(var f=0;f<fl;f++)for(var k=0;k<4;k++){m.e(lvl[f][k],lvl[f+1][k],0.4);if((f+k)%2===0)m.e(lvl[f][k],lvl[f+1][(k+1)%4],0.16);}
  // interior floor beams every 2 levels
  for(var f=0;f<=fl;f+=2){m.e(lvl[f][0],lvl[f][2],0.14);m.e(lvl[f][1],lvl[f][3],0.14);}
  return m;
}

/* ---------- dust points ---------- */
function dust(m,n,x0,x1,y0,y1,z0,z1,seed){var s=seed||9;function r(){s=Math.sin(s*127.1+43.7)*43758.5;return s-Math.floor(s);}
  for(var i=0;i<n;i++)m.v(x0+(x1-x0)*r(),y0+(y1-y0)*r(),z0+(z1-z0)*r(),{s:1.3,a:0.5,dot:true});}

/* ---------- RENDERER (lazy WebGL, 3D perspective) ---------- */
function run(id,setup){
  var cv=document.getElementById(id);if(!cv)return;
  /* phones / touch: no WebGL scene (T65) — the CSS grid + glow stay, main thread stays free */
  if(window.matchMedia&&matchMedia('(hover:none),(max-width:720px),(prefers-reduced-motion: reduce)').matches)return;
  var dpr=Math.min(devicePixelRatio||1,2),theme=setup.theme||'dark';
  var ink=setup.ink||(theme==='light'?[0.16,0.18,0.24]:[0.85,0.86,0.84]);
  var gl=null,prog,aPos,aSize,aCol,aAl,uMVP,uPt,uIsPt,uInk,uFog,pbuf,lbuf,raf=0,live=false,t0=0,scene=null;
  var mouse={x:.5,y:.5},sm={x:.5,y:.5};
  cv.addEventListener('mousemove',function(e){var r=cv.getBoundingClientRect();mouse.x=(e.clientX-r.left)/r.width;mouse.y=1-(e.clientY-r.top)/r.height;});
  cv.addEventListener('mouseleave',function(){mouse.x=.5;mouse.y=.5;});
  cv.addEventListener('touchmove',function(e){var r=cv.getBoundingClientRect();mouse.x=(e.touches[0].clientX-r.left)/r.width;mouse.y=1-(e.touches[0].clientY-r.top)/r.height;},{passive:true});
  function size(){cv.width=cv.clientWidth*dpr;cv.height=cv.clientHeight*dpr;if(gl)gl.viewport(0,0,cv.width,cv.height);}
  addEventListener('resize',size);
  cv.addEventListener('webglcontextlost',function(e){e.preventDefault();live=false;cancelAnimationFrame(raf);cv.style.visibility='hidden';},false);
  cv.addEventListener('webglcontextrestored',function(){gl=null;live=false;if(vis)start();},false);
  function sh(src,t){var s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(id,gl.getShaderInfoLog(s));return s;}
  var vis=false,retries=0;
  function start(){
    if(live)return;
    if(gl&&!gl.isContextLost()&&scene){live=true;cv.style.visibility='';loop();return;}
    gl=cv.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl||gl.isContextLost()){var ext=gl&&gl.getExtension('WEBGL_lose_context');if(ext){try{ext.restoreContext();}catch(_){}}gl=null;cv.style.visibility='hidden';if(retries++<20)setTimeout(function(){if(vis&&!live)start();},400);return;}
    cv.style.visibility='';
    retries=0;
    prog=gl.createProgram();
    gl.attachShader(prog,sh('attribute vec3 aPos;attribute float aSize;attribute float aCol;attribute float aAl;uniform mat4 uMVP;uniform float uPt;uniform float uFR;varying float vCol;varying float vAl;varying float vFog;void main(){vec4 c=uMVP*vec4(aPos,1.0);gl_Position=c;float w=max(c.w,0.15);gl_PointSize=aSize*uPt/w;vCol=aCol;vAl=aAl;vFog=clamp(1.0-(w-(uFR-18.0))/50.0,0.3,1.0);}',gl.VERTEX_SHADER));
    gl.attachShader(prog,sh('precision mediump float;varying float vCol;varying float vAl;varying float vFog;uniform float uIsPt;uniform vec3 uInk;void main(){if(uIsPt>0.5){vec2 d=gl_PointCoord-0.5;if(dot(d,d)>0.25)discard;}vec3 c=mix(uInk,vec3(0.898,0.129,0.235),vCol);float a=vAl*vFog;gl_FragColor=vec4(c*a,a);}',gl.FRAGMENT_SHADER));
    gl.linkProgram(prog);gl.useProgram(prog);
    aPos=gl.getAttribLocation(prog,'aPos');aSize=gl.getAttribLocation(prog,'aSize');aCol=gl.getAttribLocation(prog,'aCol');aAl=gl.getAttribLocation(prog,'aAl');
    uMVP=gl.getUniformLocation(prog,'uMVP');uPt=gl.getUniformLocation(prog,'uPt');uIsPt=gl.getUniformLocation(prog,'uIsPt');uInk=gl.getUniformLocation(prog,'uInk');uFog=gl.getUniformLocation(prog,'uFR');
    pbuf=gl.createBuffer();lbuf=gl.createBuffer();
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform3fv(uInk,ink);size();
    scene=setup.build();live=true;t0=performance.now();loop();
  }
  function stop(){if(!live)return;live=false;cancelAnimationFrame(raf);}
  function loop(){
    if(!live||!gl)return;
    sm.x+=(mouse.x-sm.x)*0.06;sm.y+=(mouse.y-sm.y)*0.06;
    var t=(performance.now()-t0)/1000;
    var m=scene.frame(t,sm.x,sm.y); // {V,E,cam}
    var V=m.V,E=m.E,cam=m.cam;
    var asp=cv.width/cv.height;
    var yaw=cam.yaw,pit=cam.pitch,R=cam.R,cy=cam.cy||0;
    var eye=[(cam.cx||0)+R*Math.cos(pit)*Math.sin(yaw),cy+R*Math.sin(pit),R*Math.cos(pit)*Math.cos(yaw)];
    var mvp=mul(perspective(cam.fov||0.62,asp,1,120),lookAt(eye,[cam.cx||0,cy,0],[0,1,0]));
    var P=[],L=[];
    for(var i=0;i<V.length;i++){var n=V[i];if(n.dot===false)continue;P.push(n.x,n.y,n.z,(n.s||2.0)*dpr,n.c||0,n.a==null?1:n.a);}
    for(var i=0;i<E.length;i++){var e=E[i],A=V[e.a],B=V[e.b];if(!A||!B)continue;var al=e.al==null?0.3:e.al;var aA=A.a==null?1:A.a,aB=B.a==null?1:B.a;var ec=e.c==null?Math.max(A.c||0,B.c||0):Math.max(e.c,A.c||0,B.c||0);L.push(A.x,A.y,A.z,ec,al*aA,B.x,B.y,B.z,ec,al*aB);}
    if(theme==='light'||setup.transparent)gl.clearColor(0,0,0,0);else gl.clearColor(0.035,0.039,0.035,1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(uMVP,false,mvp);gl.uniform1f(uPt,cv.height*0.05);gl.uniform1f(uFog,R);
    gl.uniform1f(uIsPt,0.0);
    gl.bindBuffer(gl.ARRAY_BUFFER,lbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(L),gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aPos);gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,20,0);
    gl.disableVertexAttribArray(aSize);gl.vertexAttrib1f(aSize,1);
    gl.enableVertexAttribArray(aCol);gl.vertexAttribPointer(aCol,1,gl.FLOAT,false,20,12);
    gl.enableVertexAttribArray(aAl);gl.vertexAttribPointer(aAl,1,gl.FLOAT,false,20,16);
    gl.drawArrays(gl.LINES,0,L.length/5);
    gl.uniform1f(uIsPt,1.0);
    gl.bindBuffer(gl.ARRAY_BUFFER,pbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(P),gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aPos);gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,24,0);
    gl.enableVertexAttribArray(aSize);gl.vertexAttribPointer(aSize,1,gl.FLOAT,false,24,12);
    gl.enableVertexAttribArray(aCol);gl.vertexAttribPointer(aCol,1,gl.FLOAT,false,24,16);
    gl.enableVertexAttribArray(aAl);gl.vertexAttribPointer(aAl,1,gl.FLOAT,false,24,20);
    gl.drawArrays(gl.POINTS,0,P.length/6);
    window.__wf2=window.__wf2||{};window.__wf2[id]={p:P.length/6,l:L.length/5,w:cv.width,t:t,mx:sm.x,my:sm.y};
    raf=requestAnimationFrame(loop);
  }
  /* arm after window load + idle so the scene never competes with LCP (T63) */
  function arm(){var io=new IntersectionObserver(function(es){es.forEach(function(e){vis=e.isIntersecting;vis?start():stop();});},{rootMargin:'150px 0px'});io.observe(cv);}
  function idle(f){if(window.requestIdleCallback)requestIdleCallback(f,{timeout:1500});else setTimeout(f,250);}
  if(document.readyState==='complete')idle(arm);else addEventListener('load',function(){idle(arm);});
  addEventListener('pageshow',function(e){if(e.persisted){gl=null;live=false;if(vis)start();}});
  addEventListener('pagehide',stop);
}
function redNear3(V,mx,my,cam){ /* highlight verts near screen cursor — approx by world x */ }

/* expose */
window.WF2={run:run,Model:Model,terrain:terrain,crane:crane,excavator:excavator,building:building,dust:dust,box:box,RED:RED};
})();
