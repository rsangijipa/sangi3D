export const PRODUCTS = [
 {name:'Tomate',color:0xc7432c,unit:150,stock:6000,shape:'tomato'}, {name:'Laranja',color:0xe69a31,unit:200,stock:8000,shape:'orange'},
 {name:'Banana',color:0xdac64a,unit:150,stock:6000,shape:'banana'}, {name:'Maçã',color:0xaf3544,unit:200,stock:6000,shape:'apple'},
 {name:'Cenoura',color:0xe07b29,unit:100,stock:6000,shape:'carrot'}, {name:'Alface',color:0x629744,unit:250,stock:5000,shape:'lettuce'},
 {name:'Batata',color:0xb99b6e,unit:250,stock:10000,shape:'potato'}, {name:'Limão',color:0x8ca43c,unit:100,stock:5000,shape:'lime'} ];
const plans=[[[0,600],[1,1000]],[[5,500],[4,500]],[[2,900],[3,800]],[[6,1500],[7,500]],[[1,600],[0,450]],[[4,600],[5,250]]];
export const kg=g=>(g/1000).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' kg';
export class Market {
 constructor(){this.reset()}
 reset(day=1){this.s={day,roof:false,minute:315,weather:'clear',paused:false,free:false,finished:false,order:0,basket:Array(8).fill(0),sold:Array(8).fill(0),lots:PRODUCTS.map(p=>({truck:p.stock,display:0,back:0})),bags:0,served:0};this.history=[];this.check()}
 get order(){return plans[(this.s.order+this.s.day-1)%plans.length]}
 get target(){return Object.fromEntries(this.order)}
 get weight(){return this.s.basket.reduce((a,b)=>a+b,0)}
 snapshot(){this.history.push(JSON.stringify(this.s));if(this.history.length>40)this.history.shift()}
 undo(){if(!this.history.length)return 'Nada para desfazer.';this.s=JSON.parse(this.history.pop());this.check();return 'Última ação desfeita.'}
 act(type,i,dest){const s=this.s;if(s.finished&&!['free','clean','pause','weather'].includes(type))return 'Turno concluído. Inicie outro dia ou explore livremente.';if(s.paused&&type!=='pause')return 'Retome o tempo para continuar.';const p=PRODUCTS[i], l=s.lots[i];let msg='';
 switch(type){case 'roof':if(s.roof)return 'A lona já está montada.';this.snapshot();s.roof=true;msg='Cobertura montada.';break;
 case 'move':if(!s.roof)return 'Monte a cobertura primeiro.';if(!p||!['truck','display','back'].includes(dest))return 'Destino inválido.';{const source=dest==='display'?(l.back>0?'back':'truck'):dest==='back'?(l.display>0?'display':'truck'):'back';const capacity=dest==='display'?3000:dest==='back'?p.stock: p.stock;const amount=Math.min(l[source],capacity-l[dest],Math.floor(2000/p.unit)*p.unit);if(source===dest||amount<=0)return 'Sem espaço ou mercadoria para transferir.';this.snapshot();l[source]-=amount;l[dest]+=amount;msg=`${p.name}: ${kg(amount)} transferidos.`}break;
 case 'weigh':if(!s.roof||!p)return 'Selecione um produto da banca.';if(s.free)return 'No modo livre, reorganize o estoque.';if(!(i in this.target))return 'Este produto não está no pedido atual.';if(l.display<p.unit)return 'Reposição necessária.';if(s.basket[i]+p.unit>this.target[i])return 'O peso solicitado já foi atingido.';this.snapshot();l.display-=p.unit;s.basket[i]+=p.unit;msg=`${p.name}: +${kg(p.unit)} na balança.`;break;
 case 'remove':if(!p||!s.basket[i])return 'Não há esse produto na balança.';if(l.display+p.unit>3000)return 'Libere espaço na exposição.';this.snapshot();s.basket[i]-=p.unit;l.display+=p.unit;msg='Produto devolvido.';break;
 case 'serve':if(s.free)return 'Modo livre.';if(!this.order.every(([j,g])=>s.basket[j]===g)||s.basket.some((g,j)=>g!==(this.target[j]||0)))return 'Confira as quantidades do pedido.';this.snapshot();s.basket.forEach((g,j)=>s.sold[j]+=g);s.basket.fill(0);s.order++;s.served++;s.bags++;if(s.order>=plans.length)s.finished=true;msg=s.finished?'Último cliente atendido! Recolha as embalagens.':'Pedido entregue. Próximo cliente.';break;
 case 'clean':if(!s.bags)return 'Não há embalagens para recolher.';this.snapshot();s.bags=0;msg='Embalagens recolhidas.';break;
 case 'weather':this.snapshot();s.weather=s.weather==='clear'?'rain':'clear';msg=s.weather==='rain'?'Chuva chegando.':'O céu abriu.';break;
 case 'pause':s.paused=!s.paused;msg=s.paused?'Tempo pausado.':'Tempo retomado.';break;
 case 'free':this.snapshot();s.basket.forEach((g,j)=>{const a=s.lots[j];const n=Math.min(3000-a.display,g);a.display+=n;a.back+=g-n});s.basket.fill(0);s.free=!s.free;s.finished=s.free?false:s.order>=plans.length;msg=s.free?'Modo contemplativo.':'Modo de atendimento.';break;
 default:return 'Ação desconhecida.';}
 this.check();return msg}
 tick(dt){if(!this.s.paused&&!this.s.finished)this.s.minute=Math.min(690,this.s.minute+Math.max(0,Math.min(dt,0.1))*0.31)}
 check(){this.s.lots.forEach((l,i)=>{if(Object.values(l).some(n=>!Number.isInteger(n)||n<0)||l.display>3000||l.truck+l.display+l.back+this.s.basket[i]+this.s.sold[i]!==PRODUCTS[i].stock)throw Error('Estoque inconsistente: '+i)})}
}
