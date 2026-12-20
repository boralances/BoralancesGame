export function seeded(seed:number){
 let state=Math.imul(seed+17,2654435761);
 return (max:number)=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.floor(state/4294967296*max)};
}