/* Funções puras, também utilizadas pelos testes. */
(function(root){
 const RAD=Math.PI/180;
 function distance(a,b){const dlat=(b.lat-a.lat)*RAD,dlng=(b.lng-a.lng)*RAD;const h=Math.sin(dlat/2)**2+Math.cos(a.lat*RAD)*Math.cos(b.lat*RAD)*Math.sin(dlng/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(h)))}
 function points(km){return Math.floor(100*Math.pow(2,-Math.max(0,km-1)/250))}
 function shuffle(arr){const x=arr.slice();for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}return x}
 function formatDistance(km){return km<1?Math.round(km*1000).toLocaleString('pt-BR')+' m':km<10?km.toLocaleString('pt-BR',{maximumFractionDigits:1})+' km':Math.round(km).toLocaleString('pt-BR')+' km'}
 // Prefere cidades ainda não usadas, imagens navegáveis e setores geográficos de 250 m, sem favorecer ruas com muitas fotos.
 function choose(pool,region,history,tried){const seen=new Set(history.map(h=>h.area));const available=pool.filter(p=>!tried.has(p.id)&&!history.some(h=>distance(h,p)<1));const buckets=[available.filter(p=>p.region===region&&p.connected&&!seen.has(p.area)),available.filter(p=>p.region===region&&p.connected),available.filter(p=>p.region===region&&!seen.has(p.area)),available.filter(p=>p.connected&&!seen.has(p.area)),available.filter(p=>!seen.has(p.area)),available];for(const b of buckets){if(b.length){const areas=[...new Set(b.map(p=>p.area))];const city=areas[Math.floor(Math.random()*areas.length)];const c=b.filter(p=>p.area===city);const cells=new Map();for(const p of c){const key=Math.floor(p.lat*111/0.25)+','+Math.floor(p.lng*111*Math.cos(p.lat*RAD)/0.25);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p)}const groups=[...cells.values()];const group=groups[Math.floor(Math.random()*groups.length)];return group[Math.floor(Math.random()*group.length)]}}return null}
 const api={distance,points,shuffle,formatDistance,choose};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GeoLogic=api;
})(globalThis);
