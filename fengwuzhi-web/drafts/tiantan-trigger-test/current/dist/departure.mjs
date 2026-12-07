// A new set of legs is created for every experimental run.
export const specs = [
  {edge:'c9a3fe66-f031-41cd-837d-811c81da9167',last:'7d6cc68c-2825-4453-a8dc-5f9f6a6ab11d',name:'圜丘 → 皇穹宇',clips:["media/Departure/c9a3fe66-f031-41cd-837d-811c81da9167-1.mp3", "media/Departure/c9a3fe66-f031-41cd-837d-811c81da9167-2.mp3"]},
  {edge:'af6700a4-3096-4e36-b721-761d8ea4c708',last:'dccd2080-9936-4e76-9470-daf90bd7fe55',name:'皇穹宇 → 九龙柏',clips:["media/Departure/af6700a4-3096-4e36-b721-761d8ea4c708-1.mp3", "media/Departure/af6700a4-3096-4e36-b721-761d8ea4c708-2.mp3"]}
];
export function newLegs(route,db,mode){
  if(route.id!=='out-1'||mode==='off')return [];
  return specs.map(spec=>{
    const edge=db.edges.get(spec.edge);
    if(!route.edgeIds.includes(spec.edge)||db.members.get(edge.from.id)?.at(-1)?.id!==spec.last)
      throw Error('实验路径或末段配置不匹配');
    return {...spec,origin:edge.from.id,destination:edge.to.id,mode,active:false,inside:null,
      ended:false,early:null,cancelled:false,lines:['等待','等待']};
  });
}
export function due(leg){
  if(!leg.active||leg.cancelled||!leg.ended||leg.inside===null)return -1;
  if(leg.early===null)leg.early=!leg.inside;
  if(leg.lines[0]==='等待'){
    if(leg.early)leg.lines[0]='已过时';
    else if(leg.mode==='C'&&leg.inside)return -1;
    else return 0;
  }
  if(leg.lines[1]!=='等待')return -1;
  if((leg.mode==='B'||leg.early)&&leg.inside)return -1;
  return 1;
}
