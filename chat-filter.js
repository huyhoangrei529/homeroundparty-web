const DEFAULT_WORDS=['địt','đụ má','đmm','đcm','đm','lồn','cặc','buồi','fuck','fucking','shit','bitch','asshole'];
const substitutions={'@':'a','0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','$':'s','!':'i'};
const variants=Object.entries(substitutions);

const fold=value=>value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/đ/g,'d');

export function createChatFilter(extra=''){
  const patterns=[...new Set([...DEFAULT_WORDS,...extra.split(',').slice(0,100)].map(value=>
    [...fold(value)].filter(c=>/[a-z0-9]/.test(c)).join('')).filter(value=>value.length>1&&value.length<=48))]
    .sort((a,b)=>b.length-a.length)
    .map(term=>{
      const letters=[...term].map(c=>'['+c+variants.filter(([,base])=>base===c).map(([symbol])=>symbol).join('')+']+');
      return new RegExp('(?<![a-z0-9])'+letters.join('[^a-z0-9]*')+'(?![a-z0-9])','g');
    });
  return function mask(original){
    let normalized='';
    const positions=[];
    for(const match of original.matchAll(/\P{M}\p{M}*|\p{M}+/gu)){
      const raw=match[0],next=fold(raw);
      for(let i=0;i<next.length;i++)positions.push([match.index,match.index+raw.length]);
      normalized+=next;
    }
    const mask=new Array(original.length).fill(false);
    for(const pattern of patterns){
      for(const hit of normalized.matchAll(pattern)){
        const start=positions[hit.index][0],end=positions[hit.index+hit[0].length-1][1];
        mask.fill(true,start,end);
      }
    }
    return original.split('').map((c,i)=>mask[i]&&!/\s/u.test(c)?'*':c).join('');
  };
}
