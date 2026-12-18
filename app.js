'use strict';
const $=id=>document.getElementById(id);
const {distance,points,shuffle,formatDistance,choose}=GeoLogic;
const TOTAL=5;const REGION_NAMES=['Norte','Nordeste','Centro-Oeste','Sudeste','Sul'];
const TOKEN=window.GEOBRASIL_TOKEN;
const data=window.GEOBRASIL_DATA||{catalog:[],areas:{}};
let pool=data.catalog.slice(), viewer=null, map=null, guessMarker=null, truthMarker=null, line=null, session=0, stage='welcome', history=[], regions=[], chosen=null, guess=null, lastTotal=0, recent=readRecent();
let tried=new Set(), loading=false, resetBusy=false;
const ROUND_MS=120000;
let deadline=0,clockInterval=null;
const CITY_UF={"Rio Branco":"AC","Maceió":"AL","Macapá":"AP","Manaus":"AM","Salvador":"BA","Vitória da Conquista":"BA","Feira de Santana":"BA","Ilhéus":"BA","Fortaleza":"CE","Juazeiro do Norte":"CE","Sobral":"CE","Brasília":"DF","Vitória":"ES","Cachoeiro de Itapemirim":"ES","Linhares":"ES","Goiânia":"GO","Anápolis":"GO","Rio Verde":"GO","Catalão":"GO","Caldas Novas":"GO","São Luís":"MA","Cuiabá":"MT","Rondonópolis":"MT","Sinop":"MT","Barra do Garças":"MT","Campo Grande":"MS","Dourados":"MS","Três Lagoas":"MS","Belo Horizonte":"MG","Juiz de Fora":"MG","Uberlândia":"MG","Uberaba":"MG","Montes Claros":"MG","Ouro Preto":"MG","Poços de Caldas":"MG","Belém":"PA","Santarém":"PA","Marabá":"PA","Altamira":"PA","Parauapebas":"PA","Ananindeua":"PA","João Pessoa":"PB","Campina Grande":"PB","Curitiba":"PR","Londrina":"PR","Maringá":"PR","Ponta Grossa":"PR","Cascavel":"PR","Guarapuava":"PR","Recife":"PE","Caruaru":"PE","Petrolina":"PE","Teresina":"PI","Parnaíba":"PI","Rio de Janeiro":"RJ","Petrópolis":"RJ","Nova Friburgo":"RJ","Volta Redonda":"RJ","Campos dos Goytacazes":"RJ","Niterói":"RJ","Natal":"RN","Mossoró":"RN","Porto Alegre":"RS","Caxias do Sul":"RS","Pelotas":"RS","Santa Maria":"RS","Passo Fundo":"RS","Bento Gonçalves":"RS","Gramado":"RS","Canoas":"RS","Porto Velho":"RO","Ji-Paraná":"RO","Boa Vista":"RR","Florianópolis":"SC","Joinville":"SC","Blumenau":"SC","Chapecó":"SC","Lages":"SC","São Paulo":"SP","Campinas":"SP","Santos":"SP","Ribeirão Preto":"SP","Sorocaba":"SP","Bauru":"SP","São José dos Campos":"SP","São José do Rio Preto":"SP","Caraguatatuba":"SP","Aracaju":"SE","Palmas":"TO","Araguaína":"TO"};
function locationName(p){return p.area+(CITY_UF[p.area]?' / '+CITY_UF[p.area]:'')}
function stopClock(){if(clockInterval!==null)clearInterval(clockInterval);clockInterval=null;deadline=0;$('timer').hidden=true}
function expireRound(){
 if(stage!=='playing')return;
 if(clockInterval!==null)clearInterval(clockInterval);clockInterval=null;deadline=0;
 stage='guessing';$('timer').hidden=false;$('timer').textContent='00:00';$('timer').classList.add('urgent');
 $('game').classList.add('time-expired');$('viewer').inert=true;
 $('reset-view').disabled=true;$('open-map').disabled=true;$('close-map').hidden=true;
 $('panel-title').textContent='Tempo esgotado';
 $('hint').textContent=guess?'Confirme seu palpite ou escolha outro ponto no mapa.':'Marque um ponto no mapa e confirme seu palpite.';
 openMap();
}
function updateClock(){
 if(stage!=='playing'||!deadline)return;
 const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
 $('timer').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
 $('timer').classList.toggle('urgent',remaining<=15);
 if(remaining===0)expireRound();
}
function startClock(){stopClock();deadline=Date.now()+ROUND_MS;$('timer').hidden=false;updateClock();clockInterval=setInterval(updateClock,200)}
function resetTimedView(){stopClock();$('game').classList.remove('time-expired');$('viewer').inert=false;$('close-map').hidden=false}
function canGuess(){return stage==='playing'||stage==='guessing'}
function storageGet(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
function storageSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
function readRecent(){const x=storageGet('geobrasil.recent.v1',[]);return Array.isArray(x)?x.filter(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)).slice(-80):[]}
function currentScore(){return history.reduce((s,p)=>s+p.score,0)}
function roundNumber(){return Math.min(history.length+(stage==='result'||stage==='finished'?0:1),TOTAL)||1}
function updateHeader(){const n=roundNumber();$('round').textContent='RODADA '+n+'/'+TOTAL;$('score').replaceChildren(document.createTextNode(currentScore()),Object.assign(document.createElement('span'),{textContent:'/500'}));$('round-dots').replaceChildren(...Array.from({length:TOTAL},(_,i)=>Object.assign(document.createElement('span'),{className:'dot '+(i<history.length?'done':i===n-1?'active':'')})))}
function updateRecord(){const best=Number(storageGet('geobrasil.best.v1',0))||0;$('record').textContent=best?'Recorde pessoal: '+best+' / 500':''}
function showOverlay(mode,title,message,buttonText,callback){
 const el=$('scene-overlay');el.hidden=false;el.className='scene-overlay '+mode;el.replaceChildren();
 const inner=document.createElement('div');inner.className='loader-wrap';
 if(mode==='loading'){const spin=document.createElement('div');spin.className='loader';spin.setAttribute('aria-hidden','true');inner.append(spin)}
 const h=document.createElement('h2');h.textContent=title;inner.append(h);
 if(message){const p=document.createElement('p');p.textContent=message;inner.append(p)}
 if(buttonText){const b=document.createElement('button');b.className='primary';b.type='button';b.textContent=buttonText;b.addEventListener('click',callback,{once:true});inner.append(b)}
 el.append(inner);
}
function hideOverlay(){$('scene-overlay').hidden=true}
function openMap(){if(!['playing','guessing','result','finished'].includes(stage))return;$('game').classList.add('map-open');setTimeout(()=>{if(map){map.invalidateSize({pan:false});if(stage==='result'||stage==='finished')fitResult()}},180)}
function closeMap(){updateClock();if($('game').classList.contains('time-expired'))return;$('game').classList.remove('map-open');setTimeout(()=>{try{viewer?.resize()}catch{}},180)}
function mapReset(){if(map)map.fitBounds([[-34.1,-74.3],[5.5,-33.8]],{padding:[10,10],animate:false})}
function marker(at,actual=false){return L.marker([at.lat,at.lng],{icon:L.divIcon({className:'custom-pin',html:'<div class="map-pin'+(actual?' actual':'')+'"></div>',iconSize:[24,24],iconAnchor:[12,24]}),title:actual?'Local verdadeiro':'Seu palpite',zIndexOffset:actual?100:200}).addTo(map)}
function clearMap(){for(const item of [guessMarker,truthMarker,line])if(item)map.removeLayer(item);guessMarker=truthMarker=line=null;guess=null;mapReset()}
function setupMap(){
 if(map)return;
 if(!window.L)throw new Error('Não foi possível carregar o mapa. Confira sua conexão.');
 map=L.map('map',{zoomControl:true,attributionControl:true,minZoom:3,maxZoom:18,maxBounds:[[-60,-100],[25,-10]],maxBoundsViscosity:.5,worldCopyJump:false});
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
 mapReset();map.on('click',e=>{updateClock();if(!canGuess())return;guess={lat:e.latlng.lat,lng:e.latlng.lng};if(guessMarker)guessMarker.setLatLng(e.latlng);else guessMarker=marker(guess);$('confirm').disabled=false;$('hint').textContent='Palpite marcado. Confirme ou escolha outro ponto.'});
}
async function setupViewer(){
 if(viewer)return;
 if(!window.mapillary?.Viewer)throw new Error('Não foi possível carregar o visualizador. Confira sua conexão.');
 if(!TOKEN||!TOKEN.startsWith('MLY|'))throw new Error('O token não está configurado.');
 viewer=new mapillary.Viewer({accessToken:TOKEN,container:'viewer',component:{attribution:true,cover:false,direction:true,sequence:false,bearing:true,zoom:true,keyboard:{keyPlay:false,keySequenceNavigation:false,keySpatialNavigation:true,keyZoom:true},spatial:false,tag:false}});
 try{await withTimeout(viewer.setFilter(['==','cameraType','spherical']),5000)}catch(e){console.warn('Filtro inicial indisponível; será reaplicado após a abertura.')}
}
function setPanel(active){
 $('confirm').hidden=false;$('confirm').disabled=true;$('next').hidden=true;$('result').hidden=true;$('hint').hidden=false;$('hint').textContent=active?'Toque no mapa para indicar a localização inicial.':'Carregando panorama…';$('panel-label').textContent='MAPA';$('panel-title').textContent='Seu palpite';$('open-map').disabled=!active;$('reset-view').disabled=!active;
}
function withTimeout(p,ms){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tempo de carregamento excedido.')),ms)})]).finally(()=>clearTimeout(timer))}
async function refreshCatalog(region,serial){
 const areaList=shuffle((data.areas[region]||[])).slice(0,5);
 const searches=areaList.map(async ([area,lat,lng])=>{try{
  const q=new URLSearchParams({access_token:TOKEN,bbox:[lng-.02,lat-.02,lng+.02,lat+.02].map(x=>x.toFixed(5)).join(','),fields:'id,geometry,camera_type,sequence',is_pano:'true',limit:'6'});
  const res=await fetch('https://graph.mapillary.com/images?'+q,{signal:AbortSignal.timeout(10000)});
  if(!res.ok)return [];
  const json=await res.json();return (json.data||[]).filter(x=>['spherical','equirectangular'].includes(x.camera_type)&&x.geometry?.coordinates?.length===2&&x.sequence).map(x=>({id:String(x.id),lat:x.geometry.coordinates[1],lng:x.geometry.coordinates[0],seq:x.sequence,area,region,connected:false}));
 }catch{return[]}});
 const rows=(await Promise.all(searches)).flat();if(serial!==session)return;for(const p of rows){p.connected=rows.some(x=>x.id!==p.id&&x.seq===p.seq&&distance(x,p)<.5);if(!pool.some(x=>x.id===p.id))pool.push(p)}
}
async function startRound(){
 if(loading)return;const serial=session;loading=true;stage='loading';resetTimedView();tried=new Set();chosen=null;guess=null;closeMap();updateHeader();setPanel(false);showOverlay('loading','Encontrando uma rua','Buscando um panorama brasileiro…');let lastError;
 try{
  setupMap();clearMap();await setupViewer();
  const region=regions[history.length]||REGION_NAMES[history.length%5];let refreshed=false;
  for(let attempt=0;attempt<12&&serial===session;attempt++){
   const played=history.map(h=>h.point),avoid=played.concat(recent);
   let p=choose(pool,region,avoid,tried)||choose(pool,region,played,tried);
   if((!p||attempt===6)&&!refreshed){refreshed=true;await refreshCatalog(region,serial);p=choose(pool,region,avoid,tried)||choose(pool,region,played,tried)}
   if(!p)break;tried.add(p.id);
   try{
    const img=await withTimeout(viewer.moveTo(p.id),17000);
    if(serial!==session)return;
    if(!img||img.cameraType!=='spherical')throw new Error('Imagem deixou de ser panorâmica.');
    try{await withTimeout(viewer.setFilter(['==','cameraType','spherical']),5000)}catch(e){throw new Error('Não foi possível restringir os panoramas.')}
    if(serial!==session)return;
    const loc=img.lngLat;
    chosen={...p,lat:Number.isFinite(loc?.lat)?loc.lat:p.lat,lng:Number.isFinite(loc?.lng)?loc.lng:p.lng};
    recent.push({lat:chosen.lat,lng:chosen.lng,id:chosen.id,area:chosen.area});recent=recent.slice(-80);storageSet('geobrasil.recent.v1',recent);
    stage='playing';hideOverlay();setPanel(true);try{viewer.resize()}catch{}updateHeader();startClock();return;
   }catch(e){lastError=e;if(serial===session)showOverlay('loading','Buscando outra localização','A imagem anterior não carregou. Tentando outra…')}
  }
  if(serial!==session)return;
  throw lastError||new Error('Nenhum panorama disponível no momento.');
 }catch(e){if(serial===session){stage='error';setPanel(false);const msg=!window.mapillary?.Viewer?'O visualizador não carregou. Verifique a internet.':!map?'O mapa não carregou. Verifique a internet.':'Não conseguimos abrir um panorama. Verifique sua internet e tente novamente.';showOverlay('error','Não foi possível carregar',msg,'Tentar novamente',()=>startRound());console.warn('GeoBrasil: carregamento indisponível.',e?.message||'erro')}}finally{if(serial===session)loading=false}
}
function startGame(){
 if(loading)return;session++;history=[];regions=shuffle(REGION_NAMES);lastTotal=0;stage='loading';chosen=guess=null;if($('summary').open)$('summary').close();startRound()
}
function fitResult(){if(!map||!chosen||!guess)return;const bound=L.latLngBounds([[chosen.lat,chosen.lng],[guess.lat,guess.lng]]);map.fitBounds(bound,{padding:[42,42],maxZoom:14,animate:false})}
function confirmGuess(){
 updateClock();if(!canGuess()||!guess||!chosen)return;stopClock();
 const original=Object.freeze({...chosen});const picked=Object.freeze({...guess});const km=distance(original,picked);const score=points(km);history.push({point:original,guess:picked,km,score});stage='result';
 $('confirm').hidden=true;$('next').hidden=false;$('result').hidden=false;$('hint').hidden=true;$('panel-label').textContent='RESULTADO';$('panel-title').textContent=score===100?'Na mosca!':score>=75?'Bem perto!':'Local revelado';
 $('distance').textContent=formatDistance(km);$('round-score').textContent=score+' / 100';$('round-score').className='earned';$('location').textContent=locationName(original);
 truthMarker=marker(original,true);line=L.polyline([[original.lat,original.lng],[picked.lat,picked.lng]],{color:'#355b45',weight:3,dashArray:'6 7',opacity:.9}).addTo(map);
 $('next').replaceChildren(document.createTextNode(history.length>=TOTAL?'Ver resultado final':'Próxima rodada'),Object.assign(document.createElement('span'),{textContent:'→'}));
 $('reset-view').disabled=true;$('open-map').disabled=false;updateHeader();openMap();fitResult();
 // O resultado usa sempre as coordenadas do panorama inicial, não da câmera atual.
 if(history.length===TOTAL){lastTotal=currentScore();const best=Number(storageGet('geobrasil.best.v1',0))||0;if(lastTotal>best)storageSet('geobrasil.best.v1',lastTotal)}
}
function showSummary(){
 if(history.length!==TOTAL)return;stage='finished';updateHeader();$('final-score').textContent=lastTotal;$('final-title').textContent=lastTotal>=450?'Brasil na ponta da língua':lastTotal>=300?'Ótima partida':'Resultado final';$('final-note').textContent='Recorde pessoal: '+Math.max(lastTotal,Number(storageGet('geobrasil.best.v1',0))||0)+' / 500';
 $('round-list').replaceChildren(...history.map((r,i)=>{const row=document.createElement('div');row.className='round-row';const a=document.createElement('span');a.textContent=(i+1)+'. '+locationName(r.point);const d=document.createElement('span');d.textContent=formatDistance(r.km);const score=document.createElement('strong');score.textContent='+'+r.score;row.append(a,d,score);return row}));if(!$('summary').open)$('summary').showModal()
}
async function resetView(){updateClock();if(stage!=='playing'||resetBusy||!chosen||!viewer)return;resetBusy=true;$('reset-view').disabled=true;try{await withTimeout(viewer.moveTo(chosen.id),12000)}catch{}finally{resetBusy=false;$('reset-view').disabled=stage!=='playing'}}
function next(){if(stage==='finished'){showSummary();return}if(stage!=='result')return;if(history.length>=TOTAL){showSummary();return}startRound()}
$('start').addEventListener('click',startGame);$('confirm').addEventListener('click',confirmGuess);$('next').addEventListener('click',next);$('open-map').addEventListener('click',openMap);$('close-map').addEventListener('click',closeMap);$('reset-map').addEventListener('click',mapReset);$('reset-view').addEventListener('click',resetView);$('play-again').addEventListener('click',startGame);$('review').addEventListener('click',()=>{$('summary').close();openMap()});$('brand').addEventListener('click',e=>e.preventDefault());$('restart').addEventListener('click',()=>{if(loading)return;if(stage==='welcome'||stage==='finished'||window.confirm('Reiniciar a partida atual?'))startGame()});
document.addEventListener('visibilitychange',updateClock);window.addEventListener('pageshow',updateClock);
window.addEventListener('resize',()=>{map?.invalidateSize({pan:false});try{viewer?.resize()}catch{}});
updateHeader();updateRecord();try{setupMap()}catch{}
