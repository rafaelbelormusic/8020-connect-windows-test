// One acknowledged room version per write; failed writes cannot poison the queue.
export function policyWriter({policy,save,identity}){
 let tail=Promise.resolve();
 return input=>{const owner=identity();const operation=tail.then(async()=>{if(!owner||identity()!==owner)throw Error('Raumzugang wurde geändert.');const patch=typeof input==='function'?input():input;const result=await save({...patch,version:policy.state.version});if(identity()!==owner)throw Error('Raumzugang wurde geändert.');policy.update(result.policy);return result;});tail=operation.catch(()=>{});return operation;};
}
