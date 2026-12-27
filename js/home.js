// Every stock pick is one bar. The same bars rearrange into a picture for each project.
{
const N=PICKS.length,art=document.getElementById('art'),B=[];for(let i=0;i<N;i++){const b=document.createElement('b');b.style.width='100px';b.style.height='100px';b.style.transitionDelay=(i*2.2)+'ms';b.style.transform=`translate(${innerWidth*.98}px,${innerHeight*.98}px) scale(0)`;art.append(b);B.push(b)}
const R='#e4002b',K='#111',P=PICKS.map(p=>p.r.at(-1)-p.m.at(-1)).sort((a,b)=>a-b);
const put=(i,x,y,w,h,r,c)=>{B[i].style.transform=`translate(${x}px,${y}px) rotate(${r}deg) scale(${w/100},${h/100})`;B[i].style.background=c};
// on phones the art sits between the name and the project list
let Y0=0,Y1=0;const box=q=>document.querySelector(q).getBoundingClientRect();
const S={
 // every pick is one bar, sorted, swept through a quarter turn
 stocks(W,H,m){const cx=m?W*.98:W*.985,cy=m?Y1:H,s=m?Math.min(W*.92,Y1-Y0):Math.min(W*.62,H-76);P.forEach((v,i)=>{const a=180+i/(N-1)*90;put(i,cx,cy,s*(.42+Math.min(.58,Math.abs(v)/60)),s*.0085*108/N,a,v>0?R:K)})},
 kaggle(W,H,m){const c=Math.ceil(Math.sqrt(N*1.33)),R0=Math.ceil(N/c),x0=m?W*.04:W*.5,w=(W*.98-x0)/c,y0=m?Y0:H*.125,h=(m?Y1-Y0:H*.73)/R0;for(let i=0;i<N;i++){const k=Math.floor(BITS.length/N),n=[...BITS.slice(i*k,i*k+k)].filter(q=>q=='1').length/k;put(i,x0+(i%c)*w,y0+Math.floor(i/c)*h+h*.92*(1-n),w*.92,h*.92*n+1,0,n>.5?R:K)}},
 goggle(W,H,m){const r=m?Math.min(W*.185,(Y1-Y0)*.35):Math.min(W*.105,H*.24),cy=m?(Y0+Y1)/2:H*.5,x=m?W*.5-r*1.125:W*.6;for(let i=0;i<N;i++){const q=Math.ceil(N/2),L=i<q,k=(i%q)/q*Math.PI*2,cx=L?x:x+r*2.25;put(i,cx+Math.cos(k)*r,cy+Math.sin(k)*r,r*.42,r*.075,k*57.2958,i==0||i==q+(q>>1)?R:K)}},
 frappy(W,H,m){const x0=m?W*.04:W*.48,q=Math.ceil(N/2),w=(W*.98-x0)/q;for(let i=0;i<N;i++){const c=i%q,t=i<q,y0=m?Y0:H*.1,y1=m?Y1:H,z=y1-y0,gap=y0+z*(.42+.17*Math.sin(c/q*9));put(i,x0+c*w,t?y0:Math.min(y1,gap+z*.12),w*.62,t?Math.max(4,gap-z*.12-y0):Math.max(4,y1-gap-z*.12),0,c==20?R:K)}},
 codenames(W,H,m){const s=Math.min((m?W*.92:W*.5)/5,(m?Y1-Y0:H*.75)/5),x0=m?W*.04:W*.98-s*5,y0=m?Y0:H*.125;for(let i=0;i<N;i++){const c=i%25,q=Math.floor(i/25);put(i,x0+(c%5)*s+(q%2)*s*.46,y0+Math.floor(c/5)*s+(q>>1)*s*.46,q>3?0:s*.44,q>3?0:s*.44,0,[0,4,7,10,13,16,19,21,24].includes(c)?R:K)}},
 // the longest pick we have: red is the stock, black is the S&P
 beat(W,H,m){const p=PICKS.reduce((a,b)=>b.r.length>a.r.length||b.r.length==a.r.length&&Math.abs(b.r.at(-1))>Math.abs(a.r.at(-1))?b:a),q=Math.ceil(N/2),x0=m?W*.04:W*.5,w=(W*.98-x0)/q,y0=m?Y0:H*.14,y1=m?Y1:H*.9,al=[...p.r,...p.m],lo=Math.min(...al),hi=Math.max(...al),h=(y1-y0)*.045+2;for(let i=0;i<N;i++){const c=i%q,a=i<q?p.r:p.m,v=a[Math.round(c/(q-1)*(a.length-1))];put(i,x0+c*w,y1-h-(v-lo)/(hi-lo)*(y1-y0-h),w*.86,h,0,i<q?R:K)}},
 // a squad in a ring around the blast
 split(W,H,m){const cx=m?W*.5:W*.74,cy=m?(Y0+Y1)/2:H*.52,s=m?Math.min(W*.46,(Y1-Y0)*.48):Math.min(W*.24,H*.42),q=Math.round(N*.4);for(let i=0;i<N;i++){if(i<q){const a=i/q*360,l=s*(.34+.2*((i*7)%5)/4);put(i,cx+Math.cos(a/57.2958)*s*.1,cy+Math.sin(a/57.2958)*s*.1,l,s*.028,a,R)}else{const k=i-q,n=N-q,r=k<n*.42?.74:.95,c=r<.8?Math.ceil(n*.42):n-Math.ceil(n*.42),j=r<.8?k:k-Math.ceil(n*.42),a=j/c*Math.PI*2,z=s*.075;put(i,cx+Math.cos(a)*s*r-z/2,cy+Math.sin(a)*s*r-z/2,z,z,0,K)}}},
 dotbird(W,H,m){const M=['....kkkk.....','...kkkkkk....','..kkkk.kkrr..','..kkkkkkkrrr.','k..kkkkkkk...','kk.krrrrkkk..','kkkrrrrrkkkk.','.kkkrrrkkkkk.','..kkkkkkkkk..','...kkkkkkk...','....r..r.....','...rr.rr.....'],C=[];M.forEach((r,y)=>[...r].forEach((k,x)=>k!='.'&&C.push([x,y,k])));const s=m?Math.min(W*.92/13,(Y1-Y0)/12):Math.min(W*.46/13,H*.76/12),x0=m?(W-s*13)/2:W*.96-s*13,y0=m?(Y0+Y1-s*12)/2:H*.53-s*6;for(let i=0;i<N;i++){const c=C[i%C.length],z=i<C.length?s*.88:0;put(i,x0+c[0]*s,y0+c[1]*s,z,z,0,c[2]=='r'?R:K)}}};
let cur='stocks',timer=0;const links=[...document.querySelectorAll('#n a[data-id]')],d=document.getElementById('d');
function go(id){cur=id;const small=innerWidth<=760;if(small){Y0=box('#a').bottom+14;Y1=box('#b').top-10}S[id](innerWidth,innerHeight,small);d.textContent=ME.projects.find(q=>q.id==id).d;links.forEach(a=>a.dataset.id==id?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'))}
const stop=()=>{clearTimeout(timer);timer=0};
links.forEach(a=>{a.onpointerenter=a.onfocus=()=>{stop();go(a.dataset.id)}});
// one lap through the projects on its own, then it sits still
const ids=links.map(a=>a.dataset.id);if(!matchMedia('(prefers-reduced-motion:reduce)').matches){const lap=k=>{timer=setTimeout(()=>{go(ids[k%ids.length]);if(k<ids.length)lap(k+1)},k==1?3800:2600)};lap(1)}
addEventListener('resize',()=>go(cur));document.fonts.ready.then(()=>go(cur));go('stocks');
}
