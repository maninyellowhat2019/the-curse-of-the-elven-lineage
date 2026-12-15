/** Restricted plain-text markup. No HTML, images, or executable links. */
export function noteLines(body:string) {
  return body.split("\n").map((text,index)=>{
    const task=/^\s*[-*] \[([ xX])\] (.*)$/.exec(text);
    if(task) return {index,kind:"task" as const,text:task[2],checked:task[1].toLowerCase()==="x"};
    const heading=/^(#{1,3}) (.*)$/.exec(text);
    if(heading) return {index,kind:"heading" as const,text:heading[2],checked:false};
    const bullet=/^\s*[-*] (.*)$/.exec(text);
    if(bullet) return {index,kind:"bullet" as const,text:bullet[1],checked:false};
    return {index,kind:"plain" as const,text,checked:false};
  });
}
export function toggleNoteTask(body:string,index:number):string|null {
  const lines=body.split("\n");
  if(!Number.isInteger(index)||index<0||index>=lines.length||!/^\s*[-*] \[[ xX]\] /.test(lines[index]))return null;
  lines[index]=lines[index].replace(/^(\s*[-*] \[)([ xX])(\] )/,(_m,a,b,c)=>a+(b===" "?"x":" ")+c);
  return lines.join("\n");
}
export function noteInline(text:string) {
  return text.split(/(\*\*[^*\n]+\*\*|_[^_\n]+_)/g).map(t=>t.startsWith("**")&&t.endsWith("**")&&t.length>4?{kind:"bold",text:t.slice(2,-2)}:t.startsWith("_")&&t.endsWith("_")&&t.length>2?{kind:"italic",text:t.slice(1,-1)}:{kind:"plain",text:t});
}
