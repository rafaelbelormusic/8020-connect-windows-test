// Preserve only the exact page identity reauthenticated by the room service.
export function sameMediaPage(peer,member){return !!peer&&typeof member?.mediaSession==='string'&&member.mediaSession.length>0&&peer.member?.mediaSession===member.mediaSession&&typeof member.mediaEpoch==='string'&&member.mediaEpoch.length>0&&peer.member?.mediaEpoch===member.mediaEpoch;}
export function reconcilePeerMembership(peers,members,resumed,{remove,create}){
 const current=new Map(members.map(member=>[member.id,member]));
 for(const[id,peer]of [...peers])if(!resumed||!sameMediaPage(peer,current.get(id)))remove(id);
 for(const member of members)create(member);
}
