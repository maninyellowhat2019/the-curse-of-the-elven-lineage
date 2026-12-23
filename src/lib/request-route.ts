import {pageNumber} from "./pagination";
export function returnPath(from:unknown,page:unknown,meeting:string){
  if(from==="home")return "/";
  if(from==="meeting")return "/calendar/"+meeting;
  const view=typeof from==="string"&&["inbox","mine","all","unread"].includes(from)?from:"inbox";
  return "/calendar/requests?view="+view+"&page="+pageNumber(page);
}
