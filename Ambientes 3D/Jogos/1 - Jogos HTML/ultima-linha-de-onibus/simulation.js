(function(root){
const stops=[{d:0,name:'Terminal do bairro',story:'O último ônibus da noite. Uma trabalhadora aguarda junto ao abrigo.'},{d:570,name:'Oficina São José',story:'Um mecânico fecha a oficina e procura um lugar perto da janela.'},{d:1150,name:'Farmácia 24 horas',story:'Uma passageira chega apressada, carregando uma sacola.'},{d:1730,name:'Praça das Mangueiras',story:'A praça está vazia. Um passageiro desce para casa.'},{d:2310,name:'Vila Esperança',story:'As casas dormem; alguém ainda acena do outro lado da rua.'},{d:2900,name:'Fim da linha',story:'A madrugada vai clareando. O ônibus chega ao último ponto.'}];
const people=[{name:'Clara',from:0,to:3,seat:2,color:0x8a6557},{name:'Paulo',from:1,to:4,seat:5,color:0x527581},{name:'Lúcia',from:2,to:5,seat:8,color:0x7c7755},{name:'Rui',from:4,to:5,seat:11,color:0x785d72,late:true}];
class Simulation{
constructor(){this.reset()}
reset(){Object.assign(this,{distance:0,speed:0,index:0,phase:'arrived',door:0,doorTarget:0,auto:true,mode:'driver',wiper:1,bell:false,seat:0,paused:false,done:false,clock:0,stopClock:0,waitLate:false,skipLate:false,served:0,events:[],passengers:people.map(p=>({...p,status:'waiting',progress:0})),reduced:false,gas:false,brake:false,steer:0,offset:0});this.note(stops[0].story)}
note(s){this.events.push(s);if(this.events.length>30)this.events.shift()}
setMode(m){this.mode=m;if(m==='passenger')this.auto=true;this.gas=false;this.brake=false}
requestDoor(){if(this.speed>0.05||this.phase==='travel'||this.done)return false;if(this.doorTarget===1){if(this.passengers.some(p=>p.status==='boarding'||p.status==='leaving'))return false;const late=this.passengers.find(p=>p.late&&p.from===this.index&&p.status==='waiting');if(late){if(this.waitLate)return false;late.status='missed';this.note('A viagem continua sem o passageiro atrasado.');}this.doorTarget=0;this.phase='closing';}else if(this.phase==='arrived'||this.phase==='closing'){this.doorTarget=1;this.phase='opening';}return true}
chooseLate(wait){if(this.index!==4||this.phase==='travel'||this.done)return;this.waitLate=wait;this.skipLate=!wait;if(wait)this.note('Você decidiu esperar mais um pouco.');else this.note('Você decidiu seguir a viagem.');}
ring(){if(this.done)return;this.bell=true;this.note('Campainha: desembarque solicitado na próxima parada.')}
step(dt){if(this.paused||this.done)return;dt=Math.min(dt,0.1);this.clock+=dt;this.door+=Math.sign(this.doorTarget-this.door)*Math.min(Math.abs(this.doorTarget-this.door),dt*0.9);
if(this.phase==='travel'){let gap=stops[this.index].d-this.distance;let cap=Math.min(5.2,Math.sqrt(Math.max(0,2*1.35*gap)));let target=this.brake?0:(this.auto||this.gas?cap:0);this.speed+=Math.max(-2.2*dt,Math.min(1.25*dt,target-this.speed));this.speed=Math.max(0,this.speed);this.distance=Math.min(stops[this.index].d,this.distance+this.speed*dt);this.offset+=(this.steer*.35-this.offset)*dt*1.8;if(gap<0.09||this.distance>=stops[this.index].d-0.02){this.distance=stops[this.index].d;this.speed=0;this.phase='arrived';this.stopClock=0;this.bell=false;this.note(stops[this.index].story);}return}
this.speed=0;this.stopClock+=dt;this.offset*=Math.max(0,1-dt*2);
if(this.phase==='arrived'&&this.auto&&this.stopClock>2)this.requestDoor();
if(this.phase==='opening'&&this.door>=0.999){this.phase='service';this.stopClock=0;for(const p of this.passengers){if(p.status==='seated'&&p.to===this.index){p.status='leaving';p.progress=0;}if(p.status==='waiting'&&p.from===this.index&&!p.late){p.status='boarding';p.progress=0;}}}
if(this.phase==='service'){for(const p of this.passengers){if(p.status==='boarding'||p.status==='leaving'){p.progress=Math.min(1,p.progress+dt/4);if(p.progress>=1){const inBus=p.status==='boarding';p.status=inBus?'seated':'left';this.note(p.name+(inBus?' embarcou.':' desembarcou.'));}}}
const late=this.passengers.find(p=>p.late&&p.from===this.index&&p.status==='waiting');if(late){if(this.skipLate||(!this.waitLate&&this.stopClock>9)){late.status='missed';this.note('A viagem continua sem o passageiro atrasado.');}else if(this.waitLate&&this.stopClock>8){late.status='boarding';late.progress=0;}}
const pending=this.passengers.some(p=>p.status==='boarding'||p.status==='leaving'||(p.late&&p.from===this.index&&p.status==='waiting'));if(!pending&&this.auto&&this.stopClock>6)this.requestDoor();}
if(this.phase==='closing'&&this.door<=0.001){this.served=this.index+1;if(this.index===stops.length-1){this.done=true;this.phase='finished';this.note('Fim da linha. Obrigado pela companhia.');}else{this.index++;this.phase='travel';this.stopClock=0;this.waitLate=false;this.skipLate=false;}}
}
}
root.BusSimulation={Simulation,stops,people};if(typeof module!=='undefined')module.exports=root.BusSimulation;
})(typeof window!=='undefined'?window:globalThis);
