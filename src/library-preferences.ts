import type {LibraryEntry} from './storage.ts';
export type LibraryPreferences={query:string;onlyFavorites:boolean;order:'modified'|'title';favorites:string[]};
export const defaultPreferences=():LibraryPreferences=>({query:'',onlyFavorites:false,order:'modified',favorites:[]});
export const preferencesKey=(workspace:string)=>'library-preferences:'+workspace;
const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
export const documentKey=(entry:LibraryEntry)=>entry.card?.id?'doc:'+entry.card.id:'file:'+entry.name;
export function readPreferences(value:unknown):LibraryPreferences{
  const base=defaultPreferences();if(!value||typeof value!=='object')return base;
  const v=value as Record<string,unknown>;
  return {query:typeof v.query==='string'?v.query.slice(0,240):'',onlyFavorites:v.onlyFavorites===true,order:v.order==='title'?'title':'modified',
    favorites:Array.isArray(v.favorites)?[...new Set(v.favorites.filter((k):k is string=>typeof k==='string'&&k.length<400&&(k.startsWith('doc:')||k.startsWith('file:'))))].slice(0,20000):[]};
}
export function isFavorite(entry:LibraryEntry,prefs:LibraryPreferences){return prefs.favorites.includes(documentKey(entry))||prefs.favorites.includes('file:'+entry.name)}
export function toggleFavorite(entry:LibraryEntry,prefs:LibraryPreferences):LibraryPreferences{
  const legacy='file:'+entry.name,key=documentKey(entry),remove=isFavorite(entry,prefs);
  return {...prefs,favorites:[...prefs.favorites.filter(k=>k!==legacy&&k!==key),...(!remove?[key]:[])]};
}
export function visibleLibrary(entries:LibraryEntry[],prefs:LibraryPreferences){
  const query=normalize(prefs.query.trim()),title=(e:LibraryEntry)=>e.card?.title||e.name;
  const collator=new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true});
  return entries.filter(e=>(!prefs.onlyFavorites||isFavorite(e,prefs))&&(!query||normalize(title(e)+' '+e.name).includes(query)))
    .sort((a,b)=>(prefs.order==='modified'?b.modified-a.modified:collator.compare(title(a),title(b)))||a.name.localeCompare(b.name,'en'));
}
