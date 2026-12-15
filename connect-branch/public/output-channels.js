import{validChannelSelection,channelIndices}from'./channel-selection.js';
// Unselected hardware outputs remain silent; channels are never renumbered.
export function connectOutputChannels(context,input,destination,selection=null){
 const count=destination.maxChannelCount??2;if(!validChannelSelection(selection,Math.min(count,32)))throw Error('Dieser Ausgangskanal ist im aktuellen Audioweg nicht verfügbar.');
 if(selection===null){input.connect(destination);return{count,selection,dispose(){try{input.disconnect(destination);}catch{}}};}
 const indices=channelIndices(selection,count),merger=context.createChannelMerger(count);let first,splitter;
 try{destination.channelCount=count;destination.channelCountMode='explicit';destination.channelInterpretation='discrete';merger.channelInterpretation='discrete';
 if(indices.length===1){first=context.createGain();first.channelCount=1;first.channelCountMode='explicit';first.channelInterpretation='speakers';input.connect(first);first.connect(merger,0,indices[0]);}
 // ChannelSplitter is always discrete: a mono input would reach only the left
 else{first=context.createGain();first.channelCount=2;first.channelCountMode='explicit';first.channelInterpretation='speakers';splitter=context.createChannelSplitter(2);input.connect(first);first.connect(splitter);indices.forEach((channel,index)=>splitter.connect(merger,index,channel));}merger.connect(destination);
 }catch(error){try{input.disconnect(first);}catch{}first?.disconnect();splitter?.disconnect();merger.disconnect();throw error;}
 return{count,selection,dispose(){try{input.disconnect(first);}catch{}first.disconnect();splitter?.disconnect();merger.disconnect();}};
}
