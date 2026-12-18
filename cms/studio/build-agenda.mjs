import {parse} from 'parse5';

// Keep everything outside the schedule and the featured concert's ticket
// links byte-for-byte intact, including the private Studio annotations.
export function agendaTemplate(html) {
 const parts=[];
 let offset=0;
 function visit(node) {
  const attr=name=>node.attrs?.find(a=>a.name===name)?.value;
  const schedule=attr('id')==='schedule';
  const ticket=node.tagName==='a' && attr('class')?.split(/\s+/).some(name=>['booking-link','hero-booking','concert-reservation'].includes(name));
  if(schedule || ticket){
   const {startOffset,endOffset}=node.sourceCodeLocation;
   parts.push(html.slice(offset,startOffset),{kind:schedule?'schedule':'ticket',html:html.slice(startOffset,endOffset)});
   offset=endOffset;
  }else node.childNodes?.forEach(visit);
 }
 visit(parse(html,{sourceCodeLocationInfo:true}));
 if(parts.filter(part=>part.kind==='schedule').length!==1)throw Error('Expected one public agenda per landing page.');
 parts.push(html.slice(offset));
 return parts;
}
